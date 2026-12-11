/* ===== Web Tik — email field + glass OTP step for the signup flow =====
   Adds the email field to the existing signup form, starts the email
   verification as soon as the email is entered, and shows the glass OTP card.

   Backend contract (CONFIG.api, Google Apps Script):
     {action:"email_start",  name, phone, password, email}
        -> {ok:true, sent:true, mode:"signup"|"login", expiresIn:600}
        errors: email | name | phone | password | phone_exists | cooldown(retryIn)
     {action:"email_verify", email, code}
        -> {ok:true, token, user:{name,phone,email}, created:true|false}
        errors: norequest | used | expired | attempts | code(left) | signup | phone_exists
   A successful verify already creates (or signs in) the account, so the card
   only stores the returned session and enters the app.

   Preview without the backend: /wibtik/?demo=1   (code 2468)
*/
(function () {
  "use strict";
  if (!window.WTOtp || !window.api) return;

  var DEMO = /[?&]demo=1/.test(location.search);
  var THEME = "dark";
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
  var ACT_START = "email_start";
  var ACT_VERIFY = "email_verify";
  var RESEND_SECONDS = 45;
  var CODE_LENGTH = 6;   // the live backend sends 6 digits (reel shows 4)

  var st = { email: "", otp: null, sending: false, mode: "signup" };
  var form, errEl, btn, emailField, emailInput, hintEl, hintDefault;

  function $(id) { return document.getElementById(id); }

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

  function busyForm(on, label) {
    if (!btn) return;
    btn.disabled = !!on;
    btn.textContent = on ? (label || "بيبعت الكود…") : (window.authMode === "signup" ? "إنشاء الحساب" : "دخول");
  }

  function maybeStart(fromEnter) {
    if (!emailInput || !emailInput.value.trim()) return;
    if (typeof authMode !== "undefined" && authMode !== "signup") return;
    if (st.email && st.email === emailInput.value.trim().toLowerCase()) return;
    var d = read();
    var bad = check(d);
    if (bad) { if (fromEnter) { showErr(bad.msg); var f = $(bad.field); if (f) f.focus(); } return; }
    showErr("");
    startVerification(d);
  }

  function sendErrorText(out) {
    var e = out && out.error;
    if (e === "email") return "الإيميل ده مش مظبوط، راجع كتابته";
    if (e === "name") return "اكتب اسمك الأول";
    if (e === "phone") return "رقم الموبايل مش مظبوط - اكتبه 11 رقم زي 01012345678";
    if (e === "password") return "كلمة السر 6 حروف أو أرقام على الأقل";
    if (e === "phone_exists") return "الرقم ده معمول بيه حساب قبل كده - دخل بيه";
    if (e === "cooldown") {
      var s = out && out.retryIn ? out.retryIn : RESEND_SECONDS;
      return "بعتنالك كود دلوقتي، استنى " + s + " ثانية وجرب تاني";
    }
    return "مش قادر أبعت الكود دلوقتي، جرب تاني";
  }

  function startVerification(d) {
    if (st.sending) return;
    if (DEMO) { openCard(d, "signup"); return; }
    st.sending = true;
    busyForm(true);
    api(ACT_START, { name: d.name, phone: d.phone, password: d.pass, email: d.email }).then(function (out) {
      st.sending = false;
      busyForm(false);
      if (!out || out.ok === false) { showErr(sendErrorText(out)); return; }
      showErr("");
      openCard(d, out.mode || "signup", out.expiresIn);
    }, function () {
      st.sending = false;
      busyForm(false);
      showErr("النت وقع. جرب تاني بعد شوية.");
    });
  }

  function openCard(d, mode, expiresIn) {
    if (st.otp) { st.otp.hide(); st.otp = null; }
    st.mode = mode || "signup";
    var isLogin = st.mode === "login";
    st.otp = WTOtp.mount(document.body, {
      email: d.email,
      theme: THEME,
      brandLogo: window.LOGO_LIGHT || false,
      brandName: "ويب تك",
      title: "اتأكد من إيميلك",
      subtitle: "بعتنالك كود 4 أرقام على",
      codeLength: CODE_LENGTH,
      verifyLabel: "تأكيد الكود",
      resendPrompt: "ماجالكش كود؟",
      resendSeconds: RESEND_SECONDS,
      doneTitle: "تم التحقق",
      doneSubtitle: isLogin ? "إيميلك اتأكد ودخلت على حسابك" : "إيميلك اتأكد وحسابك جاهز",
      rows: isLogin ? ["الإيميل اتأكد", "دخلت على حسابك"] : ["الإيميل اتأكد", "حسابك جاهز"],
      continueLabel: isLogin ? "ادخل" : "كمّل",
      backLabel: "رجوع",
      foot: "ويب تك — عمرو محمد عبد الرحيم",
      dismissible: true,
      onBack: function () {
        if (st.otp) { st.otp.hide(); st.otp = null; }
        if (emailInput) emailInput.focus();
      },
      verify: function (code) {
        if (DEMO) {
          return new Promise(function (res) {
            setTimeout(function () {
              res(code === "2468"
                ? { ok: true }
                : { ok: false, error: "الكود غلط، جرب تاني" });
            }, 500);
          });
        }
        return api(ACT_VERIFY, { email: d.email, code: code }).then(function (out) {
          if (out && out.ok) {
            st.email = d.email.toLowerCase();
            st.session = out;
            return { ok: true };
          }
          return { ok: false, error: verifyErrorText(out) };
        }, function () {
          return { ok: false, error: "النت وقع. جرب تاني بعد شوية." };
        });
      },
      resend: function () {
        if (DEMO) return new Promise(function (r) { setTimeout(r, 400); });
        return api(ACT_START, { name: d.name, phone: d.phone, password: d.pass, email: d.email });
      },
      onSuccess: function () { finish(d); }
    }).show();
  }

  function verifyErrorText(out) {
    var e = out && out.error;
    if (e === "code") {
      var left = out && (out.left || out.remaining);
      return left ? "الكود غلط، فاضل " + left + " محاولات" : "الكود غلط، جرب تاني";
    }
    if (e === "expired") return "الكود خلص وقته، ابعت واحد جديد";
    if (e === "used") return "الكود ده اتستخدم، ابعت كود جديد";
    if (e === "attempts") return "جربت كتير، ابعت كود جديد";
    if (e === "norequest") return "مفيش كود مطلوب، ابعت واحد جديد";
    if (e === "phone_exists") return "الرقم ده معمول بيه حساب قبل كده - دخل بيه";
    return "مش قادر أتأكد دلوقتي، جرب تاني";
  }

  /* the verify call already created or signed the account: just take the session */
  function finish(d) {
    var s = st.session || {};
    if (DEMO) {
      if (st.otp) st.otp.setContinueBusy("بندخلك…");
      setTimeout(function () {
        if (st.otp) { st.otp.hide(); st.otp = null; }
        try {
          var db = DB.read();
          db.session = "demo";
          db.user = { name: d.name || "عمرو", phone: d.phone, email: d.email };
          DB.write(db);
          if (typeof state !== "undefined" && state) state.user = db.user;
        } catch (e) {}
        if (typeof enterApp === "function") enterApp();
      }, 500);
      return;
    }
    if (st.otp) st.otp.setContinueBusy("بندخلك…");
    try {
      var db = DB.read();
      db.session = s.token;
      db.user = s.user || { name: d.name, phone: d.phone, email: d.email };
      DB.write(db);
      if (typeof state !== "undefined" && state) state.user = db.user;
      if (st.otp) { st.otp.hide(); st.otp = null; }
      if (typeof enterApp === "function") enterApp();
      return;
    } catch (e) {}
    if (st.otp) { st.otp.hide(); st.otp = null; }
    showErr("تم التحقق بس مش قادرين نكمل الدخول، جرب تاني");
  }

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
        if (st.email && st.email === d.email.toLowerCase() && st.session) { finish(d); return false; }
        startVerification(d);
        return false;
      };
    }

    if (typeof authMode !== "undefined" && authMode === "signup" && emailField) emailField.style.display = "";
  }

  buildField();
  hookAuth();
})();
