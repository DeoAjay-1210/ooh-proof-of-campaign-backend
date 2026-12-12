const mongoose = require("mongoose");

/*
  Account deletion REQUEST for the Adinn One View Admin app (admin + staff).

  Unlike client accounts (deleted immediately after OTP, see
  accountDeletionRequest.model.js), admin/staff accounts are organisation
  accounts. A request is reviewed and processed by an admin (never by the
  requester) or by the backend team using scripts/processAdminDeletionRequest.js.

  Status flow:
    pending -> processing -> completed
    pending -> completed | rejected
    processing -> rejected
  completed / rejected are final. After a rejection the user may submit a new
  request. Only one active (pending/processing) request per account is allowed,
  enforced by a partial unique index on { user, isActive }.

  Personal data kept here (name snapshot, mobile number) is needed only while
  the request is being handled. When a request is completed the name is
  cleared and the mobile number is masked to its last 4 digits.
*/

const ACTIVE_STATUSES = ["pending", "processing"];
const STATUSES = ["pending", "processing", "completed", "rejected"];

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    actorType: {
      type: String,
      enum: ["requester", "admin", "system"],
      required: true
    },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, default: "" },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const adminAccountDeletionRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    applicationType: {
      type: String,
      enum: ["admin_app"],
      default: "admin_app"
    },

    accountType: {
      type: String,
      enum: ["admin", "staff"],
      required: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    accountName: {
      type: String,
      default: ""
    },

    mobileNumber: {
      type: String,
      default: ""
    },

    channel: {
      type: String,
      enum: ["in_app", "public_web"],
      required: true
    },

    verificationStatus: {
      type: String,
      enum: ["session_verified", "otp_verified"],
      required: true
    },

    status: {
      type: String,
      enum: STATUSES,
      default: "pending",
      index: true
    },

    // true while pending/processing. Drives the duplicate-request guard.
    isActive: {
      type: Boolean,
      default: true
    },

    reason: {
      type: String,
      default: "",
      maxlength: 500
    },

    submittedAt: {
      type: Date,
      default: Date.now
    },

    processedAt: {
      type: Date,
      default: null
    },

    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    processedByType: {
      type: String,
      enum: ["admin", "system", null],
      default: null
    },

    remarks: {
      type: String,
      default: "",
      maxlength: 1000
    },

    rejectionReason: {
      type: String,
      default: "",
      maxlength: 1000
    },

    deletedRecordCounts: {
      users: { type: Number, default: 0 },
      otps: { type: Number, default: 0 },
      profileImages: { type: Number, default: 0 }
    },

    auditLog: {
      type: [auditEntrySchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

// One active request per account (duplicate guard at database level).
adminAccountDeletionRequestSchema.index(
  { user: 1, isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

adminAccountDeletionRequestSchema.statics.ACTIVE_STATUSES = ACTIVE_STATUSES;
adminAccountDeletionRequestSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model(
  "AdminAccountDeletionRequest",
  adminAccountDeletionRequestSchema
);
