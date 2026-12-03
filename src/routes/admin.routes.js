const express = require("express");

const {
  sendAdminOtp,
  verifyAdminOtp,
  registerStaff,
  updateStaff,
  deleteStaff,
  getAdminProfile,
  updateProfile,
  updateProfileImage,
  getAllStaff
} = require("../controllers/admin.controller");

const { protect, allowRoles } = require("../middlewares/auth.middleware");
const { uploadProofImage } = require("../middlewares/proofUpload.middleware");

const router = express.Router();

router.post("/send-otp", sendAdminOtp);
router.post("/verify-otp", verifyAdminOtp);

router.get("/profile", protect, allowRoles("admin", "staff"), getAdminProfile);
router.put("/profile", protect, allowRoles("admin", "staff"), uploadProofImage.single("profileImage"), updateProfile);
router.put("/profile/image", protect, allowRoles("admin", "staff"), uploadProofImage.single("profileImage"), updateProfileImage);

router.post("/staff/register", protect, allowRoles("admin"), uploadProofImage.single("profileImage"), registerStaff);
router.get("/staff", protect, allowRoles("admin"), getAllStaff);
router.put("/staff/:id", protect, allowRoles("admin"), uploadProofImage.single("profileImage"), updateStaff);
router.delete("/staff/:id", protect, allowRoles("admin"), deleteStaff);

module.exports = router;