/*
  Account deletion REQUEST workflow for the Adinn One View Admin app
  (admin + staff accounts).

  Entry points:
    - In app (logged in)   : identity comes from the JWT session (req.user).
    - Public web page      : identity verified with an OTP sent to the
                             registered mobile number.
    - Admin review         : another admin marks the request processing,
                             completed or rejected.
    - Backend team script  : scripts/processAdminDeletionRequest.js
                             (needed when the only admin asks for deletion).

  Submitting a request NEVER deletes anything. Deletion happens only when an
  authorised processor completes the request.

  WHAT IS DELETED when a request is completed:
    - users       : the admin/staff User document (name, mobile, email,
                    profile image url, login timestamps)
    - otps        : every OTP record for that mobile number
    - profile image in DigitalOcean Spaces (if hosted in our bucket)

  WHAT IS RETAINED (organisation business records):
    - hoardings, proofs, upload batches created by the account. They only
      store the account's internal id, which no longer resolves to a person
      once the User document is deleted.
    - this request record, with the name removed and the mobile number
      masked to its last 4 digits, as proof that the request was handled.
*/

const crypto = require("crypto");
const mongoose = require("mongoose");
const { DeleteObjectCommand } = require("@aws-sdk/client-s3");

const User = require("../models/user.model");
const Otp = require("../models/otp.model");
const AdminAccountDeletionRequest = require("../models/adminAccountDeletionRequest.model");
const spacesClient = require("../config/digitalOceanSpaces");
const {
  getSpacesKeyFromUrl,
  runInTransaction
} = require("./accountDeletion.service");

const ACTIVE_STATUSES = AdminAccountDeletionRequest.ACTIVE_STATUSES;

// Allowed status transitions for a processor.
const TRANSITIONS = {
  pending: ["processing", "completed", "rejected"],
  processing: ["completed", "rejected"],
  completed: [],
  rejected: []
};

const STATUS_LABELS = {
  pending: "Request received - awaiting review",
  processing: "Being processed by the Adinn team",
  completed: "Account and personal data deleted",
  rejected: "Request rejected"
};

class AdminDeletionError extends Error {
  constructor(message, statusCode = 400, data = null) {
    super(message);
    this.name = "AdminDeletionError";
    this.statusCode = statusCode;
    this.data = data;
  }
}

const generateRequestId = () => {
  // e.g. ADR-20261212-7K3M9QX2PA (random part is unguessable)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  let random = "";

  for (let i = 0; i < bytes.length; i += 1) {
    random += alphabet[bytes[i] % alphabet.length];
  }

  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");

  return `ADR-${date}-${random}`;
};

const REQUEST_ID_REGEX = /^ADR-\d{8}-[A-Z0-9]{10}$/;

const maskMobile = (mobile) => {
  const value = String(mobile || "");
  if (value.length < 4) return "******";
  return `${"*".repeat(value.length - 4)}${value.slice(-4)}`;
};

const cleanText = (value, max) => String(value || "").trim().slice(0, max);

const getProcessingDays = () => {
  const days = Number(process.env.ADMIN_ACCOUNT_DELETION_PROCESSING_DAYS);
  return Number.isFinite(days) && days > 0 ? days : 30;
};

const logEvent = (event, details = {}) => {
  // Audit log line. Never include names, mobile numbers, OTPs or tokens.
  console.info(`[admin-account-deletion] ${event}`, {
    at: new Date().toISOString(),
    ...details
  });
};

/*
  Shape returned to the account owner (in app or public status page).
  Contains no personal data.
*/
const formatForRequester = (request) => {
  if (!request) return null;

  return {
    requestId: request.requestId,
    status: request.status,
    statusLabel: STATUS_LABELS[request.status] || request.status,
    accountType: request.accountType,
    channel: request.channel,
    submittedAt: request.submittedAt,
    processedAt: request.processedAt,
    remarks: request.remarks || "",
    rejectionReason: request.status === "rejected" ? request.rejectionReason || "" : "",
    isActive: Boolean(request.isActive),
    expectedProcessingDays: getProcessingDays()
  };
};

/*
  Shape returned to an admin reviewing requests.
*/
const formatForAdmin = (request) => {
  if (!request) return null;

  return {
    id: String(request._id),
    ...formatForRequester(request),
    userId: request.user ? String(request.user) : null,
    accountName: request.accountName || "",
    mobileNumber: request.mobileNumber || "",
    reason: request.reason || "",
    verificationStatus: request.verificationStatus,
    processedByType: request.processedByType,
    allowedNextStatuses: TRANSITIONS[request.status] || [],
    auditLog: (request.auditLog || []).map((entry) => ({
      action: entry.action,
      actorType: entry.actorType,
      note: entry.note || "",
      at: entry.at
    }))
  };
};

const findActiveRequestForUser = (userId) => {
  return AdminAccountDeletionRequest.findOne({
    user: userId,
    isActive: true
  });
};

