/*
  Public Admin/Staff account deletion request page (/admin/account-deletion).
    POST /api/admin/account-deletion/public/send-otp   { mobileNumber }
    POST /api/admin/account-deletion/public/verify-otp { mobileNumber, otp, reason }
    GET  /api/admin/account-deletion/public/status/:requestId
*/
(function () {
  "use strict";

  var API = "/api/admin/account-deletion/public";
  var $ = function (id) { return document.getElementById(id); };
  var state = { mobile: "", timer: null, busy: false };
  var STATUS_TEXT = { pending: "Pending", processing: "Processing", completed: "Completed", rejected: "Rejected" };

  function show(step) {
    document.querySelectorAll("#deletion-app [data-step]").forEach(function (el) {
      el.classList.toggle("hidden", el.getAttribute("data-step") !== step);
    });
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
    if (!value) return "";
    var d = new Date(value);
    return isNaN(d) ? "" : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }

  function renderRequest(container, r) {
    container.innerHTML = "";
    var rows = [
      ["Request ID", r.requestId],
      ["Status", null, r.status],
      ["Account type", r.accountType === "admin" ? "Admin" : "Staff"],
      ["Submitted", formatDate(r.submittedAt)],
      ["Processed", formatDate(r.processedAt)],
      ["Remarks", r.remarks],
      ["Rejection reason", r.rejectionReason]
    ];
    rows.forEach(function (row) {
      if (!row[1] && !row[2]) return;
      var div = document.createElement("div");
      div.className = "row";
      var a = document.createElement("span");
      var b = document.createElement("span");
      a.textContent = row[0];
      if (row[2]) {
        var badge = document.createElement("span");
        badge.className = "badge " + row[2];
        badge.textContent = STATUS_TEXT[row[2]] || row[2];
        b.appendChild(badge);
      } else {
        b.textContent = row[1];
      }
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
    if (!busy) $("btn-send").disabled = !$("confirm-check").checked;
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
        return;
      }
      show("otp");
      $("otp-hint").textContent = "Enter the 6-digit code sent to +91 " + maskMobile(state.mobile) + ".";
      startTimer(Number(res.data && res.data.expiresInMinutes) || 5);
      showNotice(res.message || "OTP sent successfully");
      $("otp").value = "";
      $("otp").focus();
    });
  }

  $("confirm-check").addEventListener("change", function () {
    $("btn-send").disabled = !this.checked || state.busy;
  });

  $("form-mobile").addEventListener("submit", function (e) {
    e.preventDefault();
    if (state.busy || !$("confirm-check").checked) return;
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
    request("POST", API + "/verify-otp", {
      mobileNumber: state.mobile,
      otp: otp,
      reason: $("reason").value.trim()
    }).then(function (res) {
      setBusy(form, false);
      var r = res.data && res.data.request;
      if (!res.success || !r) {
        showError(res.message || "The verification code is incorrect or has expired.");
        return;
      }
      clearInterval(state.timer);
      $("done-title").textContent = res.data.created
        ? "Your deletion request has been submitted"
        : "You already have an active deletion request";
      renderRequest($("receipt"), r);
      show("done");
      $("reference").value = r.requestId;
    });
  });

  $("form-status").addEventListener("submit", function (e) {
    e.preventDefault();
    var ref = $("reference").value.trim().toUpperCase();
    $("status-result").classList.add("hidden");
    $("status-error").classList.add("hidden");
    if (!ref) return;
    request("GET", API + "/status/" + encodeURIComponent(ref)).then(function (res) {
      var r = res.data && res.data.request;
      if (!res.success || !r) {
        $("status-error").textContent = res.message || "No deletion request found for this request ID";
        $("status-error").classList.remove("hidden");
        return;
      }
      renderRequest($("status-result"), r);
      $("status-result").classList.remove("hidden");
    });
  });
})();
