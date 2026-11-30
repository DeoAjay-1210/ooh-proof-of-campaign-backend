const jwt = require("jsonwebtoken");

const User = require("../models/user.model");
const {
  OTP_PURPOSES,
  createAndSendOtp,
  verifyOtpCode
} = require("../services/otp.service");
const {
  PROTECTED_ACCOUNT_MESSAGE,
  AccountDeletionError,
  deleteClientAccount,
  getDeletionReceipt
} = require("../services/accountDeletion.service");
const {
  getReviewerRole,
  isProtectedReviewerUser,
  ensureReviewerAccount,
  logReviewerAuthEvent
} = require("../services/reviewer.service");
const { successResponse, errorResponse } = require("../utils/response");

const DELETION_TOKEN_MINUTES = 10;
const OTP_SENT_MESSAGE = "OTP sent successfully to your registered mobile number";
const NOT_REGISTERED_MESSAGE =
  "This mobile number is not registered with Adinn One View. Please check the number and try again.";
const ORGANISATION_ACCOUNT_MESSAGE =
  "This account is managed by your organisation. Please contact your Adinn administrator to remove it.";

// Same wording style as the login OTP screen.
const OTP_FAILURE_MESSAGES = {
  "Invalid OTP": "The OTP you entered is incorrect. Please check the code and try again.",
  "OTP expired or not found": "This OTP has expired. Please request a new OTP to continue.",
  "Maximum OTP attempts exceeded":
    "Too many incorrect attempts. Please request a new OTP to continue."
};

const isValidMobileNumber = (mobileNumber) => {
  return /^[6-9]\d{9}$/.test(String(mobileNumber || "").trim());
};

const cleanMobile = (value) => String(value || "").trim();

/*
  Separate signing secret + no `userId` claim, so a deletion token can never
  be accepted by the normal `protect` middleware as a login session.
*/
const getDeletionSecret = () => {
  const base = String(process.env.JWT_SECRET || "");

  if (!base) {
    throw new Error("JWT_SECRET is not configured");
  }

  return `${base}:account-deletion`;
};

const signDeletionToken = (user) => {
  return jwt.sign(
    {
      purpose: "account_deletion",
      sub: String(user._id)
    },
    getDeletionSecret(),
    { expiresIn: `${DELETION_TOKEN_MINUTES}m` }
  );
};

const verifyDeletionToken = (token) => {
  try {
    const decoded = jwt.verify(String(token || ""), getDeletionSecret());

    if (decoded.purpose !== "account_deletion" || !decoded.sub) return null;

    return decoded;
  } catch (_) {
    return null;
  }
};

const maskName = (name) => {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parts.length) return "Account holder";

  return parts
    .map((part) => `${part[0].toUpperCase()}${"*".repeat(Math.max(part.length - 1, 2))}`)
    .join(" ");
};

const maskMobile = (mobile) => {
  const value = String(mobile || "");
  if (value.length < 4) return "******";
  return `${"*".repeat(value.length - 4)}${value.slice(-4)}`;
};

const buildAccountSummary = (user) => {
  const createdAt = user.createdAt ? new Date(user.createdAt) : null;

  return {
    maskedName: maskName(user.fullName),
    maskedMobile: maskMobile(user.mobileNumber),
    accountType: "Client account",
    memberSince: createdAt
      ? createdAt.toLocaleString("en-IN", {
          month: "long",
          year: "numeric",
          timeZone: "Asia/Kolkata"
        })
      : null
  };
};

/*
  When a logged-in client starts deletion, the number they enter must be the
  number on their own account. This prevents a logged-in user from deleting a
  different account by changing the phone number.
*/
const checkLoggedInBinding = (req, mobileNumber) => {
  if (!req.user) return null;

  if (req.user.userType !== "client") {
    return {
      message: ORGANISATION_ACCOUNT_MESSAGE,
      statusCode: 403
    };
  }

  if (req.user.mobileNumber !== mobileNumber) {
    return {
      message: "Please enter the mobile number registered to this account.",
      statusCode: 403
    };
  }

  return null;
};

/*
  Loads the account that will be deleted, straight from the database.
  - Unregistered number            -> 404 (no OTP is sent)
  - Admin/staff number             -> 403 (managed by the organisation)
  - Permanent reviewer account     -> 403 (protected, no OTP is sent)
*/
const resolveClientForDeletion = async (req, mobileNumber) => {
  const client = req.user
    ? await User.findOne({ _id: req.user._id, userType: "client" })
    : await User.findOne({ mobileNumber, userType: "client" });

  if (!client) {
    const otherUser = req.user ? null : await User.exists({ mobileNumber });

    return {
      error: otherUser
        ? { message: ORGANISATION_ACCOUNT_MESSAGE, statusCode: 403 }
        : { message: NOT_REGISTERED_MESSAGE, statusCode: 404 }
    };
  }

  if (isProtectedReviewerUser(client)) {
    logReviewerAuthEvent("Deletion attempt blocked for protected reviewer", {
      reviewerRole: getReviewerRole(client.mobileNumber, "client"),
      ip: req.ip
    });

    return { error: { message: PROTECTED_ACCOUNT_MESSAGE, statusCode: 403 } };
  }

  return { client };
};