const findLatestRequestForUser = (userId) => {
  return AdminAccountDeletionRequest.findOne({ user: userId }).sort({
    submittedAt: -1
  });
};

/*
  Creates a deletion request for an admin/staff User loaded from the database.
  The caller must already have verified ownership (session or OTP).
  If an active request exists it is returned instead (no duplicate).
*/
const submitDeletionRequest = async ({ user, channel, verificationStatus, reason }) => {
  if (!user || !["admin", "staff"].includes(user.userType)) {
    throw new AdminDeletionError(
      "Only Admin and Staff accounts can use this deletion request.",
      403
    );
  }

  const existing = await findActiveRequestForUser(user._id);

  if (existing) {
    return { request: existing, created: false };
  }

  try {
    const request = await AdminAccountDeletionRequest.create({
      requestId: generateRequestId(),
      accountType: user.userType,
      user: user._id,
      accountName: user.fullName || "",
      mobileNumber: user.mobileNumber || "",
      channel,
      verificationStatus,
      status: "pending",
      isActive: true,
      reason: cleanText(reason, 500),
      submittedAt: new Date(),
      auditLog: [
        {
          action: "submitted",
          actorType: "requester",
          actor: user._id,
          note: channel === "public_web" ? "Submitted from public web page" : "Submitted in app"
        }
      ]
    });

    logEvent("Request submitted", {
      requestId: request.requestId,
      accountType: request.accountType,
      channel
    });

    return { request, created: true };
  } catch (error) {
    // Two submissions raced; the unique partial index kept only one.
    if (error && error.code === 11000) {
      const active = await findActiveRequestForUser(user._id);
      if (active) return { request: active, created: false };
    }

    throw error;
  }
};

const getPublicRequestStatus = async (requestId) => {
  const cleaned = String(requestId || "").trim().toUpperCase();

  if (!REQUEST_ID_REGEX.test(cleaned)) return null;

  const request = await AdminAccountDeletionRequest.findOne({ requestId: cleaned });

  return formatForRequester(request);
};

const listRequests = async ({ status, page = 1, limit = 50 }) => {
  const filter = {};

  if (status && AdminAccountDeletionRequest.STATUSES.includes(status)) {
    filter.status = status;
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);

  const [items, total, counts] = await Promise.all([
    AdminAccountDeletionRequest.find(filter)
      .sort({ isActive: -1, submittedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    AdminAccountDeletionRequest.countDocuments(filter),
    AdminAccountDeletionRequest.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } }
    ])
  ]);

  const statusCounts = { pending: 0, processing: 0, completed: 0, rejected: 0 };
  counts.forEach((row) => {
    statusCounts[row._id] = row.count;
  });

  return {
    total,
    page: safePage,
    limit: safeLimit,
    statusCounts,
    requests: items.map(formatForAdmin)
  };
};

/*
  Deletes the account linked to a request. Runs inside the same
  transaction as the request update when the cluster supports it.
*/
const deleteLinkedAccount = async ({ request, allowLastAdmin, session }) => {
  const options = session ? { session } : {};

  const user = await User.findOne({
    _id: request.user,
    userType: request.accountType
  }).session(session || null);

  if (!user) {
    // Already removed (e.g. admin deleted the staff via Staff Master).
    return { userDeleted: 0, otpsDeleted: 0, profileImageKey: null, alreadyRemoved: true };
  }

  if (user.userType === "admin" && !allowLastAdmin) {
    const otherAdmins = await User.countDocuments({
      userType: "admin",
      status: "active",
      _id: { $ne: user._id }
    }).session(session || null);

    if (otherAdmins === 0) {
      throw new AdminDeletionError(
        "This is the last active Admin account. Create another Admin before completing this request.",
        409
      );
    }
  }

  const deleted = await User.findOneAndDelete(
    { _id: user._id, userType: request.accountType },
    options
  );

  if (!deleted) {
    return { userDeleted: 0, otpsDeleted: 0, profileImageKey: null, alreadyRemoved: true };
  }

  const otpResult = await Otp.deleteMany({ mobileNumber: deleted.mobileNumber }, options);

  return {
    userDeleted: 1,
    otpsDeleted: otpResult.deletedCount || 0,
    profileImageKey: getSpacesKeyFromUrl(deleted.profileImage),
    alreadyRemoved: false
  };
};

