/* ===== Web Tik — glass OTP verification component =====
   Self-contained. No dependencies. Exposes window.WTOtp.

   const otp = WTOtp.mount(document.body, {
     email: "amr@example.com",
     verify: async (code) => ({ ok: code === "2468" }),   // your backend call
     resend: async () => {},                              // send a new code
     onSuccess: () => {}
   });
*/
(function () {
  "use strict";

  var SVG_MAIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M3.6 7.4l8.4 5.9 8.4-5.9"/></svg>';
  var SVG_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.3 4.3L19 7.2"/></svg>';
  var SVG_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.8V12l3 1.8"/></svg>';

  function maskEmail(email) {
    if (!email || email.indexOf("@") < 0) return "إيميلك";
    var parts = email.split("@");
    var user = parts[0], domain = parts[1];
    var keep = user.length <= 2 ? 1 : 2;
    var hidden = Math.max(3, user.length - keep - 1);
    return user.slice(0, keep) + "•".repeat(hidden) + (user.length > keep ? user.slice(-1) : "") + "@" + domain;
  }

  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    return "0:" + String(sec).padStart(2, "0");
  }

  function node(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function mount(root, options) {
    var o = options || {};
    var len = o.codeLength || 4;
    var overlay = o.overlay !== false;
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var el = node(
      '<div class="wtotp' + (overlay ? "" : " wtotp-inline") + (o.theme === "light" ? " wtotp-light" : "") + '" data-state="code" role="dialog" aria-modal="' +
      (overlay ? "true" : "false") + '" aria-labelledby="wtotp-title">' +
        '<div class="wtotp-bg" aria-hidden="true"></div>' +
        '<div class="wtotp-brand" aria-hidden="true">' +
          (o.brandLogo === false ? "" : '<img src="' + (o.brandLogo || "assets/logo_light.webp") + '" alt="">') +
          (o.brandName === false ? "" : "<span>" + (o.brandName || "ويب تك") + "</span>") +
        "</div>" +
        '<div class="wtotp-card">' +
          '<div class="wtotp-badge">' + SVG_MAIL + '<i class="wtotp-dot"></i></div>' +
          '<div class="wtotp-views">' +
            '<div class="wtotp-view wtotp-view-code">' +
              '<h2 id="wtotp-title">' + (o.title || "اتأكد من إيميلك") + "</h2>" +
              '<p class="wtotp-sub">' + (o.subtitle || "بعتنالك كود " + len + " أرقام على") +
                ' <b class="wtotp-email"></b></p>' +
              '<div class="wtotp-slots">' +
                '<div class="wtotp-merge" aria-hidden="true">' + SVG_CHECK + "</div>" +
              "</div>" +
              '<button class="wtotp-btn" type="button" data-act="verify">' + (o.verifyLabel || "تأكيد الكود") + "</button>" +
              '<p class="wtotp-resend"><span>' + (o.resendPrompt || "ماجالكش كود؟") + "</span>" +
                '<button type="button" data-act="resend" disabled>' + SVG_CLOCK + '<span class="wtotp-timer"></span></button></p>' +
              (o.backLabel === false ? "" :
                '<p class="wtotp-back"><button type="button" data-act="back">' + (o.backLabel || "رجوع") + "</button></p>") +
              '<p class="wtotp-err" role="alert"></p>' +
            "</div>" +
            '<div class="wtotp-view wtotp-view-done">' +
              '<div class="wtotp-bigcheck">' + SVG_CHECK + "</div>" +
              "<h2>" + (o.doneTitle || "تم التحقق") + "</h2>" +
              '<p class="wtotp-sub">' + (o.doneSubtitle || "إيميلك اتأكد وحسابك جاهز") + "</p>" +
              '<ul class="wtotp-rows">' +
                (o.rows || ["الإيميل اتأكد", "الحساب جاهز"]).map(function (r) {
                  return "<li><span>" + r + "</span><i>" + SVG_CHECK + "</i></li>";
                }).join("") +
              "</ul>" +
              '<button class="wtotp-btn is-light" type="button" data-act="continue">' +
                (o.continueLabel || "كمّل") + " ←</button>" +
              '<p class="wtotp-foot">' + (o.foot || "ويب تك — عمرو محمد عبد الرحيم") + "</p>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );

    // ---- build slots ----
    var slotsBox = el.querySelector(".wtotp-slots");
    var slots = [];
    for (var i = 0; i < len; i++) {
      var inp = document.createElement("input");
      inp.className = "wtotp-slot";
      inp.type = "text";
      inp.inputMode = "numeric";
      inp.autocomplete = "one-time-code";
      inp.maxLength = 1;
      inp.setAttribute("aria-label", "رقم " + (i + 1) + " من " + len);
      slotsBox.appendChild(inp);
      slots.push(inp);
    }

    var card = el.querySelector(".wtotp-card");
    var btn = el.querySelector('[data-act="verify"]');
    var resendBtn = el.querySelector('[data-act="resend"]');
    var timerEl = el.querySelector(".wtotp-timer");
    var errEl = el.querySelector(".wtotp-err");
    var mergeTile = el.querySelector(".wtotp-merge");
    var emailEl = el.querySelector(".wtotp-email");
    var live = document.createElement("p");
    live.setAttribute("aria-live", "polite");
    live.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
    el.appendChild(live);

    var busy = false;
    var done = false;
    var countdown = null;
    var left = o.resendSeconds == null ? 25 : o.resendSeconds;

    function announce(msg) { live.textContent = msg; }
    function setEmail(v) { emailEl.textContent = maskEmail(v); }

    function paintTimer() {
      if (left > 0) {
        resendBtn.disabled = true;
        timerEl.textContent = "إعادة الإرسال في " + fmt(left);
      } else {
        resendBtn.disabled = false;
        timerEl.textContent = "ابعت الكود تاني";
      }
    }
    function startTimer(seconds) {
      left = seconds == null ? 25 : seconds;
      if (countdown) clearInterval(countdown);
      paintTimer();
      countdown = setInterval(function () {
        left -= 1;
        paintTimer();
        if (left <= 0) { clearInterval(countdown); countdown = null; }
      }, 1000);
    }

    function focusSlot(i) {
      i = Math.max(0, Math.min(len - 1, i));
      slots[i].focus();
      slots[i].select && slots[i].select();
    }

    function code() {
      return slots.map(function (s) { return s.value; }).join("");
    }

    function clearError() {
      errEl.textContent = "";
      errEl.classList.remove("is-on");
      slotsBox.classList.remove("is-wrong");
    }

    function showError(msg) {
      errEl.textContent = msg;
      errEl.classList.add("is-on");
      slotsBox.classList.add("is-wrong");
      announce(msg);
    }

    function resetSlots() {
      slots.forEach(function (s) { s.value = ""; s.classList.remove("is-fill"); });
      slotsBox.classList.remove("is-merge", "is-wrong");
      mergeTile.classList.remove("is-on");
      focusSlot(0);
    }

    function setBusy(on) {
      busy = on;
      btn.disabled = on;
      btn.classList.toggle("is-busy", on);
      if (on) {
        btn.innerHTML = '<span class="wtotp-spin"></span><span>بيتأكد…</span>';
        announce("بيتأكد من الكود");
      } else {
        btn.innerHTML = o.verifyLabel || "تأكيد الكود";
      }
    }

    function succeed() {
      done = true;
      btn.classList.add("is-ok");
      btn.innerHTML = SVG_CHECK + "<span>تم التحقق</span>";
      announce("تم التحقق");
      if (countdown) { clearInterval(countdown); countdown = null; }

      setTimeout(function () {
        slotsBox.classList.add("is-merge");
        mergeTile.classList.add("is-on");
      }, reduced ? 60 : 420);

      setTimeout(function () { swapToDone(); }, reduced ? 160 : 1150);
    }

    function swapToDone() {
      var h0 = card.getBoundingClientRect().height;
      el.setAttribute("data-state", "done");
      var prev = card.style.height;
      card.style.height = "auto";
      var h1 = card.getBoundingClientRect().height;
      if (reduced) { card.style.height = prev || ""; return; }
      card.style.height = h0 + "px";
      void card.offsetHeight;
      card.style.transition = "height .5s cubic-bezier(.22,1,.36,1)";
      card.style.height = h1 + "px";
      setTimeout(function () {
        card.style.height = "";
        card.style.transition = "";
        var cont = el.querySelector('[data-act="continue"]');
        if (cont) cont.focus({ preventScroll: true });
      }, 540);
    }

    function fail(msg) {
      showError(msg || "الكود غلط، جرب تاني");
      resetSlots();
      btn.classList.remove("is-ok");
      setBusy(false);
    }

    function submit() {
      if (busy || done) return;
      var c = code();
      if (c.length !== len || /\D/.test(c)) { focusSlot(c.length >= len ? len - 1 : c.length); return; }
      clearError();
      setBusy(true);
      var started = Date.now();
      var p;
      try {
        p = o.verify ? o.verify(c) : Promise.resolve({ ok: c === "2468" });
      } catch (e) {
        p = Promise.reject(e);
      }
      Promise.resolve(p).then(function (res) {
        var ok = res === true || (res && (res.ok === true || res.verified === true));
        var wait = Math.max(0, (o.minVerifyMs == null ? 700 : o.minVerifyMs) - (Date.now() - started));
        setTimeout(function () {
          if (ok) { setBusy(false); succeed(); }
          else { setBusy(false); fail(res && (res.error || res.message)); }
        }, wait);
      }, function (err) {
        var wait = Math.max(0, 500 - (Date.now() - started));
        setTimeout(function () {
          setBusy(false);
          fail((err && err.message) || "مش قادر أتأكد دلوقتي، جرب تاني");
        }, wait);
      });
    }

    // ---- slot behaviour ----
    slots.forEach(function (slot, idx) {
      slot.addEventListener("input", function () {
        var v = slot.value.replace(/\D/g, "");
        slot.value = v.slice(-1);
        slot.classList.remove("is-fill");
        if (slot.value) {
          void slot.offsetWidth;
          slot.classList.add("is-fill");
          if (idx < len - 1) focusSlot(idx + 1);
          if (code().length === len) setTimeout(submit, 120);
        }
      });
      slot.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !slot.value && idx > 0) {
          e.preventDefault();
          slots[idx - 1].value = "";
          focusSlot(idx - 1);
        } else if (e.key === "ArrowLeft" && idx > 0) {
          e.preventDefault(); focusSlot(idx - 1);
        } else if (e.key === "ArrowRight" && idx < len - 1) {
          e.preventDefault(); focusSlot(idx + 1);
        } else if (e.key === "Enter") {
          e.preventDefault(); submit();
        }
      });
      slot.addEventListener("paste", function (e) {
        var text = (e.clipboardData || window.clipboardData).getData("text") || "";
        var digits = text.replace(/\D/g, "").slice(0, len);
        if (!digits) return;
        e.preventDefault();
        slots.forEach(function (s, i) { s.value = digits[i] || ""; });
        focusSlot(Math.min(digits.length, len - 1));
        if (digits.length === len) setTimeout(submit, 120);
      });
      slot.addEventListener("focus", function () { slot.select && slot.select(); });
    });

    btn.addEventListener("click", submit);

    resendBtn.addEventListener("click", function () {
      if (resendBtn.disabled) return;
      resendBtn.disabled = true;
      timerEl.textContent = "بيبعت…";
      announce("بيبعت كود جديد");
      Promise.resolve(o.resend ? o.resend() : null).then(function () {
        resetSlots();
        clearError();
        startTimer();
      }, function () {
        timerEl.textContent = "مش قادر أبعت، جرب تاني";
        resendBtn.disabled = false;
      });
    });

    el.querySelector('[data-act="continue"]').addEventListener("click", function () {
      if (typeof o.onSuccess === "function") o.onSuccess();
      else hide();
    });

    var backBtn = el.querySelector('[data-act="back"]');
    if (backBtn) backBtn.addEventListener("click", function () {
      if (typeof o.onBack === "function") o.onBack();
      else hide();
    });

    function onKey(e) {
      if (e.key === "Escape" && o.dismissible) hide();
    }

    function show() {
      if (el.parentNode !== root) root.appendChild(el);
      el.classList.remove("is-out");
      requestAnimationFrame(function () { el.classList.add("is-in"); });
      if (overlay) document.body.style.overflow = "hidden";
      startTimer(o.resendSeconds == null ? 25 : o.resendSeconds);
      setTimeout(function () { focusSlot(0); }, reduced ? 60 : 420);
      document.addEventListener("keydown", onKey);
      return api;
    }

    function hide() {
      el.classList.add("is-out");
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      if (countdown) { clearInterval(countdown); countdown = null; }
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 460);
      return api;
    }

    var api = {
      el: el,
      show: show,
      hide: hide,
      reset: function () { done = false; busy = false; resetSlots(); clearError(); setBusy(false); el.setAttribute("data-state", "code"); startTimer(); return api; },
      setEmail: setEmail,
      submit: submit,
      setContinueBusy: function (text) {
        var cont = el.querySelector('[data-act="continue"]');
        if (!cont) return api;
        if (text === false || text == null) {
          cont.disabled = false;
          cont.innerHTML = (o.continueLabel || "كمّل") + " ←";
        } else {
          cont.disabled = true;
          cont.innerHTML = '<span class="wtotp-spin"></span><span>' + (text || "لحظة…") + "</span>";
        }
        return api;
      },
      isDone: function () { return done; }
    };

    setEmail(o.email || "");
    return api;
  }

  window.WTOtp = { mount: mount, maskEmail: maskEmail };
})();
