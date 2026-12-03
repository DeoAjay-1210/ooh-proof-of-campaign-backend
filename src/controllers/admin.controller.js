const User = require("../models/user.model");
const generateToken = require("../utils/generateToken");
const { createAndSendOtp, verifyOtpCode } = require("../services/otp.service");
const { ensureReviewerAccount } = require("../services/reviewer.service");
const { uploadImageToDigitalOcean } = require("../services/digitalOceanUpload.service");
const { successResponse, errorResponse } = require("../utils/response");

const sendAdminOtp = async (req, res, next) => {
  try {
    const { mobileNumber } = req.body;

    if (!mobileNumber) {
      return errorResponse(res, "Mobile number is required", null, 400);
    }

    await ensureReviewerAccount(mobileNumber);

    const user = await User.findOne({
      mobileNumber,
      userType: { $in: ["admin", "staff"] }
    });

    if (!user) {
      return errorResponse(res, "User not found. Please contact admin.", null, 404);
    }

    if (user.status !== "active") {
      return errorResponse(res, `Account is ${user.status}`, null, 403);
    }

    const otpData = await createAndSendOtp({
      mobileNumber,
      userType: user.userType
    });

    return successResponse(res, "OTP sent successfully", otpData, 200);
  } catch (error) {
    next(error);
  }
};

const verifyAdminOtp = async (req, res, next) => {
  try {
    const { mobileNumber, otp } = req.body;

    if (!mobileNumber || !otp) {
      return errorResponse(res, "Mobile number and OTP are required", null, 400);
    }

    await ensureReviewerAccount(mobileNumber);

    const user = await User.findOne({
      mobileNumber,
      userType: { $in: ["admin", "staff"] }
    });

    if (!user) {
      return errorResponse(res, "User not found", null, 404);
    }

    const otpResult = await verifyOtpCode({
      mobileNumber,
      userType: user.userType,
      otp
    });

    if (!otpResult.success) {
      return errorResponse(res, otpResult.message, null, 400);
    }

    user.lastLoginAt = new Date();
    await user.save();

    const roleName = user.userType === "admin" ? "Admin" : "Staff";

    return successResponse(
      res,
      `${roleName} login successful`,
      {
        user: user.toSafeObject(),
        token: generateToken(user)
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

const registerStaff = async (req, res, next) => {
  try {
    const { fullName, mobileNumber, email } = req.body;

    if (!fullName || !mobileNumber) {
      return errorResponse(res, "Full name and mobile number are required", null, 400);
    }

    const cleanEmail = email ? email.trim().toLowerCase() : "";

    const existingUser = await User.findOne({
      $or: [
        { mobileNumber },
        ...(cleanEmail ? [{ email: cleanEmail }] : [])
      ]
    });

    if (existingUser) {
      const isMobileDuplicate = existingUser.mobileNumber === mobileNumber;
      return errorResponse(
        res,
        isMobileDuplicate ? "Mobile number already registered" : "Email address already registered",
        null,
        409
      );
    }

    let profileImageUrl = "";
    if (req.file) {
      const uploaded = await uploadImageToDigitalOcean({
        file: req.file,
        folder: "profiles"
      });
      profileImageUrl = uploaded.imageUrl;
    }

    const staff = await User.create({
      fullName,
      mobileNumber,
      email: cleanEmail,
      profileImage: profileImageUrl,
      userType: "staff",
      status: "active",
      createdBy: req.user._id
    });

    return successResponse(
      res,
      "Staff registered successfully",
      {
        user: staff.toSafeObject()
      },
      201
    );
  } catch (error) {
    next(error);
  }
};

const updateStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { fullName, mobileNumber, email, status, removeImage } = req.body;

    const staff = await User.findOne({ _id: id, userType: "staff" });
    if (!staff) {
      return errorResponse(res, "Staff not found", null, 404);
    }

    const cleanEmail = email !== undefined ? (email ? email.trim().toLowerCase() : "") : staff.email;

    if (mobileNumber && mobileNumber !== staff.mobileNumber) {
      const existingMobile = await User.findOne({ mobileNumber, _id: { $ne: id } });
      if (existingMobile) {
        return errorResponse(res, "Mobile number already registered", null, 409);
      }
      staff.mobileNumber = mobileNumber;
    }

    if (cleanEmail && cleanEmail !== staff.email) {
      const existingEmail = await User.findOne({ email: cleanEmail, _id: { $ne: id } });
      if (existingEmail) {
        return errorResponse(res, "Email address already registered", null, 409);
      }
      staff.email = cleanEmail;
    }

    if (fullName) staff.fullName = fullName.trim();
    if (status) staff.status = status;

    if (removeImage === "true" || removeImage === true) {
      staff.profileImage = "";
    } else if (req.file) {
      const uploaded = await uploadImageToDigitalOcean({
        file: req.file,
        folder: "profiles"
      });
      staff.profileImage = uploaded.imageUrl;
    }

    await staff.save();

    return successResponse(
      res,
      "Staff updated successfully",
      { user: staff.toSafeObject() },
      200
    );
  } catch (error) {
    next(error);
  }
};

const deleteStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const staff = await User.findOne({ _id: id, userType: "staff" });
    if (!staff) {
      return errorResponse(res, "Staff not found", null, 404);
    }

    await User.deleteOne({ _id: id });

    return successResponse(
      res,
      "Staff deleted successfully",
      null,
      200
    );
  } catch (error) {
    next(error);
  }
};

const getAdminProfile = async (req, res) => {
  return successResponse(
    res,
    "User profile fetched successfully",
    {
      user: req.user.toSafeObject()
    },
    200
  );
};

const updateProfile = async (req, res, next) => {
  try {
    const { fullName, email, removeImage } = req.body;
    const user = req.user;

    if (fullName) user.fullName = fullName.trim();
    if (email !== undefined) user.email = email ? email.trim().toLowerCase() : "";

    if (removeImage === "true" || removeImage === true) {
      user.profileImage = "";
    } else if (req.file) {
      const uploaded = await uploadImageToDigitalOcean({
        file: req.file,
        folder: "profiles"
      });
      user.profileImage = uploaded.imageUrl;
    }

    await user.save();

    return successResponse(
      res,
      "Profile updated successfully",
      {
        user: user.toSafeObject()
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

const updateProfileImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return errorResponse(res, "Image file is required", null, 400);
    }

    const uploadedImage = await uploadImageToDigitalOcean({
      file: req.file,
      folder: "profiles"
    });

    const user = req.user;
    user.profileImage = uploadedImage.imageUrl;
    await user.save();

    return successResponse(
      res,
      "Profile image updated successfully",
      {
        user: user.toSafeObject()
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

const getAllStaff = async (req, res, next) => {
  try {
    const staffList = await User.find({
      userType: "staff"
    }).sort({ createdAt: -1 });

    return successResponse(
      res,
      "Staff list fetched successfully",
      {
        count: staffList.length,
        staff: staffList.map((staff) => staff.toSafeObject())
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendAdminOtp,
  verifyAdminOtp,
  registerStaff,
  updateStaff,
  deleteStaff,
  getAdminProfile,
  updateProfile,
  updateProfileImage,
  getAllStaff
};