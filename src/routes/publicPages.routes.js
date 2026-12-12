const express = require("express");

const clientPrivacyPolicy = require("../pages/clientPrivacyPolicy.page");
const clientAccountDeletion = require("../pages/clientAccountDeletion.page");
const adminPrivacyPolicy = require("../pages/adminPrivacyPolicy.page");
const adminAccountDeletion = require("../pages/adminAccountDeletion.page");

/*
  Public HTML pages (no login) used as the Google Play Console
  Privacy Policy and Delete Account URLs.
*/
const router = express.Router();

const sendHtml = (page) => (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.type("html").send(page.render());
};

router.get(["/client/privacy-policy", "/client/privacy-policy/"], sendHtml(clientPrivacyPolicy));
router.get(["/client/account-deletion", "/client/account-deletion/"], sendHtml(clientAccountDeletion));
router.get(["/admin/privacy-policy", "/admin/privacy-policy/"], sendHtml(adminPrivacyPolicy));
router.get(["/admin/account-deletion", "/admin/account-deletion/"], sendHtml(adminAccountDeletion));

module.exports = router;
