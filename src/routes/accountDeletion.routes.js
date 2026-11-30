const express = require("express");

const {
  sendAccountDeletionOtp,
  verifyAccountDeletionOtp,
  confirmAccountDeletion,
  getAccountDeletionStatus
} = require("../controllers/accountDeletion.controller");

const { optionalProtect } = require("../middlewares/auth.middleware");
const { rateLimit } = require("../middlewares/rateLimit.middleware");

const router = express.Router();

/*
  Shared by the Android app, the logged-in web app and the public
  /account-deletion web page. Login is optional; when a session token is
  sent, the request is bound to that signed-in account.
*/

router.post(
  "/send-otp",
  rateLimit({ name: "deletion-send-otp", maxPerIp: 20, maxPerMobile: 3 }),
  optionalProtect,
  sendAccountDeletionOtp
);

router.post(
  "/verify-otp",
  rateLimit({ name: "deletion-verify-otp", maxPerIp: 30, maxPerMobile: 8 }),
  optionalProtect,
  verifyAccountDeletionOtp
);

router.post(
  "/confirm",
  rateLimit({ name: "deletion-confirm", maxPerIp: 20, maxPerMobile: 0 }),
  optionalProtect,
  confirmAccountDeletion
);

router.get(
  "/status/:referenceId",
  rateLimit({ name: "deletion-status", maxPerIp: 60, maxPerMobile: 0 }),
  getAccountDeletionStatus
);

module.exports = router;
