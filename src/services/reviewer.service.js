/*
  Google Play reviewer test accounts for Client, Admin, and Staff apps.

  Dedicated accounts configured ONLY through backend environment variables.
  Mobile numbers and OTPs are never returned in API responses and never logged.

  1. Permanent client reviewer (protected - can NEVER be deleted)
       REVIEWER_TEST_MOBILE  - dedicated 10 digit number, no +91
       REVIEWER_TEST_OTP     - fixed 6 digit OTP for that number only
       REVIEWER_TEST_NAME    - optional (default "Google Play Reviewer")

  2. Deletion-test client reviewer (may be deleted through every deletion entry
     point; re-created automatically the next time it requests a login OTP)
       REVIEWER_DELETION_TEST_MOBILE - a DIFFERENT 10 digit number, no +91
       REVIEWER_DELETION_TEST_OTP    - fixed 6 digit OTP for that number only
       REVIEWER_DELETION_TEST_NAME   - optional
                                       (default "Google Play Reviewer (Deletion Test)")

  3. Admin reviewer (Reviewer Account 1 for Admin & Staff App)
       ADMIN_REVIEWER_MOBILE or REVIEWER_ADMIN_MOBILE
       ADMIN_REVIEWER_OTP or REVIEWER_ADMIN_OTP
       ADMIN_REVIEWER_NAME (default "Google Play Admin Reviewer")

  4. Staff reviewer (Reviewer Account 2 for Admin & Staff App)
       STAFF_REVIEWER_MOBILE or REVIEWER_STAFF_MOBILE
       STAFF_REVIEWER_OTP or REVIEWER_STAFF_OTP
       STAFF_REVIEWER_NAME (default "Google Play Staff Reviewer")

  If an account's values are missing or malformed, that account is disabled
  and its number goes through normal SMS OTP like every other user.
*/

const User = require("../models/user.model");

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const OTP_REGEX = /^\d{6}$/;

const REVIEWER_ROLES = {
  PERMANENT: "permanent",
  DELETION_TEST: "deletion_test"
};

const readAccount = ({ mobileKey, otpKey, nameKey, defaultName, userType, role }) => {
  const mobileNumber = String(process.env[mobileKey] || "").trim();
  const otp = String(process.env[otpKey] || "").trim();

  if (!MOBILE_REGEX.test(mobileNumber) || !OTP_REGEX.test(otp)) {
    return null;
  }

  return {
    role,
    userType,
    mobileNumber,
    otp,
    fullName: String(process.env[nameKey] || "").trim() || defaultName
  };
};

let warnedDuplicateNumber = false;

/*
  Returns the configured reviewer accounts (0 to 4 entries).
  Read on every call so env changes need only a restart, never a code change.
*/
const getReviewerAccounts = () => {
  const permanent = readAccount({
    mobileKey: "REVIEWER_TEST_MOBILE",
    otpKey: "REVIEWER_TEST_OTP",
    nameKey: "REVIEWER_TEST_NAME",
    defaultName: "Google Play Reviewer",
    userType: "client",
    role: REVIEWER_ROLES.PERMANENT
  });

  let deletionTest = readAccount({
    mobileKey: "REVIEWER_DELETION_TEST_MOBILE",
    otpKey: "REVIEWER_DELETION_TEST_OTP",
    nameKey: "REVIEWER_DELETION_TEST_NAME",
    defaultName: "Google Play Reviewer (Deletion Test)",
    userType: "client",
    role: REVIEWER_ROLES.DELETION_TEST
  });

  const adminReviewer = readAccount({
    mobileKey: "ADMIN_REVIEWER_MOBILE",
    otpKey: "ADMIN_REVIEWER_OTP",
    nameKey: "ADMIN_REVIEWER_NAME",
    defaultName: "Google Play Admin Reviewer",
    userType: "admin",
    role: "admin_reviewer"
  }) || readAccount({
    mobileKey: "REVIEWER_ADMIN_MOBILE",
    otpKey: "REVIEWER_ADMIN_OTP",
    nameKey: "REVIEWER_ADMIN_NAME",
    defaultName: "Google Play Admin Reviewer",
    userType: "admin",
    role: "admin_reviewer"
  });

  const staffReviewer = readAccount({
    mobileKey: "STAFF_REVIEWER_MOBILE",
    otpKey: "STAFF_REVIEWER_OTP",
    nameKey: "STAFF_REVIEWER_NAME",
    defaultName: "Google Play Staff Reviewer",
    userType: "staff",
    role: "staff_reviewer"
  }) || readAccount({
    mobileKey: "REVIEWER_STAFF_MOBILE",
    otpKey: "REVIEWER_STAFF_OTP",
    nameKey: "REVIEWER_STAFF_NAME",
    defaultName: "Google Play Staff Reviewer",
    userType: "staff",
    role: "staff_reviewer"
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

  return [permanent, deletionTest, adminReviewer, staffReviewer].filter(Boolean);
};

/*
  Exact match for mobile number, validating optional expected userType.
*/
const findReviewerAccount = (mobileNumber, userType) => {
  const cleaned = String(mobileNumber || "").trim();
  if (!cleaned) return null;

  const accounts = getReviewerAccounts();
  return accounts.find((account) => {
    if (account.mobileNumber !== cleaned) return false;
    if (userType) {
      if (account.userType === userType) return true;
      if ((userType === "admin" || userType === "staff") && (account.userType === "admin" || account.userType === "staff")) {
        return true;
      }
      return false;
    }
    return true;
  }) || null;
};

const isReviewerMobile = (mobileNumber, userType) => {
  return Boolean(findReviewerAccount(mobileNumber, userType));
};

const getReviewerFixedOtp = (mobileNumber, userType) => {
  const account = findReviewerAccount(mobileNumber, userType);
  return account ? account.otp : null;
};

const getReviewerRole = (mobileNumber, userType) => {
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
  Keeps a reviewer account available during review. Only creates the account when
  the number is completely unused.
*/
const ensureReviewerAccount = async (mobileNumber) => {
  const config = findReviewerAccount(mobileNumber);

  if (!config) return null;

  const existing = await User.findOne({ mobileNumber: config.mobileNumber });

  if (existing) {
    if (existing.userType !== config.userType && (config.userType === "admin" || config.userType === "staff")) {
      existing.userType = config.userType;
      await existing.save();
    }
    return existing;
  }

  try {
    const created = await User.create({
      fullName: config.fullName,
      mobileNumber: config.mobileNumber,
      email: "",
      userType: config.userType,
      status: "active",
      lastLoginAt: null,
      currentLoginAt: null
    });

    console.info("[reviewer-auth] Reviewer account provisioned", {
      reviewerRole: config.role,
      userType: config.userType,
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
