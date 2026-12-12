/*
  Shared account deletion service used by:
    - Android app (logged in)
    - Flutter web app (logged in)
    - Public web deletion page (no login, OTP verified)

  WHAT IS DELETED (hard delete, not deactivation):
    - users           : the client's User document (name, mobile, email,
                        profile image url, login timestamps)
    - otps            : every OTP record for the client's mobile number
                        (including registration metadata: name/email)
    - profile image   : the client's profile image object in DigitalOcean
                        Spaces, if one exists and is hosted in our bucket

  WHAT IS NOT TOUCHED (organisation data, not owned by clients):
    - hoardings, proofs, uploadbatches. These are created only by admin/staff
      (see route guards). Client accounts have no ownership link to them.

  SESSION REVOCATION:
    JWTs are stateless, but the `protect` middleware loads the user from the
    database on every request. Once the User document is deleted, every
    previously issued token for that account fails with 401.

  RETAINED:
    - accountdeletionrequests: a receipt with a random reference id, status,
      channel and timestamps. It contains no personal data.

  PROTECTED ACCOUNT:
    - The permanent Google Play reviewer account (REVIEWER_TEST_MOBILE) can
      never be deleted. The check uses the mobile number stored on the user
      document and is part of the atomic delete filter, so no request
      parameter can bypass it.
*/

const crypto = require("crypto");
const mongoose = require("mongoose");
const { DeleteObjectCommand } = require("@aws-sdk/client-s3");

const User = require("../models/user.model");
const Otp = require("../models/otp.model");
const AccountDeletionRequest = require("../models/accountDeletionRequest.model");
const spacesClient = require("../config/digitalOceanSpaces");
const { getProtectedReviewerMobile } = require("./reviewer.service");

const PROTECTED_ACCOUNT_MESSAGE =
  "This is a protected demo account and cannot be deleted.";

const DELETION_CHANNELS = ["mobile_app", "web_app", "public_web"];

class AccountDeletionError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "AccountDeletionError";
    this.statusCode = statusCode;
  }
}

const generateReferenceId = () => {
  // e.g. DEL-20261130-7K3M9QX2PA (random part is unguessable)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  let random = "";

  for (let i = 0; i < bytes.length; i += 1) {
    random += alphabet[bytes[i] % alphabet.length];
  }

  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");

  return `DEL-${date}-${random}`;
};

const getReceiptExpiry = () => {
  const days = Number(process.env.ACCOUNT_DELETION_RECEIPT_RETENTION_DAYS);

  if (!Number.isFinite(days) || days <= 0) return null;

  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};

const getSpacesKeyFromUrl = (url) => {
  const value = String(url || "").trim();
  const cdnBase = String(process.env.DO_SPACES_CDN_BASE || "").replace(/\/$/, "");

  if (!value || !cdnBase || !value.startsWith(`${cdnBase}/`)) return null;

  const key = value.slice(cdnBase.length + 1).split("?")[0];

  return key ? decodeURIComponent(key) : null;
};

const isTransactionUnsupported = (error) => {
  const message = String((error && error.message) || "");

  return (
    message.includes("Transaction numbers are only allowed") ||
    message.includes("replica set") ||
    (error && error.code === 20)
  );
};

const runInTransaction = async (work) => {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      result = await work(session);
    });

    return result;
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      /*
        Local standalone MongoDB (no replica set). Production Atlas clusters
        support transactions. The user delete below is itself atomic, so
        duplicate requests are still safe without a transaction.
      */
      console.warn("[account-deletion] Transactions unavailable, running without transaction");
      return work(null);
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

/*
  Deletes the client account identified by userId.
  The caller MUST have already verified ownership (OTP) and bound userId to
  that verification. This function never accepts a mobile number.
*/
const deleteClientAccount = async ({ userId, channel }) => {
  if (!mongoose.Types.ObjectId.isValid(String(userId || ""))) {
    throw new AccountDeletionError("Invalid account reference", 400);
  }

  if (!DELETION_CHANNELS.includes(channel)) {
    throw new AccountDeletionError("Invalid deletion channel", 400);
  }

  const referenceId = generateReferenceId();
  const requestedAt = new Date();

  const outcome = await runInTransaction(async (session) => {
    const options = session ? { session } : {};

    /*
      Atomic find-and-delete: if two requests race, only one gets the user.
      The other receives "already deleted" below.
    */
    const deleteFilter = { _id: userId, userType: "client" };
    const protectedMobile = getProtectedReviewerMobile();

    if (protectedMobile) {
      // Permanent reviewer account is excluded at database level.
      deleteFilter.mobileNumber = { $ne: protectedMobile };
    }

    const deletedUser = await User.findOneAndDelete(deleteFilter, options);

    if (!deletedUser) {
      const stillExists = protectedMobile
        ? await User.exists({ _id: userId, userType: "client" }).session(
            session || null
          )
        : null;

      if (stillExists) {
        console.warn("[account-deletion] Blocked deletion of protected reviewer account", {
          channel
        });
        throw new AccountDeletionError(PROTECTED_ACCOUNT_MESSAGE, 403);
      }

      throw new AccountDeletionError(
        "This account has already been deleted or could not be found.",
        409
      );
    }

    const otpResult = await Otp.deleteMany(
      { mobileNumber: deletedUser.mobileNumber },
      options
    );

    const profileImageKey = getSpacesKeyFromUrl(deletedUser.profileImage);

    await AccountDeletionRequest.create(
      [
        {
          referenceId,
          status: "completed",
          channel,
          accountType: "client",
          requestedAt,
          completedAt: new Date(),
          deletedRecordCounts: {
            users: 1,
            otps: otpResult.deletedCount || 0,
            profileImages: 0
          },
          expireAt: getReceiptExpiry()
        }
      ],
      options
    );

    return { profileImageKey };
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

      await AccountDeletionRequest.updateOne(
        { referenceId },
        { $set: { "deletedRecordCounts.profileImages": 1 } }
      );
    } catch (error) {
      console.error("[account-deletion] Profile image cleanup failed", {
        referenceId,
        error: error.message
      });

      await AccountDeletionRequest.updateOne(
        { referenceId },
        {
          $set: { status: "completed_pending_file_cleanup" },
          $addToSet: { pendingFileKeys: outcome.profileImageKey }
        }
      );
    }
  }

  console.info("[account-deletion] Client account deleted", {
    referenceId,
    channel
  });

  const receipt = await AccountDeletionRequest.findOne({ referenceId }).lean();

  return formatReceipt(receipt);
};

const formatReceipt = (receipt) => {
  if (!receipt) return null;

  return {
    referenceId: receipt.referenceId,
    status: receipt.status,
    statusLabel:
      receipt.status === "completed"
        ? "Account and personal data deleted"
        : "Account deleted. Stored file removal is being retried by our team.",
    requestedAt: receipt.requestedAt,
    completedAt: receipt.completedAt
  };
};

const getDeletionReceipt = async (referenceId) => {
  const cleaned = String(referenceId || "").trim().toUpperCase();

  if (!/^DEL-\d{8}-[A-Z0-9]{10}$/.test(cleaned)) {
    return null;
  }

  const receipt = await AccountDeletionRequest.findOne({
    referenceId: cleaned
  }).lean();

  return formatReceipt(receipt);
};

module.exports = {
  PROTECTED_ACCOUNT_MESSAGE,
  AccountDeletionError,
  deleteClientAccount,
  getDeletionReceipt,
  // Shared with the admin/staff deletion request workflow.
  getSpacesKeyFromUrl,
  runInTransaction
};
