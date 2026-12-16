// Mortgage Free Movement — root site free-class lead capture.
// Posts to the Supabase `root-lead` Edge Function (source "root"), which records
// the lead, adds the Brevo contact, and sends the welcome email. Never fakes success.
(function () {
  "use strict";
  var form = document.getElementById("mfm-lead-form");
  if (!form) return;
  var statusEl = document.getElementById("mfm-lead-status");
  var submitBtn = form.querySelector('button[type="submit"]');
  var cfg = window.MFM_CONFIG || {};
  var btnLabel = submitBtn ? submitBtn.textContent : "";

  function setStatus(message, kind) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.setAttribute("data-kind", kind || "info");
    statusEl.style.display = "block";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var honeypot = form.querySelector('input[name="company_website"]');
    var firstName = form.querySelector('input[name="first_name"]').value.trim();
    var email = form.querySelector('input[name="email"]').value.trim().toLowerCase();
    var phoneEl = form.querySelector('input[name="phone"]');
    var phone = phoneEl ? phoneEl.value.trim() : "";
    var consentBox = form.querySelector('input[name="consent"]');
    var consent = !!(consentBox && consentBox.checked);

    if (!firstName) return setStatus("Please add your first name so we know what to call you.", "error");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setStatus("That email doesn't look quite right — please check it and try again.", "error");
    if (!consent) return setStatus("Please tick the consent box so we can email your class access.", "error");

    var utm = {};
    new URLSearchParams(window.location.search).forEach(function (v, k) {
      if (k.indexOf("utm_") === 0) utm[k] = v;
    });

    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Sending…"; }
    setStatus("Sending…", "info");

    fetch(cfg.SUPABASE_URL + "/functions/v1/" + (cfg.LEAD_FUNCTION || "root-lead"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: "Bearer " + cfg.SUPABASE_ANON_KEY
      },
      body: JSON.stringify({
        first_name: firstName,
        email: email,
        phone: phone,
        consent: consent,
        source: cfg.SOURCE || "root",
        page: window.location.href,
        utm: utm,
        company_website: honeypot ? honeypot.value : ""
      })
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok || !data.ok) throw new Error(data.error || "Signup failed");
          return data;
        });
      })
      .then(function (data) {
        setStatus(
          data.duplicate
            ? "You're already registered — watch your inbox for your free class access."
            : "You're in. Watch your inbox — your free class access is on its way. If you don't see it in a few minutes, check spam/promotions.",
          "success"
        );
        form.reset();
      })
      .catch(function (err) {
        setStatus(err.message && err.message !== "Signup failed" ? err.message : "Something went wrong and your signup did not go through. Please try again in a minute.", "error");
      })
      .finally(function () {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = btnLabel; }
      });
  });
})();
