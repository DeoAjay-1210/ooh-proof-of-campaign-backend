const express = require("express");

const {
  sendClientRegisterOtp,
  verifyClientRegisterOtp,
  sendClientLoginOtp,
  verifyClientLoginOtp,
  getClientProfile
} = require("../controllers/client.controller");

const { protect, allowRoles } = require("../middlewares/auth.middleware");
const { rateLimit } = require("../middlewares/rateLimit.middleware");

const router = express.Router();

const sendOtpLimiter = rateLimit({
  name: "client-send-otp",
  maxPerIp: 30,
  maxPerMobile: 5
});

const verifyOtpLimiter = rateLimit({
  name: "client-verify-otp",
  maxPerIp: 50,
  maxPerMobile: 10
});

router.post("/register/send-otp", sendOtpLimiter, sendClientRegisterOtp);
router.post("/register/verify-otp", verifyOtpLimiter, verifyClientRegisterOtp);

router.post("/login/send-otp", sendOtpLimiter, sendClientLoginOtp);
router.post("/login/verify-otp", verifyOtpLimiter, verifyClientLoginOtp);

router.get(
  "/profile",
  protect,
  allowRoles("client"),
  getClientProfile
);

module.exports = router;
