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
  var FORM_ENDPOINT = "https://formsubmit.co/ajax/02e9a85a1f893f216bf2fc1fc7c74fa6";
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- UTM: запоминаем источник на сессию ----------
     Сохраняем utm_source/utm_medium/utm_campaign/utm_content/fbclid при заходе,
     дописываем короткую метку в конец WhatsApp-сообщений («[src: fb/uk-video1]»)
     и отправляем скрытыми полями вместе с заявкой на звонок. */
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "fbclid"];
  function readUtm() {
    var data = {};
    try { data = JSON.parse(sessionStorage.getItem("vb_utm") || "{}") || {}; } catch (e) { data = {}; }
    var fresh = {}, found = false;
    try {
      var qs = new URLSearchParams(location.search);
      UTM_KEYS.forEach(function (k) {
        var v = qs.get(k);
        if (v) { fresh[k] = v.slice(0, 120); found = true; }
      });
    } catch (e) {}
    if (found) {
      data = fresh;
      try { sessionStorage.setItem("vb_utm", JSON.stringify(data)); } catch (e) {}
    }
    return data;
  }
  var utm = readUtm();
  function utmPart(v) {
    return String(v || "").toLowerCase().replace(/[^a-z0-9_.\-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  }
  function utmLabel() {
    var src = utmPart(utm.utm_source) || (utm.fbclid ? "fb" : "");
    var tag = utmPart(utm.utm_content) || utmPart(utm.utm_campaign);
    var parts = [src, tag].filter(Boolean);
    return parts.length ? "[src: " + parts.join("/") + "]" : "";
  }
  function waUrl(text) {
    var label = utmLabel();
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text + (label ? " " + label : ""));
  }
  /* дописываем метку в уже размеченные ссылки wa.me (prefill задан в HTML) */
  (function tagWaLinks() {
    var label = utmLabel();
    if (!label) return;
    document.querySelectorAll('a[href*="wa.me/"]').forEach(function (a) {
      var href = a.getAttribute("href");
      if (!/[?&]text=/.test(href)) return;
      a.setAttribute("href", href.replace(/([?&]text=)([^&#]*)/, function (m, k, v) {
        return k + v + encodeURIComponent(" " + label);
      }));
    });
  })();

  /* ---------- Meta: Contact — на клик в WhatsApp / Telegram (одно событие на клик) ---------- */
  document.querySelectorAll("[data-wa]").forEach(function (el) {
    el.addEventListener("click", function () {
      fbStd("Contact");
      track("wa_click", { placement: el.getAttribute("data-wa") });
    });
  });
  document.querySelectorAll("[data-tg]").forEach(function (el) {
    el.addEventListener("click", function () {
      fbStd("Contact");
      track("tg_click", { placement: el.getAttribute("data-tg") });
    });
  });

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
      media.style.width = "100%";
      media.style.aspectRatio = "16 / 9";
      media.style.display = "block";
      tour.innerHTML = "";
      tour.appendChild(media);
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

  /* ---------- Квиз (v18): 2 вопроса → WhatsApp с ответами или заявка на звонок ----------
     На странице может быть несколько квизов ([data-quiz]) — каждый работает независимо.
     Заявка на звонок: проверяем ответ FormSubmit. Успех → «Спасибо» + Lead (один раз за сессию).
     Ошибка/таймаут → НЕ показываем «Отправлено», а открываем WhatsApp с теми же ответами. */
  var leadSent = false;
  try { leadSent = sessionStorage.getItem("vb_lead") === "1"; } catch (e) {}
  function trackLeadOnce(via) {
    track("form_submit", { via: via });
    if (leadSent) return;
    leadSent = true;
    try { sessionStorage.setItem("vb_lead", "1"); } catch (e) {}
    fbStd("Lead");
  }
  function openWhatsApp(url) {
    var w = null;
    try { w = window.open(url, "_blank"); } catch (e) {}
    if (!w) window.location.href = url;   // всплывающее окно заблокировано — открываем в этой вкладке
  }

  document.querySelectorAll("[data-quiz]").forEach(function (quiz) {
    var ru = quiz.getAttribute("data-lang") === "ru";
    var place = quiz.getAttribute("data-place") || "main";
    var qa = {};
    var T = ru ? {
      wa: function () { return "Здравствуйте! Интересует Villa Bond. Планирую: " + (qa.goal || "-") + ". Срок покупки: " + (qa.when || "-") + ". Хочу договориться о показе."; },
      sending: "Отправляем…", sent: "Отправлено ✓", call: "Свяжитесь со мной",
      subject: "Запрос звонка — Villa Bond (квиз)", name: "Запрос звонка (квиз)",
      msg: function () { return "Цель: " + (qa.goal || "-") + "; срок: " + (qa.when || "-"); }
    } : {
      wa: function () {
        var bits = [];
        if (qa.goal) bits.push("I'm looking for " + qa.goal);
        if (qa.when) bits.push((qa.goal ? "" : "I ") + "plan to buy " + qa.when);
        return "Hello, I'm interested in Villa Bond." + (bits.length ? " " + bits.join(" and ") + "." : "") + " I'd like to arrange a viewing.";
      },
      sending: "Sending…", sent: "Sent ✓", call: "Contact me",
      subject: "Call request — Villa Bond (quiz)", name: "Call request (quiz)",
      msg: function () { return "Purpose: " + (qa.goal || "-") + "; timeline: " + (qa.when || "-"); }
    };
    var waBtn = quiz.querySelector(".q-wa");
    var callBtn = quiz.querySelector(".q-call-btn, #q-call-btn");
    var phone = quiz.querySelector(".q-phone, #q-phone");
    var okMsg = quiz.querySelector(".form-ok");
    var errMsg = quiz.querySelector(".form-err");
    if (callBtn && callBtn.textContent) T.call = callBtn.textContent;

    function qShow(n) {
      quiz.querySelectorAll(".q-step").forEach(function (st) {
        st.hidden = st.getAttribute("data-step") !== String(n);
      });
      if (n === 3 && waBtn) waBtn.href = waUrl(T.wa());
      track("quiz_step", { step: n, place: place });
    }
    quiz.querySelectorAll(".q-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        qa[b.getAttribute("data-q")] = b.getAttribute("data-v");
        qShow(b.closest(".q-step").getAttribute("data-step") === "1" ? 2 : 3);
      });
    });
    /* клик «в WhatsApp» из квиза = Contact (вешается выше по data-wa) + цель quiz_wa; Lead здесь не шлём */
    if (waBtn) waBtn.addEventListener("click", function () { track("quiz_wa", { place: place }); });

    if (!callBtn) return;
    callBtn.addEventListener("click", function () {
      var val = phone && phone.value ? phone.value.trim() : "";
      if (val.replace(/\D/g, "").length < 7) { if (phone) phone.focus(); return; }
      if (okMsg) okMsg.classList.remove("show");
      if (errMsg) errMsg.classList.remove("show");
      callBtn.disabled = true;
      callBtn.textContent = T.sending;

      var done = false;
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); fail(); }, 9000);
      function ok() {
        if (done) return; done = true; clearTimeout(timer);
        if (okMsg) okMsg.classList.add("show");
        callBtn.textContent = T.sent;
        trackLeadOnce("quiz_call");
      }
      function fail() {
        if (done) return; done = true; clearTimeout(timer);
        callBtn.disabled = false;
        callBtn.textContent = T.call;
        if (errMsg) errMsg.classList.add("show");
        track("quiz_call_failed", { place: place });
        var url = waUrl(T.wa());
        if (waBtn) waBtn.href = url;
        setTimeout(function () { openWhatsApp(url); }, 900);   // даём прочитать сообщение об ошибке
      }

      var payload = {
        name: T.name, phone: val, message: T.msg(),
        _subject: T.subject, _template: "table", _honey: "",
        page: location.pathname, quiz_place: place
      };
      UTM_KEYS.forEach(function (k) { if (utm[k]) payload[k] = utm[k]; });

      fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (j) {
          if (j && (j.success === "true" || j.success === true)) ok();
          else fail();
        })
        .catch(function () { fail(); });
    });
  });

})();
