// Mortgage Free Movement: ad attribution, visit tracking, and Meta Pixel (inert until META_PIXEL_ID is set).
// Attribution model follows MortgageSmoke assets/app/ad-tracking.js: the ad tag and utm_* values
// from the landing URL are saved in this browser (sessionStorage plus localStorage) so they survive
// the move to /thank-you/, /checkout/ and /upsell/. A visit is logged through track-visit only when
// the visitor carries an ad tag. Nothing here changes page behavior if storage or the network fails.
(function () {
  "use strict";
  var cfg = window.MFM_CONFIG || {};
  var SUPA = cfg.SUPABASE_URL || "https://myanlehtftniumeemlhr.supabase.co";
  var ANON = cfg.SUPABASE_ANON_KEY || "";
  var KEY = "mfm_attr";
  var VID_KEY = "mfm_visitor";
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

  function tag(v) {
    return String(v || "").trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 80);
  }
  function ssGet(k) { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function visitorId() {
    var v = lsGet(VID_KEY) || ssGet(VID_KEY);
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(v)) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }
    lsSet(VID_KEY, v);
    ssSet(VID_KEY, v);
    return v;
  }

  function readSaved() {
    var raw = ssGet(KEY) || lsGet(KEY);
    if (!raw) return null;
    try { var o = JSON.parse(raw); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
  }
  function save(o) {
    var raw = JSON.stringify(o);
    ssSet(KEY, raw);
    lsSet(KEY, raw);
  }

  // Read ad and utm_* from the current URL. A new ad or utm_source in the URL replaces the saved one.
  function fromUrl() {
    var p;
    try { p = new URLSearchParams(location.search); } catch (e) { return null; }
    var ad = tag(p.get("ad"));
    var utm = {};
    var any = false;
    UTM_KEYS.forEach(function (k) {
      var v = tag(p.get(k));
      if (v) { utm[k] = v; any = true; }
    });
    if (!ad && !any) return null;
    if (!ad && utm.utm_content && /^meta-/.test(utm.utm_content)) ad = utm.utm_content;
    return { ad: ad, utm: utm, ts: Date.now(), landed: true };
  }

  var landed = fromUrl();
  var saved = readSaved();
  var current;
  if (landed) {
    // Keep earlier values that the new URL does not override.
    if (saved) {
      if (!landed.ad && saved.ad) landed.ad = saved.ad;
      var merged = {};
      UTM_KEYS.forEach(function (k) { merged[k] = landed.utm[k] || (saved.utm && saved.utm[k]) || ""; if (!merged[k]) delete merged[k]; });
      landed.utm = merged;
    }
    save(landed);
    current = landed;
  } else {
    current = saved;
  }
  var vid = visitorId();

  window.mfmGetAttribution = function () {
    var o = current || {};
    var utm = {};
    UTM_KEYS.forEach(function (k) { if (o.utm && o.utm[k]) utm[k] = o.utm[k]; });
    return { ad: o.ad || "", utm: utm, visitor_id: vid };
  };

  function isAutomated() {
    if (navigator.webdriver) return true;
    return /bot|crawl|spider|slurp|preview|facebookexternalhit|headless/i.test(navigator.userAgent || "");
  }

  function send(extra) {
    if (!current || !current.ad) return;
    var payload = JSON.stringify({
      ad: current.ad,
      utm_source: (current.utm && current.utm.utm_source) || "",
      utm_campaign: (current.utm && current.utm.utm_campaign) || "",
      path: ("mortgagefreemovement.com" + location.pathname + location.search + (extra || "")).slice(0, 300),
      referrer: (document.referrer || "").slice(0, 300),
      visitor_id: vid
    });
    try {
      var headers = { "Content-Type": "application/json" };
      if (ANON) { headers.apikey = ANON; headers.Authorization = "Bearer " + ANON; }
      fetch(SUPA + "/functions/v1/track-visit", { method: "POST", keepalive: true, headers: headers, body: payload }).catch(function () {});
    } catch (e) {}
  }

  if (current && current.ad && !isAutomated()) {
    send("");
    var clicked = {};
    document.addEventListener("click", function (ev) {
      try {
        var t = ev.target;
        var el = t && t.closest ? t.closest("a, button, input[type=submit], [role=button]") : null;
        if (!el) return;
        var label = el.getAttribute("data-track") || el.id || (el.textContent || el.value || "").trim() || "button";
        label = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "button";
        if (clicked[label]) return;
        clicked[label] = true;
        send("#click=" + label);
      } catch (e) {}
    }, true);
  }

  // Meta Pixel. Loads only when window.MFM_CONFIG.META_PIXEL_ID holds a pixel ID.
  var PIXEL = String(cfg.META_PIXEL_ID || "").trim();
  var pixelReady = /^[0-9]{5,20}$/.test(PIXEL);
  if (pixelReady) {
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq("init", PIXEL);
    window.fbq("track", "PageView");
  }

  function once(key) {
    var k = "mfm_px_" + key;
    if (ssGet(k)) return false;
    ssSet(k, "1");
    return true;
  }

  window.mfmPixelTrack = function (event, data, eventId) {
    if (!pixelReady || typeof window.fbq !== "function") return;
    try {
      if (eventId) window.fbq("track", event, data || {}, { eventID: eventId });
      else window.fbq("track", event, data || {});
    } catch (e) {}
  };

  var path = location.pathname.replace(/index\.html$/, "");
  var sid = "";
  try { sid = (new URLSearchParams(location.search).get("session_id") || "").trim(); } catch (e) {}

  if (pixelReady && /^\/thank-you\/?$/.test(path) && once("lead")) {
    window.mfmPixelTrack("Lead", { content_name: "1-Page Mortgage Freedom Cheat Sheet" });
  }
  if (pixelReady && /^\/checkout\/?$/.test(path) && once("ic")) {
    window.mfmPixelTrack("InitiateCheckout", { content_name: "The FLIP Method eBook", currency: "USD" });
  }

  // Purchase with the exact amount paid, on the pages Stripe returns buyers to.
  function purchase(sessionId) {
    if (!pixelReady || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) return;
    if (!once("buy_" + sessionId)) return;
    var tries = 0;
    function look() {
      tries++;
      var headers = {};
      if (ANON) { headers.apikey = ANON; headers.Authorization = "Bearer " + ANON; }
      fetch(SUPA + "/functions/v1/access?session_id=" + encodeURIComponent(sessionId), { headers: headers })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (d) {
          if (d && typeof d.amount_cents === "number" && d.amount_cents > 0) {
            window.mfmPixelTrack("Purchase", { value: d.amount_cents / 100, currency: "USD", content_name: (d.items || []).join(", ") }, sessionId);
          } else if (tries < 10) {
            setTimeout(look, 3000);
          }
        })
        .catch(function () { if (tries < 10) setTimeout(look, 3000); });
    }
    look();
  }
  if (pixelReady && sid && (/^\/upsell\/?$/.test(path) || /^\/order-thank-you\/?$/.test(path))) purchase(sid);
})();
