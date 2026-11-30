/* Villa Bond — interactions & analytics events */
(function () {
  "use strict";
  window.VB_READY = true;   // сигнал для страховки в <head>: скрипт загрузился

  /* ---------- Analytics helper (Meta Pixel + GA4 + Яндекс.Метрика, no-op если не подключены) ---------- */
  function track(name, params) {
    try {
      if (typeof fbq === "function") fbq("trackCustom", name, params || {});
      if (typeof gtag === "function") gtag("event", name, params || {});
      if (typeof ym === "function" && window.VB_YM_ID) ym(window.VB_YM_ID, "reachGoal", name, params || {});
    } catch (e) { /* noop */ }
  }
  window.vbTrack = track;
  function fbStd(name) {
    try { if (typeof fbq === "function") fbq("track", name); } catch (e) {}
  }

  var WA_NUMBER = "6282147551770";
  var FORM_ENDPOINT = "https://villa-bond-leads.sergey-hat-banya.workers.dev/"; /* заявка -> Telegram + почта */
  var FORM_ENDPOINT_BACKUP = "https://formsubmit.co/ajax/02e9a85a1f893f216bf2fc1fc7c74fa6"; /* запасной путь, если Worker недоступен */
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Рекламные метки: запоминаем источник на сессию ----------
     При заходе сохраняем utm_* и click-id (fbclid / gclid / yclid) в sessionStorage,
     дописываем короткую метку в конец WhatsApp-сообщений («[src: fb/ru-test/video1]» =
     источник / кампания / объявление) и кладём те же значения скрытыми полями в заявку на звонок. */
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "yclid"];
  function readUtm() {
    var data = {};
    try { data = JSON.parse(sessionStorage.getItem("vb_utm") || "{}") || {}; } catch (e) { data = {}; }
    var fresh = {}, found = false;
    try {
      var qs = new URLSearchParams(location.search);
      UTM_KEYS.forEach(function (k) {
        var v = qs.get(k);
        if (v) { fresh[k] = v.slice(0, 200); found = true; }
      });
    } catch (e) {}
    if (found) {
      data = fresh;   // новый рекламный заход перезаписывает старые метки целиком
      try { sessionStorage.setItem("vb_utm", JSON.stringify(data)); } catch (e) {}
    }
    return data;
  }
  var utm = readUtm();
  function utmPart(v) {
    return String(v || "").toLowerCase().replace(/[^a-z0-9_.\-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  }
  function utmLabel() {
    var src = utmPart(utm.utm_source) ||
      (utm.fbclid ? "fb" : utm.gclid ? "google" : utm.yclid ? "yandex" : "");
    var parts = [src, utmPart(utm.utm_campaign), utmPart(utm.utm_content)].filter(Boolean);
    return parts.length ? "[src: " + parts.join("/") + "]" : "";
  }
  window.vbUtmLabel = utmLabel;
  function waUrl(text) {
    var label = utmLabel();
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text + (label ? " " + label : ""));
  }
  /* дописываем метку в уже размеченные ссылки wa.me и t.me (prefill задан в HTML) */
  (function tagWaLinks() {
    var label = utmLabel();
    if (!label) return;
    document.querySelectorAll('a[href*="wa.me/"], a[href*="t.me/"]').forEach(function (a) {
      var href = a.getAttribute("href");
      if (!/[?&]text=/.test(href)) return;
      a.setAttribute("href", href.replace(/([?&]text=)([^&#]*)/, function (m, k, v) {
        return k + v + encodeURIComponent(" " + label);
      }));
    });
  })();

  /* ---------- Клики в WhatsApp / Telegram ----------
     Contact (стандартное событие Meta) — не чаще одного раза за сессию на канал;
     wa_click / tg_click с местом клика — на каждый клик. */
  function contactOnce(channel) {
    var key = "vb_contact_" + channel, seen = false;
    try { seen = sessionStorage.getItem(key) === "1"; } catch (e) {}
    if (seen) return;
    try { sessionStorage.setItem(key, "1"); } catch (e) {}
    fbStd("Contact");
  }
  document.querySelectorAll("[data-wa]").forEach(function (el) {
    el.addEventListener("click", function () {
      contactOnce("whatsapp");
      track("wa_click", { placement: el.getAttribute("data-wa") });
    });
  });
  document.querySelectorAll("[data-tg]").forEach(function (el) {
    el.addEventListener("click", function () {
      contactOnce("telegram");
      track("tg_click", { placement: el.getAttribute("data-tg") });
    });
  });

  /* ---------- Страница «Спасибо»: Lead ровно один раз и только после успешной заявки ----------
     Флаг vb_lead_pending ставит квиз перед переходом сюда. Прямой заход / обновление страницы — без Lead. */
  if (document.body && document.body.hasAttribute("data-thanks")) {
    var pending = null;
    try { pending = sessionStorage.getItem("vb_lead_pending"); sessionStorage.removeItem("vb_lead_pending"); } catch (e) {}
    if (pending) {
      fbStd("Lead");
      track("form_submit", { via: pending });
    }
  }

  /* ---------- Header on scroll + progress bar + плавающая кнопка WhatsApp ----------
     Плавающую кнопку показываем после hero и прячем, когда на экране уже есть
     CTA-кнопка секции, квиз или футер — чтобы не было двух кнопок сразу. */
  var header = document.querySelector(".header");
  var stickyWa = document.querySelector(".sticky-wa");
  var hero = document.querySelector(".hero");
  var progress = document.querySelector(".scroll-progress");
  var ctaOnScreen = 0;
  function onScroll() {
    var y = window.scrollY;
    if (header) header.classList.toggle("scrolled", y > 40);
    var past = hero ? y > hero.offsetHeight * 0.7 : y > 600;
    if (stickyWa) stickyWa.classList.toggle("visible", past && ctaOnScreen === 0);
    if (progress) {
      var docH = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = "scaleX(" + (docH > 0 ? Math.min(y / docH, 1) : 0) + ")";
    }
  }
  if (stickyWa && "IntersectionObserver" in window) {
    var ctaSeen = [];
    var ctaObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var i = ctaSeen.indexOf(en.target);
        if (en.isIntersecting && i < 0) ctaSeen.push(en.target);
        if (!en.isIntersecting && i >= 0) ctaSeen.splice(i, 1);
      });
      ctaOnScreen = ctaSeen.length;
      onScroll();
    }, { rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll("section .btn[data-wa], section .btn[data-tg], [data-quiz], .footer").forEach(function (el) {
      if (!el.closest(".hero")) ctaObserver.observe(el);
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  var navToggle = document.querySelector(".nav-toggle");
  var mobileMenu = document.querySelector(".mobile-menu");
  if (navToggle && mobileMenu) {
    var menuIsEn = (document.documentElement.lang || "ru").slice(0, 2) === "en";
    var lblOpen = menuIsEn ? "Close menu" : "Закрыть меню";
    var lblClosed = menuIsEn ? "Menu" : "Меню";
    function closeMenu(returnFocus) {
      document.body.classList.remove("menu-open");
      navToggle.setAttribute("aria-expanded", "false");
      navToggle.setAttribute("aria-label", lblClosed);
      if (returnFocus) navToggle.focus();
    }
    navToggle.addEventListener("click", function () {
      var open = document.body.classList.toggle("menu-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? lblOpen : lblClosed);
      if (open) { var first = mobileMenu.querySelector("a"); if (first) first.focus(); }
    });
    mobileMenu.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { closeMenu(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("menu-open")) closeMenu(true);
    });
  }

  /* ---------- Active section in nav ---------- */
  var navLinkEls = Array.prototype.slice.call(document.querySelectorAll(".nav-links a[href^='#']"));
  if (navLinkEls.length) {
    var navMap = {};
    navLinkEls.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      if (id) navMap[id] = a;
    });
    var secObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          navLinkEls.forEach(function (a) { a.classList.remove("active"); });
          var link = navMap[en.target.id];
          if (link) link.classList.add("active");
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Object.keys(navMap).forEach(function (id) {
      var sec = document.getElementById(id);
      if (sec) secObserver.observe(sec);
    });
  }

  /* ---------- Count-up numbers (facts grid) ---------- */
  var isEnPage = (document.documentElement.lang || "ru").slice(0, 2) === "en";
  function fmtNum(n, dec) {
    var s = n.toFixed(dec);
    return isEnPage ? s : s.replace(".", ",");
  }
  var countEls = Array.prototype.slice.call(document.querySelectorAll(".cv[data-count]"));
  if (countEls.length) {
    if (reducedMotion) {
      countEls.forEach(function (el) { el.textContent = fmtNum(parseFloat(el.getAttribute("data-count")), +(el.getAttribute("data-dec") || 0)); });
    } else {
      var cObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var el = en.target;
          cObserver.unobserve(el);
          var target = parseFloat(el.getAttribute("data-count"));
          var dec = +(el.getAttribute("data-dec") || 0);
          var dur = 1100, t0 = null;
          function step(ts) {
            if (t0 === null) t0 = ts;
            var p = Math.min((ts - t0) / dur, 1);
            var eased = 1 - Math.pow(1 - p, 3);
            el.textContent = fmtNum(target * eased, dec);
            if (p < 1) requestAnimationFrame(step);
            else el.textContent = fmtNum(target, dec);
          }
          requestAnimationFrame(step);
        });
      }, { threshold: 0.5 });
      countEls.forEach(function (el) { cObserver.observe(el); });
    }
  }

  /* ---------- Hero video ----------
     v18: фон hero — фото (LCP). Видео с data-src подгружаем только на экранах шире 768px
     и не на медленном соединении; на мобильном тег video удаляем — файл не скачивается.
     Старая разметка (video с <source> и autoplay) работает как раньше. */
  var heroVideo = document.querySelector(".hero-media video");
  if (heroVideo) {
    var conn = navigator.connection || {};
    var slow = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "");
    var lazySrc = heroVideo.getAttribute("data-src");
    var smallScreen = window.matchMedia("(max-width: 768px)").matches;
    var tryPlay = function () {
      if (!heroVideo.paused) return;
      var p = heroVideo.play();
      if (p && p.catch) p.catch(function () {});
    };
    if (lazySrc && (slow || reducedMotion)) {
      heroVideo.parentNode.removeChild(heroVideo);
    } else if (!slow) {
      if (lazySrc) {
        heroVideo.addEventListener("playing", function () { heroVideo.classList.add("is-playing"); });
        heroVideo.src = lazySrc;
        heroVideo.load();
      }
      tryPlay();                                          // сразу при загрузке
      ["loadeddata", "canplay", "canplaythrough"].forEach(function (ev) {
        heroVideo.addEventListener(ev, tryPlay);          // повтор, как только данные видео готовы
      });
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") tryPlay();
      });
      // Тихий фолбэк: старт при первом жесте (iOS Low Power Mode запрещает автозапуск)
      var kick = function () { tryPlay(); };
      var kickEvents = ["touchend", "click", "pointerup", "keydown"];
      kickEvents.forEach(function (ev) { window.addEventListener(ev, kick, { passive: true }); });
      heroVideo.addEventListener("playing", function () {
        kickEvents.forEach(function (ev) { window.removeEventListener(ev, kick); });
      });
    }
  }

  /* ---------- v23: премиальная анимация (только при html.js и без reduced-motion) ----------
     Всё ниже лишь добавляет классы/обёртки; тексты не меняются. Без JS скрывающие
     стили не применяются (они завязаны на html.js и на классы, которые ставит этот код). */
  var motionOK = !reducedMotion && document.documentElement.classList.contains("js");
  var hasRevealAncestor = function (el) { return !!(el.closest && el.closest(".reveal")); };
  if (motionOK) {
    /* H1 первого экрана — по словам, маска снизу вверх. Делим только по обычным пробелам:
       неразрывные пробелы (&nbsp;) остаются внутри слова, переносы не меняются. */
    var heroH1 = document.querySelector(".hero h1");
    if (heroH1 && !heroH1.children.length) {
      var words = heroH1.textContent.replace(/^\s+|\s+$/g, "").split(/[ \t\n\r]+/);
      heroH1.textContent = "";
      words.forEach(function (w, k) {
        var outer = document.createElement("span");
        outer.className = "w";
        var inner = document.createElement("span");
        inner.className = "wi";
        inner.style.setProperty("--d", k);
        inner.textContent = w;
        outer.appendChild(inner);
        heroH1.appendChild(outer);
        if (k < words.length - 1) heroH1.appendChild(document.createTextNode(" "));
      });
      heroH1.classList.add("is-split");
      /* после появления снимаем маску — тень текста больше не обрезается */
      setTimeout(function () { heroH1.classList.add("split-done"); }, 400 + words.length * 55 + 1000);
    }

    /* Каскад для карточек: контейнер получает data-stagger, дети — индекс задержки */
    var staggerSel = ".six-grid, .docs-facts, .docs-grid, .deal-steps, .buy-grid, .faq-list, .review-grid, .beach-grid, .invest-stats, .gallery-grid, .own-grid";
    document.querySelectorAll(staggerSel).forEach(function (box) {
      box.setAttribute("data-stagger", "");
      var k = 0;
      Array.prototype.forEach.call(box.children, function (ch) {
        if (ch.classList.contains("g-more")) return;
        ch.style.setProperty("--i", Math.min(k++, 7));
      });
      if (!hasRevealAncestor(box)) box.classList.add("reveal");
    });

    /* «Шторка» для крупных фото */
    document.querySelectorAll(".photo-band, .tour-frame, .story-slider").forEach(function (el) {
      el.classList.add("curtain");
      if (!hasRevealAncestor(el)) el.classList.add("reveal");
    });

    /* Цена — проявление цифр из-под маски (формат «17 000 000 ฿» не трогаем) */
    document.querySelectorAll(".price-big").forEach(function (el) {
      var inner = document.createElement("span");
      inner.className = "num-in";
      while (el.firstChild) inner.appendChild(el.firstChild);
      el.appendChild(inner);
      el.classList.add("num-mask");
    });
  }

  /* ---------- Reveal on scroll ----------
     Элементы, уже видимые при загрузке (в т.ч. переход по якорю),
     показываем сразу без анимации; остальные — по мере скролла. */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  var shownNow = [];
  document.querySelectorAll(".reveal").forEach(function (el) {
    var r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) {
      el.classList.add("no-anim", "in");
      shownNow.push(el);
    } else {
      io.observe(el);
    }
  });
  if (shownNow.length) {
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      shownNow.forEach(function (el) { el.classList.remove("no-anim"); });
    }); });
  }
  /* печать / сохранение в PDF — показываем всё */
  window.addEventListener("beforeprint", function () {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("no-anim", "in"); });
  });

  /* ---------- Scroll depth 75% ---------- */
  var depth75 = false;
  window.addEventListener("scroll", function () {
    if (depth75) return;
    var h = document.documentElement;
    if ((window.scrollY + window.innerHeight) / h.scrollHeight > 0.75) {
      depth75 = true;
      track("scroll_75");
    }
  }, { passive: true });

  /* ---------- Video tour: click-to-play (+ клавиатура) ---------- */
  var tour = document.querySelector(".tour-frame");
  if (tour) {
    tour.addEventListener("click", function () {
      if (tour.dataset.playing) return;
      tour.dataset.playing = "1";
      var yt = tour.getAttribute("data-yt");
      var media;
      if (yt) {
        media = document.createElement("iframe");
        media.src = "https://www.youtube-nocookie.com/embed/" + yt +
          "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
        media.title = isEnPage ? "Villa Bond — video tour" : "Villa Bond — видео-тур";
        media.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        media.setAttribute("allowfullscreen", "");
        media.style.border = "0";
      } else {
        media = document.createElement("video");
        media.src = tour.getAttribute("data-src");
        media.controls = true;
        media.autoplay = true;
        media.playsInline = true;
      }
      var vertical = !yt && tour.getAttribute("data-vertical");
      media.style.display = "block";
      if (vertical) {
        tour.classList.add("is-vertical");
      } else {
        media.style.width = "100%";
        media.style.aspectRatio = "16 / 9";
      }
      tour.innerHTML = "";
      tour.appendChild(media);
      if (vertical && tour.scrollIntoView) {
        try { tour.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
      }
      tour.style.cursor = "default";
      tour.removeAttribute("role");
      tour.removeAttribute("tabindex");
      track("video_play", { video: "tour" });
    });
    tour.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tour.click(); }
    });
  }

  /* ---------- Калькулятор аренды ----------
     Формула (показана пользователю под калькулятором):
     ставка за ночь × 365 × загрузка × 54% = доход в год после расходов;
     доходность = этот доход ÷ цена. Значения по умолчанию задаются в HTML (value у ползунков). */
  var calc = document.querySelector(".calc");
  if (calc) {
    var PRICE = parseFloat(calc.getAttribute("data-price")) || 17000000; // THB
    var NET_RATIO = 0.54;
    var isEN = (document.documentElement.lang || "ru").slice(0, 2) === "en";

    var rRate = document.getElementById("calc-rate");
    var rOcc = document.getElementById("calc-occ");
    var outRate = document.getElementById("calc-rate-val");
    var outOcc = document.getElementById("calc-occ-val");
    var outGross = document.getElementById("calc-gross");
    var outNet = document.getElementById("calc-net");
    var outYield = document.getElementById("calc-yield");

    var grp = function (n) {
      return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, isEN ? "," : " ");
    };
    var thb = function (n) { return isEN ? "฿" + grp(n) : grp(n) + " ฿"; };
    var render = function () {
      var rate = +rRate.value;          // THB / ночь
      var occ = +rOcc.value;            // %
      var gross = rate * 365 * (occ / 100);
      var net = gross * NET_RATIO;
      var yld = (net / PRICE) * 100;

      outRate.textContent = thb(rate);
      outOcc.textContent = occ + "%";
      rRate.setAttribute("aria-valuetext", outRate.textContent);
      rOcc.setAttribute("aria-valuetext", outOcc.textContent);
      outGross.textContent = thb(gross);
      outNet.textContent = thb(net);
      outYield.innerHTML = yld.toFixed(1).replace(".", isEN ? "." : ",") + '<span class="u">%</span>';
    };
    rRate.addEventListener("input", render);
    rOcc.addEventListener("input", render);
    var calcTracked = false;
    var trackCalcOnce = function () { if (!calcTracked) { calcTracked = true; track("calc_used"); } };
    rRate.addEventListener("change", trackCalcOnce);
    rOcc.addEventListener("change", trackCalcOnce);
    render();
  }

  /* ---------- Story photo slider ---------- */
  document.querySelectorAll(".story-slider").forEach(function (sl) {
    var track = sl.querySelector(".slides");
    var imgs = sl.querySelectorAll(".slides img");
    var dots = sl.querySelectorAll(".s-dot");
    var prev = sl.querySelector(".s-arrow.prev");
    var next = sl.querySelector(".s-arrow.next");
    if (!track || imgs.length < 2) return;
    var i = 0;
    function go(n) {
      i = (n + imgs.length) % imgs.length;
      track.style.transform = "translateX(-" + i * 100 + "%)";
      dots.forEach(function (d, k) { d.classList.toggle("active", k === i); d.setAttribute("aria-current", k === i ? "true" : "false"); });
    }
    if (prev) prev.addEventListener("click", function () { go(i - 1); });
    if (next) next.addEventListener("click", function () { go(i + 1); });
    dots.forEach(function (d, k) { d.addEventListener("click", function () { go(k); }); });
    var tx = null;
    sl.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
    sl.addEventListener("touchend", function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 44) go(i + (dx < 0 ? 1 : -1));
      tx = null;
    }, { passive: true });
    go(0);
  });

  /* ---------- Gallery lightbox ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll(".gallery-grid a"));
  var lb = document.querySelector(".lightbox");
  if (lb && links.length) {
    var lbImg = lb.querySelector("img");
    var lbCount = lb.querySelector(".lb-count");
    var idx = 0;
    var opened = false;

    var lastFocus = null;
    var lbHistory = false;   // открыли лайтбокс → добавили запись в историю, «Назад» на телефоне закрывает его
    lbImg.addEventListener("load", function () { lbImg.classList.remove("is-loading"); });
    lbImg.addEventListener("error", function () { lbImg.classList.remove("is-loading"); });

    function show(i) {
      idx = (i + links.length) % links.length;
      var src = links[idx].getAttribute("href");
      if (lbImg.getAttribute("src") !== src) {
        lbImg.classList.add("is-loading");
        lbImg.src = src;
      }
      lbImg.alt = links[idx].querySelector("img").alt;
      lbCount.textContent = (idx + 1) + " / " + links.length;
      /* предзагрузка соседних кадров — листание без пауз */
      [idx + 1, idx - 1].forEach(function (j) {
        var n = (j + links.length) % links.length;
        var im = new Image(); im.src = links[n].getAttribute("href");
      });
    }
    function open(i) {
      lastFocus = document.activeElement;
      show(i);
      lb.classList.add("open");
      document.body.style.overflow = "hidden";
      try { history.pushState({ vbLightbox: 1 }, ""); lbHistory = true; } catch (e) { lbHistory = false; }
      var cl = lb.querySelector(".lb-close");
      if (cl) cl.focus();
      if (!opened) { opened = true; track("gallery_open"); }
    }
    function hide() {
      lb.classList.remove("open");
      document.body.style.overflow = "";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function close() {
      if (!lb.classList.contains("open")) return;
      hide();
      if (lbHistory) { lbHistory = false; history.back(); }
    }
    window.addEventListener("popstate", function () {
      if (lb.classList.contains("open")) { lbHistory = false; hide(); }
    });

    links.forEach(function (a, i) {
      a.addEventListener("click", function (e) { e.preventDefault(); open(i); });
    });
    /* «Смотреть все фото» — открывает лайтбокс с первого кадра, не уводя с сайта */
    Array.prototype.forEach.call(document.querySelectorAll("[data-open-gallery]"), function (btn) {
      btn.addEventListener("click", function (e) { e.preventDefault(); open(0); });
    });
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { show(idx - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { show(idx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") show(idx - 1);
      if (e.key === "ArrowRight") show(idx + 1);
    });

    /* swipe на мобиле */
    var tx = null;
    lb.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx;
      if (Math.abs(dx) > 48) show(idx + (dx < 0 ? 1 : -1));
      tx = null;
    }, { passive: true });
  }

  /* ---------- «Покупка в Таиланде»: на десктопе все пункты раскрыты, на мобиле — аккордеон ---------- */
  var buyItems = document.querySelectorAll(".buy-item");
  if (buyItems.length) {
    var buyMq = window.matchMedia("(min-width: 901px)");
    var syncBuy = function () {
      buyItems.forEach(function (d) { if (buyMq.matches) d.setAttribute("open", ""); else d.removeAttribute("open"); });
    };
    syncBuy();
    if (buyMq.addEventListener) buyMq.addEventListener("change", syncBuy);
  }

  /* ---------- Квиз: 2 вопроса → WhatsApp с ответами или заявка на звонок ----------
     На странице может быть несколько квизов ([data-quiz]) — каждый работает независимо.
     Заявка на звонок: ждём ответ FormSubmit не дольше 10 с.
     Успех → переход на thanks-ru.html / thanks.html (там PageView и Lead — один раз).
     Ошибка/таймаут → НЕ показываем «Отправлено», предлагаем WhatsApp с теми же ответами. */
  var FORM_TIMEOUT = 10000;

  document.querySelectorAll("[data-quiz]").forEach(function (quiz, qIndex) {
    var ru = quiz.getAttribute("data-lang") === "ru";
    var place = quiz.getAttribute("data-place") || "main";
    var qa = {};
    var T = ru ? {
      wa: function () { return "Здравствуйте! Интересует Villa Bond. Планирую: " + (qa.goal || "-") + ". Срок покупки: " + (qa.when || "-") + ". Хочу договориться о показе."; },
      sending: "Отправляем…", call: "Свяжитесь со мной", back: "Назад",
      subject: "Запрос звонка — Villa Bond (квиз)", name: "Запрос звонка (квиз)",
      phoneEmpty: "Введите номер телефона — по нему мы свяжемся с вами в WhatsApp.",
      phoneShort: "Номер слишком короткий. Укажите его полностью, с кодом страны, например +7\u00a0900\u00a0123-45-67.",
      phoneLong: "Слишком много цифр. Проверьте номер: код страны и сам номер, например +7\u00a0900\u00a0123-45-67.",
      thanks: "thanks-ru.html",
      msg: function () { return "Цель: " + (qa.goal || "-") + "; срок: " + (qa.when || "-"); }
    } : {
      wa: function () {
        var bits = [];
        if (qa.goal) bits.push("I'm looking for " + qa.goal);
        if (qa.when) bits.push((qa.goal ? "" : "I ") + "plan to buy " + qa.when);
        return "Hello, I'm interested in Villa Bond." + (bits.length ? " " + bits.join(" and ") + "." : "") + " I'd like to arrange a viewing.";
      },
      sending: "Sending…", call: "Contact me", back: "Back",
      subject: "Call request — Villa Bond (quiz)", name: "Call request (quiz)",
      phoneEmpty: "Please enter your phone number — we'll contact you on WhatsApp.",
      phoneShort: "That number looks too short. Please enter it in full, with the country code, e.g. +44\u00a07700\u00a0900123.",
      phoneLong: "That's too many digits. Please check the number: country code plus number, e.g. +44\u00a07700\u00a0900123.",
      thanks: "thanks.html",
      msg: function () { return "Purpose: " + (qa.goal || "-") + "; timeline: " + (qa.when || "-"); }
    };
    var waBtn = quiz.querySelector(".q-wa");
    var callBtn = quiz.querySelector(".q-call-btn, #q-call-btn");
    var phone = quiz.querySelector(".q-phone, #q-phone");
    var callBox = quiz.querySelector(".q-call");
    var errMsg = quiz.querySelector(".form-err");
    var errWa = quiz.querySelector(".q-err-wa");
    if (callBtn && callBtn.textContent) T.call = callBtn.textContent;

    /* «Назад» на шагах 2 и 3 */
    quiz.querySelectorAll(".q-step").forEach(function (st) {
      var n = +st.getAttribute("data-step");
      if (n < 2 || st.querySelector(".q-back")) return;
      var back = document.createElement("button");
      back.type = "button";
      back.className = "q-back";
      back.innerHTML = '<span aria-hidden="true">←</span> ' + T.back;
      back.addEventListener("click", function () { qShow(n - 1, true); });
      st.insertBefore(back, st.firstChild);
    });

    /* Подсказка под полем телефона + скрытые поля с рекламными метками */
    var phoneErr = null;
    if (phone && callBox) {
      phoneErr = document.createElement("p");
      phoneErr.className = "q-phone-err";
      phoneErr.id = "q-phone-err-" + qIndex;
      phoneErr.setAttribute("role", "alert");
      phoneErr.hidden = true;
      callBox.parentNode.insertBefore(phoneErr, callBox.nextSibling);
      phone.setAttribute("aria-describedby", phoneErr.id);
      phone.addEventListener("input", function () { setPhoneErr(""); });
      phone.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (callBtn) callBtn.click(); } });
      UTM_KEYS.forEach(function (k) {
        var h = document.createElement("input");
        h.type = "hidden"; h.name = k; h.className = "q-utm"; h.value = utm[k] || "";
        callBox.appendChild(h);
      });
    }
    function setPhoneErr(text) {
      if (!phoneErr) return;
      phoneErr.textContent = text;
      phoneErr.hidden = !text;
      if (text) phone.setAttribute("aria-invalid", "true"); else phone.removeAttribute("aria-invalid");
    }

    function qShow(n, isBack) {
      quiz.querySelectorAll(".q-step").forEach(function (st) {
        st.hidden = st.getAttribute("data-step") !== String(n);
      });
      if (n === 3 && waBtn) waBtn.href = waUrl(T.wa());
      if (!isBack) track("quiz_step", { step: n, place: place });
      var cur = quiz.querySelector('.q-step[data-step="' + n + '"]');
      var focusEl = cur && cur.querySelector(".q-opt, .q-wa");
      if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) {} }
    }
    quiz.querySelectorAll(".q-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        qa[b.getAttribute("data-q")] = b.getAttribute("data-v");
        qShow(b.closest(".q-step").getAttribute("data-step") === "1" ? 2 : 3, false);
      });
    });
    /* клик «в WhatsApp» из квиза = Contact (вешается выше по data-wa) + цель quiz_wa; Lead здесь не шлём */
    if (waBtn) waBtn.addEventListener("click", function () { track("quiz_wa", { place: place }); });

    if (!callBtn) return;
    var busy = false;
    callBtn.addEventListener("click", function () {
      if (busy) return;
      var val = phone && phone.value ? phone.value.trim() : "";
      var digits = val.replace(/\D/g, "").length;
      if (!digits) { setPhoneErr(T.phoneEmpty); if (phone) phone.focus(); return; }
      if (digits < 7) { setPhoneErr(T.phoneShort); if (phone) phone.focus(); return; }
      if (digits > 15) { setPhoneErr(T.phoneLong); if (phone) phone.focus(); return; }
      setPhoneErr("");
      if (errMsg) errMsg.classList.remove("show");
      busy = true;
      callBtn.disabled = true;
      callBtn.textContent = T.sending;

      var done = false;
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); fail("timeout"); }, FORM_TIMEOUT);
      function ok() {
        if (done) return; done = true; clearTimeout(timer);
        try { sessionStorage.setItem("vb_lead_pending", "quiz_call"); } catch (e) {}
        window.location.href = T.thanks;
      }
      function fail(reason) {
        if (done) return; done = true; clearTimeout(timer);
        busy = false;
        callBtn.disabled = false;
        callBtn.textContent = T.call;
        var url = waUrl(T.wa());
        if (waBtn) waBtn.href = url;
        if (errWa) errWa.href = url;
        if (errMsg) errMsg.classList.add("show");
        track("quiz_call_failed", { place: place, reason: reason || "error" });
      }

      var payload = {
        name: T.name, phone: val, message: T.msg(),
        _subject: T.subject, _template: "table", _honey: "",
        page: location.pathname, quiz_place: place
      };
      quiz.querySelectorAll("input.q-utm").forEach(function (h) { if (h.value) payload[h.name] = h.value; });

      try {
        var send = function (url) {
          return fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(payload),
            signal: ctrl ? ctrl.signal : undefined
          })
            .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
            .then(function (j) {
              if (j && (j.success === "true" || j.success === true)) return true;
              return Promise.reject("rejected");
            });
        };
        send(FORM_ENDPOINT)
          .catch(function () { return send(FORM_ENDPOINT_BACKUP); })
          .then(function () { ok(); })
          .catch(function () { fail("error"); });
      } catch (e) { fail("error"); }
    });
  });

})();
