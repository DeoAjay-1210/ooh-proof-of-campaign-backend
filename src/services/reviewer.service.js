/*
  Google Play reviewer test accounts.

  Two separate client accounts, configured ONLY through backend environment
  variables. Mobile numbers and OTPs are never returned in API responses and
  never logged.

  1. Permanent reviewer (protected - can NEVER be deleted)
       REVIEWER_TEST_MOBILE  - dedicated 10 digit number, no +91
       REVIEWER_TEST_OTP     - fixed 6 digit OTP for that number only
       REVIEWER_TEST_NAME    - optional (default "Google Play Reviewer")

  2. Deletion-test reviewer (may be deleted through every deletion entry
     point; re-created automatically the next time it requests a login OTP)
       REVIEWER_DELETION_TEST_MOBILE - a DIFFERENT 10 digit number, no +91
       REVIEWER_DELETION_TEST_OTP    - fixed 6 digit OTP for that number only
       REVIEWER_DELETION_TEST_NAME   - optional
                                       (default "Google Play Reviewer (Deletion Test)")

  If an account's values are missing or malformed, that account is disabled
  and its number goes through normal SMS OTP like every other user. If the
  deletion-test number equals the permanent number, the deletion-test account
  is disabled so the permanent account always stays protected.
*/

const User = require("../models/user.model");

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const OTP_REGEX = /^\d{6}$/;

const REVIEWER_ROLES = {
  PERMANENT: "permanent",
  DELETION_TEST: "deletion_test"
};

const readAccount = ({ mobileKey, otpKey, nameKey, defaultName, role }) => {
  const mobileNumber = String(process.env[mobileKey] || "").trim();
  const otp = String(process.env[otpKey] || "").trim();

  if (!MOBILE_REGEX.test(mobileNumber) || !OTP_REGEX.test(otp)) {
    return null;
  }

  return {
    role,
    mobileNumber,
    otp,
    fullName: String(process.env[nameKey] || "").trim() || defaultName
  };
};

let warnedDuplicateNumber = false;

/*
  Returns the configured reviewer accounts (0, 1 or 2 entries).
  Read on every call so env changes need only a restart, never a code change.
*/
const getReviewerAccounts = () => {
  const permanent = readAccount({
    mobileKey: "REVIEWER_TEST_MOBILE",
    otpKey: "REVIEWER_TEST_OTP",
    nameKey: "REVIEWER_TEST_NAME",
    defaultName: "Google Play Reviewer",
    role: REVIEWER_ROLES.PERMANENT
  });

  let deletionTest = readAccount({
    mobileKey: "REVIEWER_DELETION_TEST_MOBILE",
    otpKey: "REVIEWER_DELETION_TEST_OTP",
    nameKey: "REVIEWER_DELETION_TEST_NAME",
    defaultName: "Google Play Reviewer (Deletion Test)",
    role: REVIEWER_ROLES.DELETION_TEST
  });

  if (
    permanent &&
    deletionTest &&
    permanent.mobileNumber === deletionTest.mobileNumber
  ) {
    if (!warnedDuplicateNumber) {
      warnedDuplicateNumber = true;
      console.warn(
        "[reviewer-auth] REVIEWER_DELETION_TEST_MOBILE must differ from REVIEWER_TEST_MOBILE. Deletion-test reviewer is disabled."
      );
    }
    deletionTest = null;
  }

  return [permanent, deletionTest].filter(Boolean);
};

/*
  Exact match only, and only for client accounts. Admin/staff numbers can
  never use a fixed OTP.
*/
const findReviewerAccount = (mobileNumber, userType = "client") => {
  if (userType !== "client") return null;

  const cleaned = String(mobileNumber || "").trim();
  if (!cleaned) return null;

  return getReviewerAccounts().find((account) => account.mobileNumber === cleaned) || null;
};

const isReviewerMobile = (mobileNumber, userType = "client") => {
  return Boolean(findReviewerAccount(mobileNumber, userType));
};

const getReviewerFixedOtp = (mobileNumber, userType) => {
  const account = findReviewerAccount(mobileNumber, userType);
  return account ? account.otp : null;
};

const getReviewerRole = (mobileNumber, userType = "client") => {
  const account = findReviewerAccount(mobileNumber, userType);
  return account ? account.role : null;
};

/*
  True when this stored user is the permanent reviewer account.
  Always called with the user loaded from the database (never with a value
  sent by the client), so no request parameter can bypass the protection.
*/
const isProtectedReviewerUser = (user) => {
  if (!user || user.userType !== "client") return false;

  return (
    getReviewerRole(user.mobileNumber, "client") === REVIEWER_ROLES.PERMANENT
  );
};

const getProtectedReviewerMobile = () => {
  const permanent = getReviewerAccounts().find(
    (account) => account.role === REVIEWER_ROLES.PERMANENT
  );

  return permanent ? permanent.mobileNumber : null;
};

/*
  Keeps a reviewer account available during review (for example after the
  deletion-test reviewer deletes its account). Only creates the account when
  the number is completely unused. It never re-activates a blocked/inactive
  account and never converts an admin/staff user, so account-status checks
  still apply.
*/
const ensureReviewerAccount = async (mobileNumber) => {
  const config = findReviewerAccount(mobileNumber, "client");

  if (!config) return null;

  const existing = await User.findOne({ mobileNumber: config.mobileNumber });

  if (existing) return existing;

  try {
    const created = await User.create({
      fullName: config.fullName,
      mobileNumber: config.mobileNumber,
      email: "",
      userType: "client",
      status: "active",
      lastLoginAt: null,
      currentLoginAt: null
    });

    console.info("[reviewer-auth] Reviewer client account provisioned", {
      reviewerRole: config.role,
      userId: String(created._id)
    });

    return created;
  } catch (error) {
    if (error && error.code === 11000) {
      return User.findOne({ mobileNumber: config.mobileNumber });
    }

    throw error;
  }
};

const logReviewerAuthEvent = (event, details = {}) => {
  // Never include OTP values, mobile numbers or tokens here.
  console.info(`[reviewer-auth] ${event}`, {
    at: new Date().toISOString(),
    ...details
  });
};

module.exports = {
  REVIEWER_ROLES,
  getReviewerAccounts,
  isReviewerMobile,
  getReviewerFixedOtp,
  getReviewerRole,
  isProtectedReviewerUser,
  getProtectedReviewerMobile,
  ensureReviewerAccount,
  logReviewerAuthEvent
};
