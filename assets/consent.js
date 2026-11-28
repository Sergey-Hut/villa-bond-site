/* Villa Bond — cookie consent (English pages only).
   Nothing below loads Google Analytics, Meta Pixel or Yandex Metrica until the visitor
   presses "Accept". "Decline" (or no answer) = no trackers at all.
   The choice is kept in localStorage ("vb_consent" = "granted" | "denied"). */
(function (w, d) {
  "use strict";
  var KEY = "vb_consent";
  var YM_ID = 110533890, GA_ID = "G-WYLB90MZLW", FB_ID = "2826206017574710";
  var loaded = false;

  function getChoice() {
    try { return w.localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function saveChoice(v) {
    try { w.localStorage.setItem(KEY, v); } catch (e) { /* private mode: ask again next visit */ }
    try { d.dispatchEvent(new Event("vb-consent")); } catch (e) {}
  }

  function loadTrackers() {
    if (loaded) return;
    loaded = true;
    try {
      /* Meta Pixel */
      !function (f, b, e, v, n, t, s) {
        if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
        t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
      }(w, d, "script", "https://connect.facebook.net/en_US/fbevents.js");
      w.fbq("init", FB_ID); w.fbq("track", "PageView");

      /* Google Analytics 4 */
      var g = d.createElement("script"); g.async = true;
      g.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
      d.head.appendChild(g);
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () { w.dataLayer.push(arguments); };
      w.gtag("js", new Date()); w.gtag("config", GA_ID);

      /* Yandex Metrica (with Webvisor) */
      (function (m, e, t, r, i, k, a) {
        m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
        m[i].l = 1 * new Date();
        k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
      })(w, d, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
      w.ym(YM_ID, "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
      w.VB_YM_ID = YM_ID;
    } catch (e) { /* noop */ }
  }

  var CSS =
    ".cc{position:fixed;left:0;right:0;bottom:0;z-index:90;background:#211E1A;color:#FAF7F2;" +
    "font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 -6px 30px rgba(18,14,10,.25)}" +
    ".cc-in{max-width:1180px;margin:0 auto;padding:16px 20px;display:flex;align-items:center;gap:14px 24px;flex-wrap:wrap}" +
    ".cc p{margin:0;flex:1 1 320px;font-size:14px;line-height:1.5;color:rgba(250,247,242,.9);max-width:none}" +
    ".cc a{color:#FAF7F2;text-decoration:underline;text-underline-offset:3px}" +
    ".cc-btns{display:flex;gap:10px;flex:0 0 auto}" +
    ".cc button{min-height:44px;min-width:112px;padding:0 20px;font:500 15px Inter,-apple-system,sans-serif;letter-spacing:.02em;" +
    "border-radius:2px;cursor:pointer;border:1px solid rgba(250,247,242,.55);background:transparent;color:#FAF7F2}" +
    ".cc button.cc-yes{background:#FAF7F2;color:#211E1A;border-color:#FAF7F2}" +
    ".cc button:focus-visible{outline:2px solid #BC5B39;outline-offset:2px}" +
    "@media(max-width:640px){.cc{left:12px;right:12px;bottom:12px;border-radius:4px}.cc-in{padding:12px 14px;gap:10px}.cc p{flex-basis:100%;font-size:13px}.cc-btns{width:100%}.cc button{flex:1;min-width:0}}" +
    ".cc{animation:ccIn .6s cubic-bezier(.16,1,.3,1) both}@keyframes ccIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}" +
    "@media(prefers-reduced-motion:reduce){.cc{animation:none}}";

  var banner = null;
  function hideBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
    d.documentElement.classList.remove("cc-open");
  }
  function showBanner() {
    if (banner) return;
    if (!d.getElementById("cc-style")) {
      var st = d.createElement("style"); st.id = "cc-style"; st.textContent = CSS; d.head.appendChild(st);
    }
    banner = d.createElement("div");
    banner.className = "cc";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Cookie consent");
    banner.innerHTML =
      '<div class="cc-in"><p>We use analytics cookies only if you accept. <a href="privacy.html">Privacy policy</a></p>' +
      '<div class="cc-btns"><button type="button" class="cc-no">Decline</button>' +
      '<button type="button" class="cc-yes">Accept</button></div></div>';
    d.body.appendChild(banner);
    d.documentElement.classList.add("cc-open");
    banner.querySelector(".cc-yes").addEventListener("click", function () {
      saveChoice("granted"); hideBanner(); loadTrackers();
    });
    banner.querySelector(".cc-no").addEventListener("click", function () {
      var wasLoaded = loaded;
      saveChoice("denied"); hideBanner();
      /* trackers already running in this tab cannot be unloaded — reload the page without them */
      if (wasLoaded) w.location.reload();
    });
  }

  var choice = getChoice();
  if (choice === "granted") loadTrackers();

  function init() {
    if (choice !== "granted" && choice !== "denied") setTimeout(showBanner, 3000);
    var links = d.querySelectorAll("[data-cookie-settings]");
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener("click", function (e) { e.preventDefault(); showBanner(); });
    }
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init); else init();

  w.vbConsent = { get: getChoice, show: showBanner };
})(window, document);
