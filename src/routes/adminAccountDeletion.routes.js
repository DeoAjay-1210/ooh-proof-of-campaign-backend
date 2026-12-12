const express = require("express");

const {
  getMyDeletionRequestStatus,
  createMyDeletionRequest,
  sendPublicDeletionOtp,
  verifyPublicDeletionOtp,
  getPublicDeletionStatus,
  listDeletionRequests,
  updateDeletionRequest
} = require("../controllers/adminAccountDeletion.controller");

const { protect, allowRoles } = require("../middlewares/auth.middleware");
const { rateLimit } = require("../middlewares/rateLimit.middleware");

/*
  Mounted at /api/admin/account-deletion

  Account deletion REQUESTS for Admin & Staff accounts (Adinn One View Admin
  app). Client accounts keep using /api/account-deletion (unchanged).
*/
const router = express.Router();

// Logged-in Admin / Staff: own request only (identity from the JWT).
router.get(
  "/status",
  protect,
  allowRoles("admin", "staff"),
  getMyDeletionRequestStatus
);

router.post(
  "/request",
  rateLimit({ name: "admin-deletion-request", maxPerIp: 20, maxPerMobile: 0 }),
  protect,
  allowRoles("admin", "staff"),
  createMyDeletionRequest
);

// Public web page (no login): OTP proves ownership of the account.
router.post(
  "/public/send-otp",
  rateLimit({ name: "admin-deletion-send-otp", maxPerIp: 20, maxPerMobile: 3 }),
  sendPublicDeletionOtp
);

router.post(
  "/public/verify-otp",
  rateLimit({ name: "admin-deletion-verify-otp", maxPerIp: 30, maxPerMobile: 8 }),
  verifyPublicDeletionOtp
);

router.get(
  "/public/status/:requestId",
  rateLimit({ name: "admin-deletion-status", maxPerIp: 60, maxPerMobile: 0 }),
  getPublicDeletionStatus
);

// Admin review. Staff can never process requests.
router.get("/requests", protect, allowRoles("admin"), listDeletionRequests);
router.patch("/requests/:id", protect, allowRoles("admin"), updateDeletionRequest);

module.exports = router;
