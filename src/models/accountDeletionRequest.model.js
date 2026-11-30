const mongoose = require("mongoose");

/*
  Account deletion receipt.

  This record intentionally contains NO personal data (no name, mobile number,
  email or user id). It only proves that a deletion was requested and
  completed, and lets the user look up the status with the reference id
  they were shown.

  Retention: kept indefinitely by default because it holds no personal data.
  If the business sets ACCOUNT_DELETION_RECEIPT_RETENTION_DAYS, receipts are
  automatically purged by MongoDB after that many days.
*/
const accountDeletionRequestSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    status: {
      type: String,
      enum: ["completed", "completed_pending_file_cleanup"],
      required: true
    },

    channel: {
      type: String,
      enum: ["mobile_app", "web_app", "public_web"],
      required: true
    },

    accountType: {
      type: String,
      enum: ["client"],
      required: true
    },

    requestedAt: {
      type: Date,
      required: true
    },

    completedAt: {
      type: Date,
      default: null
    },

    deletedRecordCounts: {
      users: { type: Number, default: 0 },
      otps: { type: Number, default: 0 },
      profileImages: { type: Number, default: 0 }
    },

    pendingFileKeys: {
      type: [String],
      default: []
    },

    expireAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// TTL only applies to documents where expireAt is set.
accountDeletionRequestSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model(
  "AccountDeletionRequest",
  accountDeletionRequestSchema
);
