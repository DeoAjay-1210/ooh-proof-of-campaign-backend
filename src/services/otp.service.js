const bcrypt = require("bcryptjs");

const Otp = require("../models/otp.model");
const { sendOtpSms } = require("./sms.service");
const {
  getReviewerFixedOtp,
  logReviewerAuthEvent
} = require("./reviewer.service");

const OTP_PURPOSES = {
  AUTH: "auth",
  ACCOUNT_DELETION: "account_deletion"
};

const isProduction = () => {
  return String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
};

const generateOtpCode = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/*
  Records created before the "purpose" field existed have no value and are
  treated as auth OTPs.
*/
const purposeFilter = (purpose) => {
  if (purpose === OTP_PURPOSES.AUTH) {
    return { purpose: { $ne: OTP_PURPOSES.ACCOUNT_DELETION } };
  }

  return { purpose };
};

const createAndSendOtp = async ({
  mobileNumber,
  userType,
  metadata = {},
  purpose = OTP_PURPOSES.AUTH
}) => {
  /*
    Google Play reviewer: fixed OTP from backend env, no SMS sent.
    Applies only to the exact configured client number.
  */
  const reviewerOtp = getReviewerFixedOtp(mobileNumber, userType);
  const isReviewer = Boolean(reviewerOtp);

  const otp = isReviewer ? reviewerOtp : generateOtpCode();

  const salt = await bcrypt.genSalt(10);
  const otpHash = await bcrypt.hash(otp, salt);

  const expiryMinutes = Number(process.env.OTP_EXPIRES_MINUTES) || 5;

  await Otp.updateMany(
    {
      mobileNumber,
      userType,
      isUsed: false,
      ...purposeFilter(purpose)
    },
    {
      isUsed: true
    }
  );

  const otpRecord = await Otp.create({
    mobileNumber,
    userType,
    otpHash,
    expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000),
    metadata,
    purpose
  });

  if (isReviewer) {
    logReviewerAuthEvent("OTP initiated without SMS", { purpose });

    return {
      expiresInMinutes: expiryMinutes
    };
  }

  try {
    /*
      Register and login flows both call only this function.
      This function handles real SMS in production and testing OTP in non-production.
    */

      if(process.env.MESSAGE_SEND == "true")
      {
        await sendOtpSms({ mobileNumber, otp });
      }
   
  } catch (error) {
    /*
      If SMS fails in production, do not leave a usable OTP in database.
      This avoids a user being asked to enter an OTP they never received.
    */
    otpRecord.isUsed = true;
    await otpRecord.save();

    throw error;
  }

  const response = {
    expiresInMinutes: expiryMinutes,
    
  };

  if (!isProduction()) {
    response.otpForTesting = otp;
  }

  return response;
};

const verifyOtpCode = async ({
  mobileNumber,
  userType,
  otp,
  purpose = OTP_PURPOSES.AUTH
}) => {
  const otpRecord = await Otp.findOne({
    mobileNumber,
    userType,
    isUsed: false,
    expiresAt: { $gt: new Date() },
    ...purposeFilter(purpose)
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    return {
      success: false,
      message: "OTP expired or not found",
      metadata: null
    };
  }

  if (otpRecord.attempts >= 5) {
    otpRecord.isUsed = true;
    await otpRecord.save();

    return {
      success: false,
      message: "Maximum OTP attempts exceeded",
      metadata: null
    };
  }

  const isMatch = await bcrypt.compare(otp, otpRecord.otpHash);

  if (!isMatch) {
    otpRecord.attempts += 1;
    await otpRecord.save();

    return {
      success: false,
      message: "Invalid OTP",
      metadata: null
    };
  }

  const metadata = otpRecord.metadata || {};

  otpRecord.isUsed = true;
  await otpRecord.save();

  return {
    success: true,
    message: "OTP verified successfully",
    metadata
  };
};

module.exports = {
  OTP_PURPOSES,
  createAndSendOtp,
  verifyOtpCode
};
