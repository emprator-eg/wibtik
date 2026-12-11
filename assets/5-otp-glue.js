/* ===== Web Tik — email field + glass OTP step for the signup flow =====
   Adds the email field to the existing signup form, sends the code as soon as
   the email is entered, and shows the glass OTP card (assets/otp.js).

   Backend contract (Google Apps Script, same CONFIG.api endpoint):
     {action:"otp-send",   email, phone, name}   -> {ok:true} | {ok:false, error}
     {action:"otp-verify", email, code}          -> {ok:true} | {ok:false, error:"invalid"|"expired"}
     {action:"signup",     name, phone, password, email} -> {ok:true, token, user}

   Preview without the backend:  /wibtik/?demo=1   (code 2468)
*/
(function () {
  "use strict";
  if (!window.WTOtp || !window.api) return;

  var DEMO = /[?&]demo=1/.test(location.search);
  var THEME = "dark";        // "dark" = the reel's look · "light" = matches the site's white cards
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
  var ACT_SEND = "otp-send";
  var ACT_VERIFY = "otp-verify";

  var st = { email: "", otp: null, sending: false };
  var form, errEl, btn, emailField, emailInput, hintEl, hintDefault;

  function $(id) { return document.getElementById(id); }

  /* ---------- build the email field ---------- */
  function buildField() {
    form = $("authForm");
    if (!form || $("inEmail")) return;
    errEl = $("authErr");
    btn = $("authBtn");
    hintEl = form.querySelector(".hint");
    hintDefault = hintEl ? hintEl.textContent : "";

    emailField = document.createElement("div");
    emailField.className = "field";
    emailField.id = "fEmail";
    emailField.style.display = "none";
    emailField.innerHTML =
      '<label>الإيميل</label>' +
      '<input class="input" id="inEmail" type="email" inputmode="email" autocomplete="email" ' +
      'dir="ltr" placeholder="example@mail.com">';

    var passField = $("inPass") ? $("inPass").closest(".field") : null;
    if (passField && passField.parentNode === form) form.insertBefore(emailField, passField.nextSibling);
    else form.insertBefore(emailField, errEl);

    emailInput = $("inEmail");
    emailInput.addEventListener("blur", function () { maybeStart(false); });
    emailInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); maybeStart(true); }
    });
    emailInput.addEventListener("input", function () {
      if (st.email && emailInput.value.trim().toLowerCase() !== st.email) st.email = "";
    });
  }

  /* ---------- validation ---------- */
  function read() {
    var name = ($("inName") && $("inName").value || "").trim();
    var raw = ($("inPhone") && $("inPhone").value || "");
    var phone = typeof normPhone === "function" ? normPhone(raw) : raw.replace(/\D/g, "");
    var pass = ($("inPass") && $("inPass").value) || "";
    var email = (emailInput && emailInput.value || "").trim();
    return { name: name, phone: phone, pass: pass, email: email };
  }

  function check(d) {
    if (typeof validPhone === "function" ? !validPhone(d.phone) : !/^01\d{9}$/.test(d.phone)) {
      return { field: "inPhone", msg: "رقم الموبايل مش مظبوط - اكتبه 11 رقم زي 01012345678" };
    }
    if (d.pass.length < 6) return { field: "inPass", msg: "كلمة السر 6 حروف أو أرقام على الأقل" };
    if (!d.name) return { field: "inName", msg: "اكتب اسمك الأول" };
    if (!EMAIL_RE.test(d.email)) return { field: "inEmail", msg: "اكتب إيميل مظبوط زي example@mail.com" };
    return null;
  }

  function showErr(msg) { if (errEl) errEl.textContent = msg || ""; }

  /* ---------- the flow ---------- */
  function maybeStart(fromEnter) {
    if (!emailInput || !emailInput.value.trim()) return;
    if (typeof authMode !== "undefined" && authMode !== "signup") return;
    if (st.email && st.email === emailInput.value.trim().toLowerCase()) return; // already verified
    var d = read();
    var bad = check(d);
    if (bad) { if (fromEnter) { showErr(bad.msg); var f = $(bad.field); if (f) f.focus(); } return; }
    showErr("");
    sendCode(d);
  }

  function sendErrorText(code) {
    if (code === "email") return "الإيميل ده مش مظبوط، راجع كتابته";
    if (code === "limit") return "بعتنالك كذا كود، استنى شوية وجرب تاني";
    return "مش قادر أبعت الكود دلوقتي، جرب تاني";
  }

  function sendCode(d) {
    if (st.sending) return;
    if (DEMO) { openCard(d); return; }
    st.sending = true;
    if (btn) { btn.disabled = true; btn.textContent = "بيبعت الكود…"; }
    api(ACT_SEND, { email: d.email, phone: d.phone, name: d.name }).then(function (out) {
      st.sending = false;
      if (btn) { btn.disabled = false; btn.textContent = "إنشاء الحساب"; }
      if (!out || out.ok === false) { showErr(sendErrorText(out && out.error)); return; }
      openCard(d);
    }, function () {
      st.sending = false;
      if (btn) { btn.disabled = false; btn.textContent = "إنشاء الحساب"; }
      showErr("النت وقع. جرب تاني بعد شوية.");
    });
  }

  function openCard(d) {
    if (st.otp) { st.otp.hide(); st.otp = null; }
    st.otp = WTOtp.mount(document.body, {
      email: d.email,
      theme: THEME,
      brandLogo: window.LOGO_LIGHT || false,
      brandName: "ويب تك",
      title: "اتأكد من إيميلك",
      subtitle: "بعتنالك كود 4 أرقام على",
      verifyLabel: "تأكيد الكود",
      resendPrompt: "ماجالكش كود؟",
      doneTitle: "تم التحقق",
      doneSubtitle: "إيميلك اتأكد وحسابك جاهز",
      rows: ["الإيميل اتأكد", "حسابك جاهز"],
      continueLabel: "كمّل",
      backLabel: "رجوع",
      foot: "ويب تك — عمرو محمد عبد الرحيم",
      dismissible: true,
      onBack: function () {
        if (st.otp) st.otp.hide();
        st.otp = null;
        if (emailInput) emailInput.focus();
      },
      verify: function (code) {
        if (DEMO) {
          return new Promise(function (res) {
            setTimeout(function () {
              res(code === "2468" ? { ok: true } : { ok: false, error: "الكود غلط، جرب تاني" });
            }, 500);
          });
        }
        return api(ACT_VERIFY, { email: d.email, code: code }).then(function (out) {
          if (out && out.ok) { st.email = d.email.toLowerCase(); return { ok: true }; }
          var e = out && out.error;
          return {
            ok: false,
            error: e === "expired" ? "الكود خلص وقته، ابعت واحد جديد" : "الكود غلط، جرب تاني"
          };
        });
      },
      resend: function () {
        if (DEMO) return new Promise(function (r) { setTimeout(r, 400); });
        return api(ACT_SEND, { email: d.email, phone: d.phone, name: d.name });
      },
      onSuccess: function () { createAccount(d); }
    }).show();
  }

  function createAccount(d) {
    if (DEMO) {
      st.email = d.email.toLowerCase();
      if (st.otp) st.otp.setContinueBusy("بنجهز حسابك…");
      setTimeout(function () {
        if (st.otp) { st.otp.hide(); st.otp = null; }
        showErr("");
        if (typeof enterApp === "function") {
          window.state && (window.state.user = { name: d.name || "عمرو", phone: d.phone });
          if (typeof DB !== "undefined") {
            var db = DB.read();
            db.session = "demo"; db.user = window.state && window.state.user;
            DB.write(db);
          }
          enterApp();
        }
      }, 600);
      return;
    }
    if (st.otp) st.otp.setContinueBusy("بنجهز حسابك…");
    api("signup", { name: d.name, phone: d.phone, password: d.pass, email: d.email }).then(function (out) {
      if (!out || !out.ok) {
        if (st.otp) { st.otp.hide(); st.otp = null; }
        showErr(out && out.error === "exists"
          ? "الرقم ده معمول بيه حساب قبل كده - دخل بيه"
          : "مش عارفين نكمل دلوقتي، جرب تاني");
        return;
      }
      try {
        var db = DB.read();
        db.session = out.token; db.user = out.user; DB.write(db);
        window.state && (window.state.user = out.user);
      } catch (e) {}
      if (st.otp) { st.otp.hide(); st.otp = null; }
      if (typeof enterApp === "function") enterApp();
    }, function () {
      if (st.otp) st.otp.setContinueBusy(false);
      showErr("النت وقع. جرب تاني بعد شوية.");
    });
  }

  /* ---------- hook the existing form ---------- */
  function hookAuth() {
    var origMode = window.setAuthMode;
    if (typeof origMode === "function") {
      window.setAuthMode = function (m) {
        var r = origMode.apply(this, arguments);
        if (emailField) emailField.style.display = m === "signup" ? "" : "none";
        if (hintEl) hintEl.textContent = m === "signup"
          ? "هنبعت كود على إيميلك عشان نتأكد إنه إيميلك."
          : hintDefault;
        if (m !== "signup") showErr("");
        return r;
      };
    }

    var origSubmit = window.submitAuth;
    if (typeof origSubmit === "function") {
      window.submitAuth = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        var mode = typeof authMode !== "undefined" ? authMode : "login";
        if (mode !== "signup") return origSubmit.call(this, e);

        var d = read();
        var bad = check(d);
        if (bad) { showErr(bad.msg); var f = $(bad.field); if (f) f.focus(); return false; }
        showErr("");
        if (st.email && st.email === d.email.toLowerCase()) { createAccount(d); return false; }
        sendCode(d);
        return false;
      };
    }

    if (typeof authMode !== "undefined" && authMode === "signup" && emailField) emailField.style.display = "";
  }

  buildField();
  hookAuth();
})();