const sendAccountDeletionOtp = async (req, res, next) => {
  try {
    const mobileNumber = cleanMobile(req.body.mobileNumber);

    if (!isValidMobileNumber(mobileNumber)) {
      return errorResponse(
        res,
        "Enter a valid 10 digit Indian mobile number",
        null,
        400
      );
    }

    const bindingError = checkLoggedInBinding(req, mobileNumber);

    if (bindingError) {
      return errorResponse(res, bindingError.message, null, bindingError.statusCode);
    }

    if (getReviewerRole(mobileNumber, "client")) {
      await ensureReviewerAccount(mobileNumber);
    }

    const resolved = await resolveClientForDeletion(req, mobileNumber);

    if (resolved.error) {
      return errorResponse(res, resolved.error.message, null, resolved.error.statusCode);
    }

    let otpData;

    try {
      /*
        Same OTP + SMS pipeline as client login (createAndSendOtp): the same
        SMS provider, DLT template and expiry. Reviewer numbers get their
        fixed OTP without SMS. Only the stored `purpose` differs, so a
        deletion OTP can never be used to log in.
      */
      otpData = await createAndSendOtp({
        mobileNumber,
        userType: "client",
        purpose: OTP_PURPOSES.ACCOUNT_DELETION
      });
    } catch (error) {
      console.error("[account-deletion] OTP delivery failed", {
        error: error.message
      });

      return errorResponse(
        res,
        "We could not send the verification code right now. Please try again in a few minutes.",
        null,
        503
      );
    }

    // Never return otpForTesting from deletion endpoints.
    return successResponse(
      res,
      OTP_SENT_MESSAGE,
      {
        expiresInMinutes:
          Number(otpData && otpData.expiresInMinutes) ||
          Number(process.env.OTP_EXPIRES_MINUTES) ||
          5
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

const verifyAccountDeletionOtp = async (req, res, next) => {
  try {
    const mobileNumber = cleanMobile(req.body.mobileNumber);
    const otp = String(req.body.otp || "").trim();

    if (!isValidMobileNumber(mobileNumber) || !/^\d{6}$/.test(otp)) {
      return errorResponse(
        res,
        "Enter your registered mobile number and the 6 digit verification code",
        null,
        400
      );
    }

    const bindingError = checkLoggedInBinding(req, mobileNumber);

    if (bindingError) {
      return errorResponse(res, bindingError.message, null, bindingError.statusCode);
    }

    if (getReviewerRole(mobileNumber, "client")) {
      await ensureReviewerAccount(mobileNumber);
    }

    const resolved = await resolveClientForDeletion(req, mobileNumber);

    if (resolved.error) {
      return errorResponse(res, resolved.error.message, null, resolved.error.statusCode);
    }

    const client = resolved.client;

    const otpResult = await verifyOtpCode({
      mobileNumber,
      userType: "client",
      otp,
      purpose: OTP_PURPOSES.ACCOUNT_DELETION
    });

    if (!otpResult.success) {
      return errorResponse(
        res,
        OTP_FAILURE_MESSAGES[otpResult.message] ||
          "The OTP you entered is incorrect or has expired. Please try again.",
        null,
        400
      );
    }

    return successResponse(
      res,
      "Mobile number verified. Please review and confirm account deletion.",
      {
        deletionToken: signDeletionToken(client),
        expiresInMinutes: DELETION_TOKEN_MINUTES,
        account: buildAccountSummary(client)
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

const resolveChannel = (req) => {
  if (!req.user) return "public_web";

  const platform = String(req.body.platform || "").trim().toLowerCase();

  return platform === "web" ? "web_app" : "mobile_app";
};

const confirmAccountDeletion = async (req, res, next) => {
  try {
    const { deletionToken, confirmation } = req.body;

    if (String(confirmation || "").trim() !== "DELETE") {
      return errorResponse(
        res,
        "Please confirm that you want to permanently delete your account.",
        null,
        400
      );
    }

    const decoded = verifyDeletionToken(deletionToken);

    if (!decoded) {
      return errorResponse(
        res,
        "Your verification has timed out. Please verify your mobile number again.",
        null,
        401
      );
    }

    if (req.user && String(req.user._id) !== decoded.sub) {
      return errorResponse(
        res,
        "This verification does not belong to the signed-in account.",
        null,
        403
      );
    }

    const receipt = await deleteClientAccount({
      userId: decoded.sub,
      channel: resolveChannel(req)
    });

    return successResponse(
      res,
      "Your Adinn One View account has been deleted.",
      receipt,
      200
    );
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      return errorResponse(res, error.message, null, error.statusCode);
    }

    next(error);
  }
};

const getAccountDeletionStatus = async (req, res, next) => {
  try {
    const receipt = await getDeletionReceipt(req.params.referenceId);

    if (!receipt) {
      return errorResponse(res, "No deletion request found for this reference", null, 404);
    }

    return successResponse(res, "Deletion request status", receipt, 200);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendAccountDeletionOtp,
  verifyAccountDeletionOtp,
  confirmAccountDeletion,
  getAccountDeletionStatus
};