/*
  Moves a request to processing / completed / rejected.
  processor: User document of the admin, or null for the backend script.
*/
const processRequest = async ({
  requestKey,
  nextStatus,
  remarks,
  rejectionReason,
  processor,
  allowLastAdmin = false
}) => {
  const query = mongoose.Types.ObjectId.isValid(String(requestKey || ""))
    ? { _id: requestKey }
    : { requestId: String(requestKey || "").trim().toUpperCase() };

  const request = await AdminAccountDeletionRequest.findOne(query);

  if (!request) {
    throw new AdminDeletionError("Deletion request not found", 404);
  }

  if (processor) {
    if (processor.userType !== "admin") {
      throw new AdminDeletionError("Only an Admin can process deletion requests", 403);
    }

    if (String(processor._id) === String(request.user)) {
      throw new AdminDeletionError(
        "You cannot process your own deletion request. Another Admin or the Adinn backend team must handle it.",
        403
      );
    }
  }

  const allowed = TRANSITIONS[request.status] || [];

  if (!allowed.includes(nextStatus)) {
    throw new AdminDeletionError(
      `A ${request.status} request cannot be changed to ${nextStatus}.`,
      409
    );
  }

  const cleanRemarks = cleanText(remarks, 1000);
  const cleanRejection = cleanText(rejectionReason, 1000);

  if (nextStatus === "rejected" && !cleanRejection) {
    throw new AdminDeletionError("Please enter a rejection reason", 400);
  }

  const actorType = processor ? "admin" : "system";
  const actor = processor ? processor._id : null;
  const fromStatus = request.status;

  if (nextStatus === "processing" || nextStatus === "rejected") {
    const update = {
      $set: {
        status: nextStatus,
        isActive: nextStatus === "processing",
        processedBy: actor,
        processedByType: actorType,
        ...(cleanRemarks ? { remarks: cleanRemarks } : {}),
        ...(nextStatus === "rejected"
          ? { rejectionReason: cleanRejection, processedAt: new Date() }
          : {})
      },
      $push: {
        auditLog: {
          action: nextStatus === "processing" ? "marked_processing" : "rejected",
          actorType,
          actor,
          note: nextStatus === "rejected" ? cleanRejection : cleanRemarks
        }
      }
    };

    // Status in the filter makes the transition atomic (no double processing).
    const updated = await AdminAccountDeletionRequest.findOneAndUpdate(
      { _id: request._id, status: fromStatus },
      update,
      { new: true }
    );

    if (!updated) {
      throw new AdminDeletionError(
        "This request was updated by someone else. Please refresh and try again.",
        409
      );
    }

    logEvent(`Request ${nextStatus}`, {
      requestId: updated.requestId,
      actorType
    });

    return updated;
  }

  // nextStatus === "completed"
  const outcome = await runInTransaction(async (session) => {
    const options = session ? { session, new: true } : { new: true };

    const deletion = await deleteLinkedAccount({ request, allowLastAdmin, session });

    const updated = await AdminAccountDeletionRequest.findOneAndUpdate(
      { _id: request._id, status: fromStatus },
      {
        $set: {
          status: "completed",
          isActive: false,
          processedAt: new Date(),
          processedBy: actor,
          processedByType: actorType,
          remarks:
            cleanRemarks ||
            (deletion.alreadyRemoved
              ? "The account had already been removed. No further personal data remained."
              : "Account and personal data deleted."),
          // Minimise personal data kept on the completed record.
          accountName: "",
          mobileNumber: maskMobile(request.mobileNumber),
          "deletedRecordCounts.users": deletion.userDeleted,
          "deletedRecordCounts.otps": deletion.otpsDeleted
        },
        $push: {
          auditLog: {
            action: "completed",
            actorType,
            actor,
            note: deletion.alreadyRemoved ? "Account already removed" : cleanRemarks
          }
        }
      },
      options
    );

    if (!updated) {
      throw new AdminDeletionError(
        "This request was updated by someone else. Please refresh and try again.",
        409
      );
    }

    return { updated, profileImageKey: deletion.profileImageKey };
  });

  // Files cannot be part of a DB transaction; delete after commit.
  if (outcome.profileImageKey) {
    try {
      await spacesClient.send(
        new DeleteObjectCommand({
          Bucket: process.env.DO_SPACES_BUCKET,
          Key: outcome.profileImageKey
        })
      );

      await AdminAccountDeletionRequest.updateOne(
        { _id: outcome.updated._id },
        { $set: { "deletedRecordCounts.profileImages": 1 } }
      );
    } catch (error) {
      console.error("[admin-account-deletion] Profile image cleanup failed", {
        requestId: outcome.updated.requestId,
        error: error.message
      });

      await AdminAccountDeletionRequest.updateOne(
        { _id: outcome.updated._id },
        {
          $push: {
            auditLog: {
              action: "file_cleanup_failed",
              actorType: "system",
              note: `Profile image key pending removal: ${outcome.profileImageKey}`
            }
          }
        }
      );
    }
  }

  logEvent("Request completed", {
    requestId: outcome.updated.requestId,
    actorType
  });

  return AdminAccountDeletionRequest.findById(outcome.updated._id);
};

module.exports = {
  ACTIVE_STATUSES,
  STATUS_LABELS,
  AdminDeletionError,
  maskMobile,
  getProcessingDays,
  formatForRequester,
  formatForAdmin,
  findActiveRequestForUser,
  findLatestRequestForUser,
  submitDeletionRequest,
  getPublicRequestStatus,
  listRequests,
  processRequest
};
