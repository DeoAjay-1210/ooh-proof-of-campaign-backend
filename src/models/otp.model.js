const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema(
  {
    mobileNumber: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    userType: {
      type: String,
      enum: ["admin", "staff", "client"],
      required: true,
      index: true
    },

    otpHash: {
      type: String,
      required: true
    },

    expiresAt: {
      type: Date,
      required: true,
      expires: 0
    },

    isUsed: {
      type: Boolean,
      default: false
    },

    attempts: {
      type: Number,
      default: 0
    },

    metadata: {
      type: Object,
      default: {}
    },

    /*
      Separates OTPs issued for account deletion from login/register OTPs
      so a deletion OTP can never be used to log in (and vice versa).
      Existing records without this field are treated as "auth".
    */
    purpose: {
      type: String,
      enum: ["auth", "account_deletion"],
      default: "auth",
      index: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Otp", otpSchema);