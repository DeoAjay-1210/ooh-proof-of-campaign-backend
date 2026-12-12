/*
  GET /client/account-deletion

  Content and flow mirror the Client Flutter app Account Deletion screen:
  adinnoutdoors/lib/screens/account_deletion_screen.dart

  The form uses the EXISTING, unchanged client deletion API
  (/api/account-deletion/send-otp -> verify-otp -> confirm) without a login
  token, so requests are recorded with channel "public_web".
  Client-side logic: /assets/js/client-account-deletion.js
*/

const { renderPage, contactBlock } = require("./layout");

const render = () => {
  const body = `
<section class="card">
<span class="pill">Account &amp; Data Deletion</span>
<h1>Delete Your Adinn One View Account</h1>
<p>You can permanently delete your Adinn One View client account and the personal data linked to it. You do not need the app installed. We will verify that the account is yours with a one-time code sent to your registered mobile number.</p>
<p>In the app you can also go to <strong>Profile &rarr; Delete Account</strong>.</p>
</section>

<section class="grid" style="margin-bottom:20px">
<div class="info"><h3>What will be deleted</h3><ul>
<li>Your profile: name, mobile number and email address</li>
<li>Login history (last and current sign-in times)</li>
<li>Verification codes and registration details linked to your number</li>
<li>Your profile photo, if one was stored</li>
</ul></div>
<div class="info"><h3>What is not part of your account</h3><ul>
<li>Advertising sites, campaign and proof-of-display records belong to Adinn and its advertisers. They are not personal data of your account and remain available to the organisation.</li>
</ul></div>
<div class="info"><h3>What we keep</h3><ul>
<li>A deletion receipt with a reference number, date and status. It contains no name, phone number or email address.</li>
</ul></div>
<div class="info"><h3>When it happens</h3><ul>
<li>Deletion is completed immediately after you confirm.</li>
<li>You will be signed out on every device. This cannot be undone.</li>
</ul></div>
</section>

<section class="card" id="deletion-app" aria-live="polite">
<noscript><div class="alert error">Please enable JavaScript to delete your account on this page, or contact us using the details below.</div></noscript>

<div data-step="mobile">
<div class="step-label">STEP 1 OF 3</div>
<h2 style="margin-top:6px">Verify it's your account</h2>
<p>Enter the mobile number registered to your account. We'll send a one-time code to confirm it's you.</p>
<form id="form-mobile" novalidate>
<label class="field" for="mobile">Registered mobile number</label>
<input id="mobile" name="mobile" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="10-digit mobile number" required>
<div class="actions"><button class="btn" type="submit">Send OTP</button></div>
</form>
</div>

<div data-step="otp" class="hidden">
<div class="step-label">STEP 2 OF 3</div>
<h2 style="margin-top:6px">Enter verification code</h2>
<p id="otp-hint">Enter the 6-digit code sent to your registered mobile number.</p>
<form id="form-otp" novalidate>
<label class="field" for="otp">One-time code</label>
<input id="otp" name="otp" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6-digit code" required>
<div class="actions">
<button class="btn" type="submit">Verify</button>
<button class="btn link" type="button" id="btn-change">Change number</button>
<button class="btn link" type="button" id="btn-resend">Resend OTP</button>
</div>
<p class="meta" id="otp-timer"></p>
</form>
</div>

<div data-step="confirm" class="hidden">
<div class="step-label">STEP 3 OF 3</div>
<h2 style="margin-top:6px">Confirm account deletion</h2>
<p>Please check this is the account you want to delete.</p>
<div class="summary" id="account-summary"></div>
<div class="alert error" style="margin-top:16px">This permanently deletes your account and personal data. You will be signed out everywhere and will need to register again to use Adinn One View.</div>
<label class="check"><input type="checkbox" id="confirm-check"> I understand that this cannot be undone.</label>
<div class="actions">
<button class="btn" type="button" id="btn-delete" disabled>Permanently Delete Account</button>
<button class="btn ghost" type="button" id="btn-cancel">Cancel, keep my account</button>
</div>
</div>

<div data-step="done" class="hidden">
<h2 style="margin-top:0">Your account has been deleted</h2>
<div class="summary" id="receipt"></div>
<p>Keep the reference number if you contact support about this request.</p>
</div>

<div class="alert error hidden" id="error"></div>
<div class="alert success hidden" id="notice"></div>
</section>

<section class="card">
<h3>Check a previous deletion</h3>
<p>Enter the reference number you were shown after deletion (for example DEL-20261201-XXXXXXXXXX).</p>
<form id="form-status" novalidate>
<input id="reference" type="text" maxlength="40" placeholder="Reference number" autocomplete="off">
<div class="actions"><button class="btn ghost" type="submit">Check status</button></div>
</form>
<div class="summary hidden" id="status-result"></div>
<div class="alert error hidden" id="status-error"></div>
</section>

<section class="card">
<h3>Need help?</h3>
<p>If you no longer have access to your registered mobile number, please contact your Adinn account manager to request deletion, or contact us:</p>
${contactBlock()}
<p style="margin-top:14px">Read our <a href="/client/privacy-policy">Privacy Policy</a>.</p>
</section>`;

  return renderPage({
    title: "Account Deletion",
    description: "Delete your Adinn One View client account and personal data.",
    app: "client",
    active: "deletion",
    body,
    script: "/assets/js/client-account-deletion.js"
  });
};

module.exports = { render };
