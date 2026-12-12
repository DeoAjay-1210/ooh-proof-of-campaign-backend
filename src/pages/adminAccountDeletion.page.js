/*
  GET /admin/account-deletion

  Public page for Admin & Staff users of the Adinn One View Admin app.
  Lets a user request deletion without logging in (OTP to the registered
  mobile number) and check the status of a request by its Request ID.
  Client-side logic: /assets/js/admin-account-deletion.js
  API: /api/admin/account-deletion/public/*
*/

const { renderPage, contactBlock } = require("./layout");
const { getProcessingDays } = require("../services/adminAccountDeletion.service");

const render = () => {
  const days = getProcessingDays();

  const body = `
<section class="card">
<span class="pill">Account &amp; Data Deletion</span>
<h1>Request Deletion of Your Adinn One View Admin Account</h1>
<p>Admin and Staff users of the Adinn One View Admin app can request permanent deletion of their account and the personal data linked to it. You do not need to log in or have the app installed. We verify that the account is yours with a one-time code (OTP) sent to your registered mobile number.</p>
<p>If you are logged in, you can also go to <strong>More &rarr; Delete Account</strong> in the app.</p>
</section>

<section class="card">
<h2 style="margin-top:0">How it works</h2>
<ol>
<li>Enter the mobile number registered to your Admin or Staff account and confirm the request.</li>
<li>Enter the 6-digit OTP sent to that number to verify the account is yours.</li>
<li>Your request is submitted with status <span class="badge pending">Pending</span> and you receive a Request ID.</li>
<li>An authorised Adinn administrator reviews the request. It moves to <span class="badge processing">Processing</span> and then <span class="badge completed">Completed</span> (account deleted) or <span class="badge rejected">Rejected</span> (with a reason).</li>
</ol>
<p>Requests are processed within ${days} days. Submitting a request does not delete the account immediately; you can keep using it until the request is completed. Only one active request per account is allowed. If a request is rejected you may submit a new one.</p>
</section>

<section class="grid" style="margin-bottom:20px">
<div class="info"><h3>Account information deleted</h3><ul>
<li>Your profile: full name, mobile number and email address</li>
<li>Your profile photo, if one was stored</li>
<li>Login history (last and current sign-in times) and session access</li>
<li>OTP verification records linked to your number</li>
</ul></div>
<div class="info"><h3>Associated data deleted</h3><ul>
<li>Your link to the organisation's records: proofs, hoardings and uploads you created no longer identify you once your account is deleted.</li>
<li>You are signed out of every device and can no longer log in.</li>
</ul></div>
<div class="info"><h3>What we keep</h3><ul>
<li>Campaign proof photos (with timestamps and location), hoarding site records and upload batches are business records of Adinn and its advertisers. They are retained for as long as needed for the related advertising contracts and for the period required by applicable laws and regulations.</li>
<li>A record of your deletion request (Request ID, dates, status and remarks), with your name removed and your mobile number masked to the last 4 digits, kept as proof that the request was handled.</li>
</ul></div>
<div class="info"><h3>Before you continue</h3><ul>
<li>Deletion cannot be undone once completed.</li>
<li>If your account is the only Admin account, another Admin must be created before the request can be completed.</li>
</ul></div>
</section>

<section class="card" id="deletion-app" aria-live="polite">
<noscript><div class="alert error">Please enable JavaScript to submit a request on this page, or contact us using the details below.</div></noscript>

<div data-step="mobile">
<div class="step-label">STEP 1 OF 2</div>
<h2 style="margin-top:6px">Verify it's your account</h2>
<p>Enter the mobile number registered to your Admin or Staff account. We'll send a one-time code to confirm it's you.</p>
<form id="form-mobile" novalidate>
<label class="field" for="mobile">Registered mobile number</label>
<input id="mobile" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="10-digit mobile number" required>
<label class="field" for="reason">Reason (optional)</label>
<textarea id="reason" rows="3" maxlength="500" placeholder="Tell us why you are leaving (optional)"></textarea>
<label class="check"><input type="checkbox" id="confirm-check"> I want to request permanent deletion of my account and understand that it cannot be undone once completed.</label>
<div class="actions"><button class="btn" type="submit" id="btn-send" disabled>Send OTP</button></div>
</form>
</div>

<div data-step="otp" class="hidden">
<div class="step-label">STEP 2 OF 2</div>
<h2 style="margin-top:6px">Enter verification code</h2>
<p id="otp-hint">Enter the 6-digit code sent to your registered mobile number.</p>
<form id="form-otp" novalidate>
<label class="field" for="otp">One-time code</label>
<input id="otp" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6-digit code" required>
<div class="actions">
<button class="btn" type="submit">Verify &amp; Submit Request</button>
<button class="btn link" type="button" id="btn-change">Change number</button>
<button class="btn link" type="button" id="btn-resend">Resend OTP</button>
</div>
<p class="meta" id="otp-timer"></p>
</form>
</div>

<div data-step="done" class="hidden">
<h2 style="margin-top:0" id="done-title">Your deletion request has been submitted</h2>
<div class="summary" id="receipt"></div>
<p>Save your Request ID. You can check the status below at any time.</p>
</div>

<div class="alert error hidden" id="error"></div>
<div class="alert success hidden" id="notice"></div>
</section>

<section class="card">
<h3>Check request status</h3>
<p>Enter the Request ID you received (for example ADR-20261212-XXXXXXXXXX).</p>
<form id="form-status" novalidate>
<input id="reference" type="text" maxlength="40" placeholder="Request ID" autocomplete="off">
<div class="actions"><button class="btn ghost" type="submit">Check status</button></div>
</form>
<div class="summary hidden" id="status-result"></div>
<div class="alert error hidden" id="status-error"></div>
</section>

<section class="card">
<h3>Need help?</h3>
<p>If you no longer have access to your registered mobile number, contact your Adinn administrator or our support team and we will help you with your request:</p>
${contactBlock()}
<p style="margin-top:14px">Read our <a href="/admin/privacy-policy">Privacy Policy</a>. Client users should use the <a href="/client/account-deletion">Client account deletion page</a>.</p>
</section>`;

  return renderPage({
    title: "Account Deletion",
    description: "Request deletion of your Adinn One View Admin or Staff account.",
    app: "admin",
    active: "deletion",
    body,
    script: "/assets/js/admin-account-deletion.js"
  });
};

module.exports = { render };
