/*
  GET /client/privacy-policy

  Content mirrors the Client Flutter app Privacy Policy screen:
  adinnoutdoors/lib/screens/privacy_policy_screen.dart
  Keep both in sync when the policy changes.
*/

const { renderPage, contactBlock } = require("./layout");

const SECTIONS = [
  "App Introduction & Developer Identity",
  "Information We Collect",
  "Photos, Documents & Files",
  "Location Data",
  "Financial & Payment Records",
  "Authentication & OTP Processing",
  "How We Use Information",
  "Data Sharing & Third Parties",
  "Data Storage & Security",
  "Data Retention",
  "Account & Data Deletion",
  "User Privacy Rights",
  "Children's Privacy",
  "Changes to Privacy Policy",
  "Contact Information & Support"
];

const h = (n) => `<h2 id="s${n}">${n}. ${SECTIONS[n - 1].replace("&", "&amp;").replace("'", "&#39;")}</h2>`;

const render = () => {
  const deletionUrl = "/client/account-deletion";

  const body = `
<section class="card">
<span class="pill">Legal &amp; Privacy</span>
<h1>Privacy Policy</h1>
<div class="meta">Effective Date: August 1, 2026 &bull; Last Updated: December 1, 2026 &bull; App: Adinn One View</div>
<hr style="border:0;border-top:1px solid var(--border);margin:16px 0">
<p>At Adinn Outdoors, we respect your privacy and are committed to protecting your personal data. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our mobile application, web platform, and associated services (collectively, "Adinn One View").</p>
</section>

<nav class="card toc" aria-label="Table of Contents">
<h3>Table of Contents</h3>
<ol>${SECTIONS.map((s, i) => `<li><a href="#s${i + 1}">${s.replace("&", "&amp;").replace("'", "&#39;")}</a></li>`).join("")}</ol>
</nav>

<article class="card">
${h(1)}
<p>Adinn One View is an enterprise outdoor advertising management and campaign verification platform developed and operated by Adinn Outdoors ("we", "our", or "us"). This Privacy Policy applies to all users of the Adinn One View mobile application and web portal.</p>

${h(2)}
<p>We collect personal and business information that you voluntarily provide to us when registering for an account, accessing dashboards, or communicating with our team. This includes:</p>
<ul>
<li>Account &amp; Profile Details: Full name, registered mobile number, email address, and enterprise client credentials.</li>
<li>Business &amp; Campaign Data: Information regarding outdoor hoarding sites, campaign bookings, execution schedules, and monitoring records.</li>
</ul>

${h(3)}
<p>Where applicable to your campaign management and proof of execution workflows, the app may process or transmit photos, site audit reports, creative assets, and documents uploaded by field representatives or client users to verify outdoor advertising displays.</p>

${h(4)}
<p>Where applicable, location data (such as GPS coordinates) may be processed when verifying outdoor advertising billboard sites, conducting site audits, or capturing geo-verified campaign execution proofs in the field.</p>

${h(5)}
<p>Where applicable for enterprise billing and campaign settlements, we may record financial and transaction metadata, invoices, billing addresses, and payment history associated with client advertising accounts.</p>

${h(6)}
<p>To secure your account and verify your identity, we use One-Time Passwords (OTP) transmitted via SMS gateway services to your registered mobile number during login, registration, and account deletion verification flows.</p>

${h(7)}
<p>We use the collected information for legitimate business and operational purposes, including:</p>
<ul>
<li>Authenticating user identity and protecting account security.</li>
<li>Managing outdoor advertising campaigns, site listings, and proof of execution reports.</li>
<li>Generating billing records, invoices, and managing client accounts.</li>
<li>Providing customer support, service announcements, and administrative notices.</li>
<li>Complying with applicable legal obligations and regulatory requirements.</li>
</ul>

${h(8)}
<p>We do not sell, rent, or trade your personal information. We share data only with trusted third-party service providers necessary to operate our services, such as:</p>
<ul>
<li>SMS Gateway Providers: For transmitting OTP verification codes.</li>
<li>Cloud Infrastructure &amp; Hosting Providers: For secure backend server hosting (Render) and web platform hosting (Netlify).</li>
<li>Legal Authorities: When required by law, subpoena, or legal process to protect our rights or public safety.</li>
</ul>

${h(9)}
<p>We implement standard administrative, technical, and physical security measures, including HTTPS encryption in transit, to protect your information. However, no electronic transmission over the internet or storage system can be guaranteed 100% secure.</p>

${h(10)}
<p>We retain personal information for as long as your account remains active or as necessary to provide our services and support business operations.</p>
<p>When an account deletion request is approved and processed, we delete or anonymize personal information associated with the account, except for information that must be retained for legal, regulatory, accounting, tax, dispute resolution or legitimate business record-keeping purposes.</p>
<p>Business records such as invoices, payment transactions, rental agreements and financial records may be retained for the period required by applicable laws and regulations.</p>
<p>Information retained for these purposes is protected and is not used for unrelated purposes. Once the applicable retention period expires, the information will be securely deleted or anonymized.</p>
<p>Users can request account deletion through the application or our public Account Deletion webpage:</p>
<p><a href="${deletionUrl}">${deletionUrl}</a></p>

${h(11)}
<p>You have the right to request the permanent deletion of your account and associated personal data at any time. You can initiate account deletion directly within the mobile or web app via Profile -&gt; Delete Account, or by visiting our dedicated public Account Deletion page at:</p>
<p><a href="${deletionUrl}">${deletionUrl}</a></p>
<p>Upon verifying your request via OTP, your account data and personal records are permanently removed from our active databases in accordance with our data removal procedures.</p>

${h(12)}
<p>Depending on your jurisdiction, you may have rights to access, correct, or request deletion of your personal data, or restrict certain processing activities. To exercise these rights, please contact us using the details below.</p>

${h(13)}
<p>Adinn One View is an enterprise B2B platform intended for business clients, advertising professionals, and adult users. We do not knowingly collect personal information from children under the age of 13.</p>

${h(14)}
<p>We may update this Privacy Policy from time to time. Any changes will be posted on this page with a revised effective date. We encourage you to review this policy periodically.</p>

${h(15)}
<p>If you have any questions, concerns, or requests regarding this Privacy Policy or your personal data, please contact us at:</p>
${contactBlock()}
</article>

<section class="card cta">
<h2>Looking to Delete Your Account?</h2>
<p style="color:var(--text);font-weight:600">You can permanently delete your Adinn One View account and personal data at any time via our secure verification portal.</p>
<a class="btn" href="${deletionUrl}">Go to Account Deletion Page</a>
</section>`;

  return renderPage({
    title: "Privacy Policy",
    description: "Adinn One View Privacy Policy - how Adinn Outdoors collects, uses and protects your data.",
    app: "client",
    active: "privacy",
    body
  });
};

module.exports = { render };
