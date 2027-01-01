(function () {
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function cfg() {
    var a = window.MFM_CONFIG || {};
    var b = window.MFM || {};
    return {
      url: a.SUPABASE_URL || b.supabaseUrl || "",
      key: a.SUPABASE_ANON_KEY || b.supabaseAnonKey || ""
    };
  }

  function endpoint() {
    var c = cfg();
    if (c.url) return String(c.url).replace(/\/$/, "") + "/functions/v1/lead";
    return "";
  }

  function utm() {
    var out = {};
    var q = new URLSearchParams(location.search);
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach(function (k) {
      var v = q.get(k);
      if (v) out[k] = v;
    });
    return out;
  }

  function val(form, name) {
    var el = form.querySelector('[name="' + name + '"]');
    return el ? String(el.value || "").trim() : "";
  }

  document.querySelectorAll("form.mfm-form").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var err = form.querySelector(".mfm-form-error");
      function fail(msg) {
        if (!err) return;
        err.hidden = false;
        err.textContent = msg;
      }
      if (err) err.hidden = true;

      var kind = form.getAttribute("data-form");
      var first = val(form, "first_name");
      var last = val(form, "last_name");
      var email = val(form, "email");
      var phone = val(form, "phone");
      var website = val(form, "website");
      var consentEl = form.querySelector('[name="consent"]');
      var consent = !!(consentEl && consentEl.checked);
      var consentRequired = form.getAttribute("data-consent") === "required";

      if (!first) return fail("Please enter your first name.");
      if (form.querySelector('[name="last_name"]') && !last) return fail("Please enter your last name.");
      if (!EMAIL_RE.test(email)) return fail("Please enter a valid email.");
      if (consentRequired && !consent) return fail("Please check the box to agree to emails.");

      var url = endpoint();
      if (!url) return fail("This form is not connected yet.");

      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;

      var c = cfg();
      var headers = { "Content-Type": "application/json" };
      if (c.key) {
        headers.apikey = c.key;
        headers.Authorization = "Bearer " + c.key;
      }

      var body = {
        form: kind,
        first_name: first,
        last_name: last,
        email: email,
        phone: phone,
        consent: consent,
        website: website,
        page: location.href,
        utm: utm()
      };

      fetch(url, { method: "POST", headers: headers, body: JSON.stringify(body) })
        .then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, data: data };
          }).catch(function () {
            return { ok: false, data: {} };
          });
        })
        .then(function (r) {
          if (!r.ok || !r.data || !r.data.ok) {
            if (btn) btn.disabled = false;
            return fail((r.data && r.data.error) || "Something went wrong. Please try again.");
          }
          var next = r.data.redirect || "/calculator/?ready=1";
          if (next === "/calculator?ready=1") next = "/calculator/?ready=1";
          location.href = next;
        })
        .catch(function () {
          if (btn) btn.disabled = false;
          fail("Something went wrong. Please try again.");
        });
    });
  });
})();
