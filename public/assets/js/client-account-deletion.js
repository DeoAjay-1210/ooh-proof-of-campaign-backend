/*
  Public client account deletion page (/client/account-deletion).
  Uses the existing client deletion API without a login token:
    POST /api/account-deletion/send-otp   { mobileNumber }
    POST /api/account-deletion/verify-otp { mobileNumber, otp }
    POST /api/account-deletion/confirm    { deletionToken, confirmation: "DELETE" }
    GET  /api/account-deletion/status/:referenceId
*/
(function () {
  "use strict";

  var API = "/api/account-deletion";
  var $ = function (id) { return document.getElementById(id); };
  var state = { mobile: "", token: "", timer: null, busy: false };

  function show(step) {
    document.querySelectorAll("#deletion-app [data-step]").forEach(function (el) {
      el.classList.toggle("hidden", el.getAttribute("data-step") !== step);
    });
    hideMessages();
  }

  function hideMessages() {
    $("error").classList.add("hidden");
    $("notice").classList.add("hidden");
  }

  function showError(message) {
    $("notice").classList.add("hidden");
    $("error").textContent = message;
    $("error").classList.remove("hidden");
  }

  function showNotice(message) {
    $("error").classList.add("hidden");
    $("notice").textContent = message;
    $("notice").classList.remove("hidden");
  }

  function maskMobile(mobile) {
    return mobile.length < 4 ? "******" : new Array(mobile.length - 3).join("•") + mobile.slice(-4);
  }

  function formatDate(value) {
    if (!value) return "-";
    var d = new Date(value);
    return isNaN(d) ? "-" : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }

  function summary(container, rows) {
    container.innerHTML = "";
    rows.forEach(function (row) {
      if (!row[1]) return;
      var div = document.createElement("div");
      div.className = "row";
      var a = document.createElement("span");
      var b = document.createElement("span");
      a.textContent = row[0];
      b.textContent = row[1];
      div.appendChild(a);
      div.appendChild(b);
      container.appendChild(div);
    });
  }

  function request(method, url, body) {
    return fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          json.statusCode = res.status;
          return json;
        });
      })
      .catch(function () {
        return { success: false, message: "Network error. Please check your connection and try again." };
      });
  }

  function setBusy(form, busy) {
    state.busy = busy;
    form.querySelectorAll("button").forEach(function (b) { b.disabled = busy; });
  }

  function startTimer(minutes) {
    clearInterval(state.timer);
    var remaining = Math.max(1, minutes) * 60;
    var tick = function () {
      var m = Math.floor(remaining / 60), s = remaining % 60;
      $("otp-timer").textContent = remaining > 0
        ? "OTP expires in " + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0")
        : "This OTP has expired. Please request a new OTP to continue.";
      if (remaining-- <= 0) clearInterval(state.timer);
    };
    tick();
    state.timer = setInterval(tick, 1000);
  }

  function sendOtp(form) {
    setBusy(form, true);
    return request("POST", API + "/send-otp", { mobileNumber: state.mobile }).then(function (res) {
      setBusy(form, false);
      if (!res.success) {
        showError(res.message || "Unable to send OTP. Please try again.");
        return false;
      }
      show("otp");
      $("otp-hint").textContent = "Enter the 6-digit code sent to +91 " + maskMobile(state.mobile) + ".";
      startTimer(Number(res.data && res.data.expiresInMinutes) || 5);
      showNotice(res.message || "OTP sent successfully");
      $("otp").value = "";
      $("otp").focus();
      return true;
    });
  }

  $("form-mobile").addEventListener("submit", function (e) {
    e.preventDefault();
    if (state.busy) return;
    var mobile = $("mobile").value.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      showError("Please enter a valid 10-digit mobile number.");
      return;
    }
    state.mobile = mobile;
    sendOtp(this);
  });

  $("btn-resend").addEventListener("click", function () {
    if (!state.busy) sendOtp($("form-otp"));
  });

  $("btn-change").addEventListener("click", function () {
    clearInterval(state.timer);
    show("mobile");
    $("mobile").focus();
  });

  $("form-otp").addEventListener("submit", function (e) {
    e.preventDefault();
    if (state.busy) return;
    var form = this;
    var otp = $("otp").value.replace(/\D/g, "");
    if (!/^\d{6}$/.test(otp)) {
      showError("Please enter the 6-digit OTP sent to your mobile number.");
      return;
    }
    setBusy(form, true);
    request("POST", API + "/verify-otp", { mobileNumber: state.mobile, otp: otp }).then(function (res) {
      setBusy(form, false);
      var token = res.data && res.data.deletionToken;
      if (!res.success || !token) {
        showError(res.message || "The verification code is incorrect or has expired.");
        return;
      }
      clearInterval(state.timer);
      state.token = token;
      var acc = res.data.account || {};
      summary($("account-summary"), [
        ["Name", acc.maskedName],
        ["Mobile", acc.maskedMobile],
        ["Account type", acc.accountType],
        ["Member since", acc.memberSince]
      ]);
      $("confirm-check").checked = false;
      $("btn-delete").disabled = true;
      show("confirm");
    });
  });

  $("confirm-check").addEventListener("change", function () {
    $("btn-delete").disabled = !this.checked;
  });

  $("btn-cancel").addEventListener("click", function () {
    state.token = "";
    show("mobile");
    showNotice("Your account has not been deleted.");
  });

  $("btn-delete").addEventListener("click", function () {
    if (state.busy || !$("confirm-check").checked) return;
    var btn = this;
    state.busy = true;
    btn.disabled = true;
    request("POST", API + "/confirm", { deletionToken: state.token, confirmation: "DELETE" }).then(function (res) {
      state.busy = false;
      if (!res.success) {
        btn.disabled = false;
        if (res.statusCode === 401) {
          show("mobile");
          showError("Your verification has timed out. Please verify your mobile number again.");
          return;
        }
        showError(res.message || "Account deletion could not be completed. Please try again.");
        return;
      }
      state.token = "";
      var r = res.data || {};
      summary($("receipt"), [
        ["Reference", r.referenceId],
        ["Status", r.statusLabel || "Account and personal data deleted"],
        ["Completed", formatDate(r.completedAt)]
      ]);
      show("done");
    });
  });

  $("form-status").addEventListener("submit", function (e) {
    e.preventDefault();
    var ref = $("reference").value.trim().toUpperCase();
    $("status-result").classList.add("hidden");
    $("status-error").classList.add("hidden");
    if (!ref) return;
    request("GET", API + "/status/" + encodeURIComponent(ref)).then(function (res) {
      if (!res.success) {
        $("status-error").textContent = res.message || "No deletion request found for this reference";
        $("status-error").classList.remove("hidden");
        return;
      }
      var r = res.data || {};
      summary($("status-result"), [
        ["Reference", r.referenceId],
        ["Status", r.statusLabel],
        ["Requested", formatDate(r.requestedAt)],
        ["Completed", formatDate(r.completedAt)]
      ]);
      $("status-result").classList.remove("hidden");
    });
  });
})();
