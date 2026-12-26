/* Web Tech — "شارك واكسب": share link, 3 new accounts = 10% code, renews every 7 days.
   Loaded from index.html with defer; it wraps the page's own functions instead of
   editing them, so the big page file stays untouched. */
(function () {
  "use strict";

  var REF_KEY = "wibtik_ref";
  var SHARE = null;

  /* ---------- ?ref capture (before anything else runs) ---------- */
  try {
    var q = new URLSearchParams(location.search);
    var r0 = (q.get("ref") || "").trim().toUpperCase();
    if (r0) localStorage.setItem(REF_KEY, r0);
  } catch (e) {}

  function pendingRef() { try { return localStorage.getItem(REF_KEY) || ""; } catch (e) { return ""; } }
  function clearPendingRef() { try { localStorage.removeItem(REF_KEY); } catch (e) {} }

  /* ---------- the 10% discount, kept on this device ---------- */
  function discountNow() {
    var d = DB.read();
    return (d.discount && d.discount.code) ? d.discount : null;
  }
  function priceOf(s) {
    var base = Number(s.price) || 0, x = discountNow();
    if (!x) return { now: base, was: 0 };
    var pct = Number(x.pct) || 10;
    return { now: Math.round(base * (100 - pct) / 100), was: base, pct: pct };
  }
  function discChip() {
    var x = discountNow();
    return x ? '<span class="dchip">خصم ' + arNum(Number(x.pct) || 10) + '٪</span>' : "";
  }
  function wasTag(s) {
    var p = priceOf(s);
    return p.was ? '<s class="was">' + money(p.was) + '</s>' : "";
  }

  function applyCode(code) {
    code = String(code || "").trim().toUpperCase();
    if (!code) return;
    var d = DB.read();
    d.discount = { code: code, pct: 10, at: new Date().toISOString() };
    DB.write(d);
    renderServices(); renderOffer(); paintDiscountBar(); refreshSvcPrice(); paintShare();
  }
  function clearDiscount() {
    var d = DB.read(); d.discount = null; DB.write(d);
    renderServices(); renderOffer(); paintDiscountBar(); refreshSvcPrice(); paintShare();
  }
  function refreshSvcPrice() {
    var s = state.service ? svcById(state.service) : null;
    var sp = document.getElementById("svcPrice");
    if (s && sp) sp.innerHTML = svcPriceHTML(s);
  }
  function paintDiscountBar() {
    var el = document.getElementById("discBar");
    if (!el) return;
    var x = discountNow();
    el.style.display = x ? "flex" : "none";
    if (x) el.innerHTML = '<b>🎁 خصم ١٠٪ مفعّل</b><span>الأسعار بقت أقل ١٠٪ وهيتطبق على أول أوردر ليك.</span>'
      + '<button class="btn btn-ghost btn-sm" onclick="clearDiscount()">إلغاء</button>';
  }

  /* ---------- share screen ---------- */
  function shareLink() {
    var code = (SHARE && SHARE.share_code) ? SHARE.share_code : "";
    if (!code) return "";
    var base = location.origin + location.pathname;
    base = base.replace(/index\.html$/i, "");
    return base + "?ref=" + encodeURIComponent(code);
  }
  function copyText(t, btn) {
    var done = function () {
      if (!btn) return;
      var o = btn.textContent;
      btn.textContent = "اتنسخ ✓";
      setTimeout(function () { btn.textContent = o; }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(t)).then(done).catch(function () { window.prompt("انسخ اللينك", String(t)); });
    } else { window.prompt("انسخ اللينك", String(t)); }
  }
  function renderShare() {
    var box = document.getElementById("shareBox");
    if (!box) return;
    if (!state.user) { box.innerHTML = '<div class="empty">سجّل دخول الأول.</div>'; return; }
    if (!SHARE) box.innerHTML = '<div class="empty">بنجهّز لينكك…</div>';
    api("referral", { token: DB.read().session }).then(function (out) {
      if (out && out.ok) { SHARE = out; paintShare(); return; }
      if (!SHARE) box.innerHTML = '<div class="empty">مش قادر أجيب لينك المشاركة دلوقتي.<br>جرّب تاني بعد شوية.</div>';
    }).catch(function () {
      if (!SHARE) box.innerHTML = '<div class="empty">النت مش مستقر — جرّب تاني.</div>';
    });
  }
  function paintShare() {
    var box = document.getElementById("shareBox");
    if (!box || !SHARE) return;
    var need = SHARE.need || 3;
    var n = Math.min(Number(SHARE.count) || 0, need);
    var link = shareLink();
    var x = discountNow(), code = SHARE.reward_code || "", used = !!SHARE.reward_used;
    var dots = "";
    for (var i = 0; i < need; i++) dots += '<i class="' + (i < n ? "on" : "") + '">' + (i < n ? "✓" : "") + '</i>';
    var reward = "";
    if (code && used) {
      reward = '<div class="rewbox done"><b>الكود ده استخدمته ✓</b><p>الكود بيتستخدم على أوردر واحد. أول ما الدورة الجديدة تبدأ تقدر تكسب كود تاني.</p></div>';
    } else if (code && x && x.code === code) {
      reward = '<div class="rewbox live"><b>الخصم مفعّل ✓</b><p>الأسعار في الموقع بقت أقل ١٠٪، وهيتطبق على أول أوردر. بعد الأوردر ترجع الأسعار زي ما كانت.</p>'
        + '<button class="btn btn-line btn-sm" onclick="clearDiscount()">إلغاء الخصم</button></div>';
    } else if (code) {
      reward = '<div class="rewbox"><b>كودك جاهز</b>'
        + '<div class="cdbox"><b>' + esc(code) + '</b><button class="btn btn-ghost btn-sm" onclick="copyText(\'' + esc(code) + '\',this)">نسخ</button></div>'
        + '<button class="btn btn-main" style="margin-top:10px" onclick="applyCode(\'' + esc(code) + '\')">تطبيق الخصم</button>'
        + '<p>لما تدوس «تطبيق» أسعار الموقع كلها بتنزل ١٠٪، وبتشوف السعر القديم مشطوب جنب الجديد. الكود بيتستخدم مرة واحدة على أوردر واحد.</p></div>';
    }
    var end = SHARE.cycle_end ? new Date(SHARE.cycle_end).toLocaleString("ar-EG", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Cairo" }) : "";
    box.innerHTML = '<div class="sharecard">'
      + '<div class="shero"><div class="sic">🎁</div><div><h3>ابعت لينكك، وخد ١٠٪</h3>'
      + '<p>ابعت اللينك لـ' + arNum(need) + ' من أصحابك. أول ما يعملوا حساب جديد من اللينك، يوصلك كود خصم ١٠٪ تستخدمه على أي خدمة من الخمسة.</p></div></div>'
      + '<div class="linkrow"><input class="input" id="shareLink" readonly value="' + esc(link) + '">'
      + '<button class="btn btn-ghost btn-sm" onclick="copyText(document.getElementById(\'shareLink\').value,this)">انسخ اللينك</button></div>'
      + '<button class="btn btn-main" style="margin-top:10px" onclick="shareNow()">شارك اللينك</button>'
      + '<div class="prog"><div class="dots">' + dots + '</div><span>' + arNum(n) + ' من ' + arNum(need) + '</span></div>'
      + '<p class="note">اللينك بيتحسب بس لما صاحبك يعمل حساب جديد بيه — مش لما يفتح الصفحة وبس.</p>'
      + reward
      + (end ? '<p class="note">الدورة الجديدة بتفتح ' + esc(end) + ' — وقتها تقدر تكسب كود تاني.</p>' : '')
      + '</div>';
  }
  function shareNow() {
    var link = shareLink();
    if (!link) return;
    var text = "ويب تك — مواقع، إعلانات، أتمتة، لوجو وفيديوهات AI. اعمل حسابك من اللينك ده:";
    if (navigator.share) { navigator.share({ title: "ويب تك", text: text, url: link }).catch(function () {}); }
    else { window.open("https://wa.me/?text=" + encodeURIComponent(text + "\n" + link), "_blank"); }
  }

  /* ---------- wrap the page's own functions ---------- */
  var origApi = window.api;
  window.api = function (action, payload) {
    payload = payload || {};
    if (action === "signup") {
      var ref = pendingRef();
      if (ref && !payload.ref) {
        var p = Object.assign({}, payload, { ref: ref });
        return origApi(action, p).then(function (out) { if (out && out.ok) clearPendingRef(); return out; });
      }
      return origApi(action, payload).then(function (out) { if (out && out.ok) clearPendingRef(); return out; });
    }
    if (action !== "order") return origApi(action, payload);
    var dc = discountNow();
    var withCode = (dc && !payload.code) ? Object.assign({}, payload, { code: dc.code }) : payload;
    return origApi(action, withCode).then(function (out) {
      if (out && !out.ok && (out.error === "code" || out.error === "code_used")) {
        clearDiscount();
        var retry = Object.assign({}, payload);
        delete retry.code;
        return origApi(action, retry);
      }
      if (out && out.ok && dc) {
        if (SHARE && SHARE.reward_code === dc.code) SHARE.reward_used = true;
        clearDiscount();
      }
      return out;
    });
  };

  var origPriceBlock = window.priceBlock;
  window.priceBlock = function (s) {
    var p = priceOf(s);
    return '<div class="price"><b>' + money(p.now) + '</b>' + wasTag(s) + discChip()
      + '<span class="cd">' + offerLeft() + '</span></div>';
  };
  var origSvcPrice = window.svcPriceHTML;
  window.svcPriceHTML = function (s) {
    var p = priceOf(s);
    return '<b>' + money(p.now) + '</b>' + wasTag(s) + discChip()
      + '<span>عرض ٧ أيام</span><span class="cd">' + offerLeft() + '</span>';
  };

  var origGo = window.go;
  window.go = function (screen, opts) {
    var out = origGo(screen, opts);
    if (screen === "share") renderShare();
    return out;
  };
  var origEnter = window.enterApp;
  window.enterApp = function () {
    var out = origEnter.apply(this, arguments);
    paintDiscountBar();
    return out;
  };
  var origAuth = window.setAuthMode;
  window.setAuthMode = function (m) {
    var out = origAuth.apply(this, arguments);
    var note = document.getElementById("refNote");
    if (note) note.style.display = (m === "signup" && pendingRef()) ? "block" : "none";
    return out;
  };

  /* ---------- export the handlers used by inline onclick ---------- */
  window.applyCode = applyCode;
  window.clearDiscount = clearDiscount;
  window.copyText = copyText;
  window.shareNow = shareNow;
  window.renderShare = renderShare;
  window.paintShare = paintShare;
  window.paintDiscountBar = paintDiscountBar;

  /* ---------- styles ---------- */
  var CSS = ''
    + '.was{color:rgb(var(--wt-muted-3-rgb));text-decoration:line-through;text-decoration-thickness:2px;text-decoration-color:rgba(var(--wt-danger-4-rgb),.8);font-size:13px;font-weight:700}'
    + '.price.big .was{font-size:15px}'
    + '.dchip{color:#0F0B1C;background:#8BE3B0;border-radius:999px;padding:2px 9px;font-size:11.5px;font-weight:900}'
    + '.discbar{display:none;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:10px 0 0;background:rgba(60,200,130,.12);border:1px solid rgba(60,200,130,.42);border-radius:14px;padding:10px 13px;font-size:12.5px;color:rgb(var(--wt-ok-2-rgb));line-height:1.6}'
    + '.discbar b{color:rgb(var(--wt-ok-5-rgb));font-size:13px}.discbar .btn{margin-inline-start:auto}'
    + '.refcard{display:flex;align-items:center;gap:12px;width:100%;text-align:start;margin:12px 0 0;background:linear-gradient(135deg,rgba(var(--wt-accent-rgb),.22),rgba(60,200,130,.10));border:1px solid rgba(var(--wt-accent-rgb),.42);border-radius:16px;padding:13px 14px;font-family:inherit;color:var(--ink);cursor:pointer}'
    + '.refcard .ric{font-size:22px;line-height:1}.refcard b{display:block;font-size:14px}'
    + '.refcard span{display:block;font-size:12px;color:rgb(var(--wt-text-2-rgb));line-height:1.65;margin-top:3px}'
    + '.refcard .rgo{margin-inline-start:auto;color:rgb(var(--wt-accent-2-rgb));font-weight:900}'
    + '.sharecard{background:rgb(var(--wt-surface-2-rgb));border:1px solid rgba(var(--wt-accent-rgb),.28);border-radius:18px;padding:16px}'
    + '.shero{display:flex;gap:12px;align-items:flex-start;margin-bottom:14px}.shero .sic{font-size:26px;line-height:1}'
    + '.shero h3{font-size:16px;margin:0 0 6px}.shero p{font-size:12.5px;color:rgb(var(--wt-text-2-rgb));line-height:1.75;margin:0}'
    + '.linkrow{display:flex;gap:8px;align-items:center}.linkrow .input{flex:1;min-width:0;font-size:12.5px;direction:ltr;text-align:left}'
    + '.prog{display:flex;align-items:center;gap:10px;margin:14px 0 0;font-size:12.5px;color:rgb(var(--wt-text-2-rgb))}'
    + '.prog .dots{display:flex;gap:6px}'
    + '.prog .dots i{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:900;border:1px solid rgba(var(--wt-accent-rgb),.4);color:rgb(var(--wt-muted-rgb))}'
    + '.prog .dots i.on{background:rgba(var(--wt-ok-rgb),.2);border-color:rgba(var(--wt-ok-rgb),.6);color:rgb(var(--wt-ok-5-rgb))}'
    + '.rewbox{margin-top:14px;padding:13px;border-radius:14px;background:rgba(var(--wt-accent-rgb),.10);border:1px solid rgba(var(--wt-accent-rgb),.32)}'
    + '.rewbox b{display:block;font-size:14px;margin-bottom:4px}'
    + '.rewbox p{font-size:12.5px;color:rgb(var(--wt-text-2-rgb));line-height:1.7;margin:6px 0 0}'
    + '.rewbox.live{background:rgba(60,200,130,.12);border-color:rgba(60,200,130,.45)}'
    + '.rewbox.done{background:rgba(var(--wt-line-rgb),.04);border-color:rgba(var(--wt-line-rgb),.12)}'
    + '.cdbox{display:flex;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap}'
    + '.cdbox b{font-size:19px;letter-spacing:1px;color:rgb(var(--wt-text-rgb));background:rgba(var(--wt-line-rgb),.06);border:1px dashed rgba(var(--wt-accent-rgb),.55);border-radius:10px;padding:8px 12px;margin:0}'
    + '.sharecard .note{font-size:11.5px;color:rgb(var(--wt-muted-rgb));line-height:1.7;margin:8px 0 0}';

  function injectUi() {
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);

    var acc = document.getElementById("account");
    if (acc && !document.getElementById("share")) {
      var share = document.createElement("div");
      share.className = "screen";
      share.id = "share";
      share.innerHTML = '<div class="topbar"><div class="inner">'
        + '<div class="logo"><img class="mark" src="assets/webtik-mark-v6.png" alt="Web Tech" style="height:32px;width:32px;border-radius:9px;background:#fff"><span class="word">Web <span>Tech</span></span></div>'
        + '<button class="btn btn-ghost btn-sm" onclick="go(\'home\')">الرئيسية</button>'
        + '</div></div><div class="wrap">'
        + '<div class="page-head"><button class="back" onclick="go(\'home\')" aria-label="رجوع">→</button>'
        + '<div><h2>شارك واكسب</h2><div class="sub">٣ أصحاب = كود خصم ١٠٪</div></div></div>'
        + '<div id="shareBox"></div></div>';
      acc.parentNode.insertBefore(share, acc);
    }

    var bar = document.getElementById("offerBar");
    if (bar && !document.getElementById("refCard")) {
      bar.insertAdjacentHTML("afterend",
        '<div class="discbar" id="discBar"></div>'
        + '<button class="refcard" id="refCard" onclick="go(\'share\')">'
        + '<div class="ric">🎁</div>'
        + '<div><b>شارك واكسب ١٠٪</b><span>ابعت لينكك لـ٣ أصحاب، وأول ما يعملوا حساب جديد يوصلك كود خصم ١٠٪ على أي خدمة.</span></div>'
        + '<div class="rgo">←</div></button>');
    }

    var menu = document.getElementById("menu");
    if (menu && !document.getElementById("menuShare")) {
      var mb = document.createElement("button");
      mb.id = "menuShare";
      mb.textContent = "🎁 شارك واكسب ١٠٪";
      mb.onclick = function () { go("share"); };
      var wa = menu.querySelector("button:last-of-type");
      menu.insertBefore(mb, wa);
    }

    var ab = document.getElementById("authBtn");
    if (ab && !document.getElementById("refNote")) {
      ab.insertAdjacentHTML("beforebegin",
        '<p class="hint" id="refNote" style="display:none;text-align:center;color:#8BE3B0;font-weight:700">انت داخل بلينك دعوة — اعمل حسابك الجديد وهيتحسب لصاحبك ✓</p>');
    }
    paintDiscountBar();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { injectUi(); });
  } else {
    injectUi();
  }
})();
