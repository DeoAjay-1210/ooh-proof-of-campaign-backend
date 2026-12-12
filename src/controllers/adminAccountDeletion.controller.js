const User = require("../models/user.model");
const {
  OTP_PURPOSES,
  createAndSendOtp,
  verifyOtpCode
} = require("../services/otp.service");
const { ensureReviewerAccount } = require("../services/reviewer.service");
const {
  AdminDeletionError,
  formatForRequester,
  formatForAdmin,
  findLatestRequestForUser,
  submitDeletionRequest,
  getPublicRequestStatus,
  listRequests,
  processRequest
} = require("../services/adminAccountDeletion.service");
const { successResponse, errorResponse } = require("../utils/response");

const NOT_REGISTERED_MESSAGE =
  "This mobile number is not registered as an Adinn One View Admin or Staff account.";
const CLIENT_ACCOUNT_MESSAGE =
  "This number belongs to an Adinn One View Client account. Please use the Client account deletion page.";

const OTP_FAILURE_MESSAGES = {
  "Invalid OTP": "The OTP you entered is incorrect. Please check the code and try again.",
  "OTP expired or not found": "This OTP has expired. Please request a new OTP to continue.",
  "Maximum OTP attempts exceeded":
    "Too many incorrect attempts. Please request a new OTP to continue."
};

const isValidMobileNumber = (mobileNumber) => /^[6-9]\d{9}$/.test(mobileNumber);
const cleanMobile = (value) => String(value || "").trim();

const handleError = (res, next, error) => {
  if (error instanceof AdminDeletionError) {
    return errorResponse(res, error.message, error.data, error.statusCode);
  }

  return next(error);
};

/*
  Loads the admin/staff account for a mobile number straight from the
  database (never trusts a user id from the request).
*/
const resolveOrganisationAccount = async (mobileNumber) => {
  await ensureReviewerAccount(mobileNumber);

  const user = await User.findOne({
    mobileNumber,
    userType: { $in: ["admin", "staff"] }
  });

  if (user) return { user };

  const client = await User.exists({ mobileNumber, userType: "client" });

  return {
    error: client
      ? { message: CLIENT_ACCOUNT_MESSAGE, statusCode: 409 }
      : { message: NOT_REGISTERED_MESSAGE, statusCode: 404 }
  };
};

/* ---------------------------------------------------------------------------
   Logged-in Admin / Staff (in app)
--------------------------------------------------------------------------- */

