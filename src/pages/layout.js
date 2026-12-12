/*
  Shared HTML shell for the public legal pages
  (/client/privacy-policy, /client/account-deletion,
   /admin/privacy-policy, /admin/account-deletion).

  Server-rendered, no login, no external resources. Brand colours match the
  Flutter apps (Client AppColors.primaryRed / Admin AppColors.primary).
  JavaScript is loaded from /assets/js (same origin) so the default helmet
  Content-Security-Policy (script-src 'self') keeps working.
*/

const escapeHtml = (value) =>
  String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const STYLES = `
:root{--red:#E50914;--red-soft:#FDECEC;--bg:#F6F7F9;--card:#fff;--text:#111827;--muted:#5B6472;--border:#E5E7EB;--ok:#10B981;--warn:#F59E0B;--info:#2563EB}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}
a{color:var(--red);font-weight:700}
header.top{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--border)}
header.top .bar{max-width:920px;margin:0 auto;height:64px;padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
header.top img{height:36px;width:auto;display:block}
header.top nav{display:flex;gap:16px;flex-wrap:wrap}
header.top nav a{font-size:13px;text-decoration:none}
header.top nav a[aria-current=page]{color:var(--text)}
main{max-width:920px;margin:0 auto;padding:24px 20px 48px}
.card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:26px;margin-bottom:20px;box-shadow:0 8px 20px rgba(0,0,0,.04)}
.pill{display:inline-block;background:var(--red-soft);color:var(--red);font-size:11px;font-weight:900;letter-spacing:.6px;padding:6px 12px;border-radius:999px;text-transform:uppercase}
h1{font-size:30px;line-height:1.15;margin:14px 0 8px;letter-spacing:-.6px}
h2{font-size:18px;margin:26px 0 10px;letter-spacing:-.2px;scroll-margin-top:80px}
h3{font-size:15px;margin:0 0 8px}
.meta{color:var(--muted);font-size:13.5px;font-weight:600}
p,li{color:var(--muted)}
ul{padding-left:20px;margin:6px 0 12px}
li{margin-bottom:6px}
li::marker{color:var(--red)}
.toc ol{margin:0;padding-left:20px}
.toc li{margin:4px 0}
.toc a{text-decoration:none;font-size:14px}
.contact{background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px}
.contact strong{display:block;color:var(--text);margin-bottom:6px}
.contact div{color:var(--muted);font-size:14px;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.info{border:1px solid var(--border);border-radius:16px;padding:16px;background:#fff}
.info ul{margin:0}
.cta{background:var(--red-soft);border:1px solid rgba(229,9,20,.2)}
.cta h2{color:var(--red);margin-top:0}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;padding:13px 20px;font-weight:800;font-size:14px;cursor:pointer;text-decoration:none;background:var(--red);color:#fff}
.btn[disabled]{opacity:.55;cursor:not-allowed}
.btn.ghost{background:#fff;color:var(--text);border:1px solid var(--border)}
.btn.link{background:none;color:var(--red);padding:8px 0}
label.field{display:block;font-weight:800;font-size:13px;margin:14px 0 6px;color:var(--text)}
input[type=tel],input[type=text],textarea{width:100%;padding:13px 14px;border:1px solid var(--border);border-radius:12px;font:inherit;color:var(--text);background:#fff}
input:focus,textarea:focus{outline:2px solid rgba(229,9,20,.35);border-color:var(--red)}
.check{display:flex;gap:10px;align-items:flex-start;margin:14px 0;color:var(--text);font-weight:600;font-size:14px}
.check input{margin-top:4px;width:18px;height:18px;accent-color:var(--red)}
.step-label{font-size:11px;font-weight:900;color:var(--red);letter-spacing:.6px}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;align-items:center}
.alert{border-radius:12px;padding:12px 14px;font-weight:600;font-size:14px;margin-top:14px}
.alert.error{background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA}
.alert.success{background:#ECFDF5;color:#047857;border:1px solid #A7F3D0}
.hidden{display:none!important}
.summary{border:1px solid var(--border);border-radius:14px;padding:4px 16px;margin-top:12px}
.summary .row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--border);font-size:14px}
.summary .row:last-child{border-bottom:0}
.summary .row span:first-child{color:var(--muted)}
.summary .row span:last-child{font-weight:800;text-align:right;word-break:break-all}
.badge{display:inline-block;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.4px}
.badge.pending{background:#FFFBEB;color:#B45309}
.badge.processing{background:#EFF6FF;color:#1D4ED8}
.badge.completed{background:#ECFDF5;color:#047857}
.badge.rejected{background:#FEF2F2;color:#B91C1C}
footer{max-width:920px;margin:0 auto;padding:0 20px 40px;color:var(--muted);font-size:12.5px;text-align:center}
@media (max-width:600px){h1{font-size:25px}.card{padding:20px;border-radius:16px}header.top nav{display:none}}
`;

const renderPage = ({ title, description, app, active, body, script }) => {
  const isAdmin = app === "admin";
  const base = isAdmin ? "/admin" : "/client";
  const appName = isAdmin ? "Adinn One View Admin" : "Adinn One View";

  const navLink = (key, href, label) =>
    `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} | ${escapeHtml(appName)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#E50914">
<link rel="icon" href="/assets/favicon.png" type="image/png">
<style>${STYLES}</style>
</head>
<body>
<header class="top"><div class="bar">
<a href="${base}/privacy-policy" aria-label="${escapeHtml(appName)}"><img src="/assets/adinn_logo.png" alt="Adinn"></a>
<nav>${navLink("privacy", `${base}/privacy-policy`, "Privacy Policy")}${navLink(
    "deletion",
    `${base}/account-deletion`,
    "Account Deletion"
  )}</nav>
</div></header>
<main>
${body}
</main>
<footer>&copy; ${new Date().getFullYear()} Adinn Outdoors &middot; ${escapeHtml(appName)}</footer>
${script ? `<script src="${script}" defer></script>` : ""}
</body>
</html>`;
};

// Contact details as published in the Client app Privacy Policy (section 15).
const CONTACT = {
  company: "Adinn Outdoors (Adinn One View Privacy Support)",
  email: "srbedev@adinn.co.in",
  phone: "89258 98528",
  address: "29, 1st Cross Street, Vanamamalai Nagar, Bypass road, Madurai - 625010."
};

const contactBlock = () => `<div class="contact">
<strong>${escapeHtml(CONTACT.company)}</strong>
<div>Email: <a href="mailto:${CONTACT.email}">${CONTACT.email}</a></div>
<div>Phone: <a href="tel:+91${CONTACT.phone.replace(/\s/g, "")}">${CONTACT.phone}</a></div>
<div>Address: ${escapeHtml(CONTACT.address)}</div>
</div>`;

module.exports = {
  escapeHtml,
  renderPage,
  contactBlock,
  CONTACT
};
