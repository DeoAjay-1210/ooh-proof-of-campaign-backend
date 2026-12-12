/*
  GET /admin/privacy-policy

  Sections 1-5 mirror the Admin Flutter app Privacy Policy screen:
  ooh-proof-of-campaign-frontend-admin/lib/views/privacy_policy_screen.dart
  Keep both in sync when the policy changes.
*/

const { renderPage, contactBlock } = require("./layout");

const SECTIONS = [
  [
    "Information We Collect",
    "We collect personal details such as your full name, mobile number, and email address provided during administrative registration or OTP authentication, along with secure session tokens."
  ],
  [
    "Campaign Proofs & Media",
    "When capturing proof of campaigns, the application records photographs, precise timestamps, and exact geotagging coordinates (latitude and longitude) to verify outdoor advertising compliance."
  ],
  [
    "Precise Location Data",
    "Geolocation data is accessed strictly during proof capture at outdoor hoarding sites to ensure accurate verification against registered hoarding coordinates."
  ],
  [
    "Data Security & Storage",
    "We enforce enterprise-grade encryption and secure access controls to protect your personal and operational data against unauthorized disclosure, alteration, or breach."
  ],
  [
    "User Rights & Deletion",
    "Authorized users may manage their profile information or request account and data deletion through approved administrative channels."
  ]
];

const esc = (s) => s.replace(/&/g, "&amp;");

const render = () => {
  const body = `
<section class="card">
<span class="pill">Legal &amp; Privacy</span>
<h1>Privacy &amp; Data Protection</h1>
<div class="meta">Effective Date: August 1, 2026 &bull; Last Updated: December 1, 2026 &bull; App: Adinn One View Admin</div>
</section>

<article class="card">
${SECTIONS.map(
  ([title, content], i) => `<h2 id="s${i + 1}">${i + 1}. ${esc(title)}</h2>
<p>${esc(content)}</p>`
).join("\n")}
<p>Admin and Staff users can request deletion of their account in the app under <strong>More &rarr; Delete Account</strong>, or without logging in on our <a href="/admin/account-deletion">Account Deletion page</a>.</p>

<h2>Contact</h2>
<p>For questions about this Privacy Policy or your personal data, please contact:</p>
${contactBlock()}
</article>

<section class="card cta">
<h2>Request Account Deletion</h2>
<p style="color:var(--text);font-weight:600">Admin and Staff users can request deletion of their Adinn One View Admin account and personal data at any time.</p>
<a class="btn" href="/admin/account-deletion">Go to Account Deletion Page</a>
</section>`;

  return renderPage({
    title: "Privacy Policy",
    description: "Adinn One View Admin Privacy Policy for Admin and Staff users.",
    app: "admin",
    active: "privacy",
    body
  });
};

module.exports = { render };