// GET /api/admin/account-deletion/status
const getMyDeletionRequestStatus = async (req, res, next) => {
  try {
    const latest = await findLatestRequestForUser(req.user._id);
    const request = formatForRequester(latest);

    return successResponse(
      res,
      request ? "Deletion request status" : "No deletion request found",
      {
        request,
        // Retry policy: a new request is allowed when there is no active one
        // (a rejected request can be followed by a new request).
        canSubmitNew: !request || !request.isActive
      },
      200
    );
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/account-deletion/request
const createMyDeletionRequest = async (req, res, next) => {
  try {
    if (String(req.body.confirmation || "").trim() !== "REQUEST_DELETION") {
      return errorResponse(
        res,
        "Please confirm that you want to request deletion of your account.",
        null,
        400
      );
    }

    const { request, created } = await submitDeletionRequest({
      user: req.user,
      channel: "in_app",
      verificationStatus: "session_verified",
      reason: req.body.reason
    });

    return successResponse(
      res,
      created
        ? "Your account deletion request has been submitted."
        : "You already have an active deletion request. Its current status is shown below.",
      {
        request: formatForRequester(request),
        created,
        canSubmitNew: false
      },
      created ? 201 : 200
    );
  } catch (error) {
    return handleError(res, next, error);
  }
};

/* ---------------------------------------------------------------------------
   Public web page (no login, OTP verified)
--------------------------------------------------------------------------- */

// POST /api/admin/account-deletion/public/send-otp
const sendPublicDeletionOtp = async (req, res, next) => {
  try {
    const mobileNumber = cleanMobile(req.body.mobileNumber);

    if (!isValidMobileNumber(mobileNumber)) {
      return errorResponse(res, "Enter a valid 10 digit Indian mobile number", null, 400);
    }

    const resolved = await resolveOrganisationAccount(mobileNumber);

    if (resolved.error) {
      return errorResponse(res, resolved.error.message, null, resolved.error.statusCode);
    }

    let otpData;

    try {
      // Same OTP + SMS pipeline as Admin/Staff login. The deletion purpose
      // means this OTP can never be used to log in.
      otpData = await createAndSendOtp({
        mobileNumber,
        userType: resolved.user.userType,
        purpose: OTP_PURPOSES.ACCOUNT_DELETION
      });
    } catch (error) {
      console.error("[admin-account-deletion] OTP delivery failed", {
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
      "OTP sent successfully to your registered mobile number",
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

// POST /api/admin/account-deletion/public/verify-otp
const verifyPublicDeletionOtp = async (req, res, next) => {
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

    const resolved = await resolveOrganisationAccount(mobileNumber);

    if (resolved.error) {
      return errorResponse(res, resolved.error.message, null, resolved.error.statusCode);
    }

    const otpResult = await verifyOtpCode({
      mobileNumber,
      userType: resolved.user.userType,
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

    const { request, created } = await submitDeletionRequest({
      user: resolved.user,
      channel: "public_web",
      verificationStatus: "otp_verified",
      reason: req.body.reason
    });

    return successResponse(
      res,
      created
        ? "Your account deletion request has been submitted."
        : "You already have an active deletion request. Its current status is shown below.",
      { request: formatForRequester(request), created },
      created ? 201 : 200
    );
  } catch (error) {
    return handleError(res, next, error);
  }
};

// GET /api/admin/account-deletion/public/status/:requestId
const getPublicDeletionStatus = async (req, res, next) => {
  try {
    const request = await getPublicRequestStatus(req.params.requestId);

    if (!request) {
      return errorResponse(res, "No deletion request found for this request ID", null, 404);
    }

    return successResponse(res, "Deletion request status", { request }, 200);
  } catch (error) {
    next(error);
  }
};

/* ---------------------------------------------------------------------------
   Admin review
--------------------------------------------------------------------------- */

// GET /api/admin/account-deletion/requests?status=pending
const listDeletionRequests = async (req, res, next) => {
  try {
    const data = await listRequests({
      status: String(req.query.status || "").trim().toLowerCase(),
      page: req.query.page,
      limit: req.query.limit
    });

    return successResponse(res, "Deletion requests fetched successfully", data, 200);
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/account-deletion/requests/:id
const updateDeletionRequest = async (req, res, next) => {
  try {
    const nextStatus = String(req.body.status || "").trim().toLowerCase();

    if (!["processing", "completed", "rejected"].includes(nextStatus)) {
      return errorResponse(
        res,
        "Status must be processing, completed or rejected",
        null,
        400
      );
    }

    const updated = await processRequest({
      requestKey: req.params.id,
      nextStatus,
      remarks: req.body.remarks,
      rejectionReason: req.body.rejectionReason,
      processor: req.user
    });

    const messages = {
      processing: "Request marked as processing",
      completed: "Request completed. The account and its personal data have been deleted.",
      rejected: "Request rejected"
    };

    return successResponse(
      res,
      messages[nextStatus],
      { request: formatForAdmin(updated) },
      200
    );
  } catch (error) {
    return handleError(res, next, error);
  }
};

module.exports = {
  getMyDeletionRequestStatus,
  createMyDeletionRequest,
  sendPublicDeletionOtp,
  verifyPublicDeletionOtp,
  getPublicDeletionStatus,
  listDeletionRequests,
  updateDeletionRequest
};
