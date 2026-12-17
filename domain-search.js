/* =========================================================
   حجز الدومين — amrgta.tech
   .com بس: طلب RDAP واحد لكل بحث (rdap.verisign.com) + كاش.
   لو السجل المباشر مردّش، بنسأل الباك-إند (Apps Script) كمسار بديل.
   الحجز بيتسجل في شيت Orders عن طريق نفس الباك-إند ويظهر في تاب «دومين».
   مفيش أي مفتاح سري هنا.
   ========================================================= */
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbzxo3ajGUyGtGFO9TR6gz5CafcETTKK5xdK9xJjjJlX1yCCJ1fAl9bpLwFfz_gVFR3s7g/exec';
  var PRICES = window.DOMAIN_PRICES || [];
  var LAST = null;      // آخر نتيجة بحث
  var BUSY = false;
  var TLD = 'com';

  /* ---- عربي → لاتيني (بالنسبة لاسم الدومين) ---- */
  var AR = {
    'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ٱ': 'a', 'ء': 'a', 'ؤ': 'o', 'ئ': 'e',
    'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z',
    'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z',
    'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n',
    'ه': 'h', 'ة': 'a', 'و': 'o', 'ي': 'y', 'ى': 'a', 'پ': 'p', 'چ': 'j', 'ڤ': 'v', 'گ': 'g'
  };
  var TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function translit(s) {
    s = String(s || '').replace(TASHKEEL, '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      out += (AR[c] != null ? AR[c] : c);
    }
    return out;
  }

  /* بدائل مقترحة للاسم بعد التحويل: آخر «ي» تبقى e أو i، و«و» تبقى u */
  function variantsOf(raw, base) {
    if (!base) return [];
    var src = String(raw || '').replace(TASHKEEL, '').trim();
    if (!/[\u0600-\u06FF]/.test(src)) return [];
    var last = src.slice(-1);
    var out = [];
    if (last === 'ي' && /y$/.test(base)) {
      out.push(base.replace(/y$/, 'e'));
      out.push(base.replace(/y$/, 'i'));
    }
    if (base.indexOf('o') > -1) out.push(base.replace('o', 'u'));
    if (last === 'ة' || last === 'ه') out.push(base.replace(/(a|h)$/, 'a'));
    var seen = {}, res = [];
    for (var i = 0; i < out.length; i++) {
      var v = out[i];
      if (v && v !== base && !seen[v]) { seen[v] = 1; res.push(v); }
    }
    return res.slice(0, 3);
  }

  function priceOf(tld) {
    for (var i = 0; i < PRICES.length; i++) if (PRICES[i].tld === tld) return PRICES[i];
    return { tld: tld, year1: 0, renew: 0 };
  }
  function egp(n) { return Number(n || 0).toLocaleString('en-US'); }
  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function clean(v) {
    var s = String(v || '').toLowerCase().trim()
      .replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('.')[0];
    s = translit(s);
    return s.replace(/[^a-z0-9-]/g, '');
  }
  function el(id) { return document.getElementById(id); }
  function paint(html) { el('domOut').innerHTML = html; }

  /* ---- حساب الزائر (نفس نظام الحساب على الموقع) ---- */
  function currentUser() {
    try { return (typeof state !== 'undefined' && state && state.user) ? state.user : null; } catch (e) { return null; }
  }
  function sessionToken() {
    try { var s = storedSession(); return (s && s.token) || null; } catch (e) { return null; }
  }

  /* ---- كاش النتايج: المتاح 6 ساعات، المحجوز 24 ساعة ---- */
  var CACHE_KEY = 'wt_dom_com_v1';
  function cacheRead() { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { return {}; } }
  function cacheGet(domain) {
    var c = cacheRead()[domain];
    if (!c || typeof c.av !== 'boolean') return null;
    var ttl = c.av ? 6 * 3600 * 1000 : 24 * 3600 * 1000;
    if (!c.t || Date.now() - c.t > ttl) return null;
    return c.av;
  }
  function cacheSet(domain, av) {
    var c = cacheRead();
    c[domain] = { av: av, t: Date.now() };
    var keys = Object.keys(c);
    if (keys.length > 80) {
      keys.sort(function (a, b) { return (c[a].t || 0) - (c[b].t || 0); });
      for (var i = 0; i < keys.length - 80; i++) delete c[keys[i]];
    }
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) {}
  }

  function withTimeout(p, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms);
      p.then(function (v) { if (!done) { done = true; clearTimeout(t); resolve(v); } },
             function () { if (!done) { done = true; clearTimeout(t); resolve(null); } });
    });
  }

  /* طلب واحد للسجل الرسمي: 404 = متاح، 200 = محجوز */
  function rdapCom(domain) {
    return withTimeout(
      fetch('https://rdap.verisign.com/com/v1/domain/' + encodeURIComponent(domain), {
        headers: { 'Accept': 'application/rdap+json, application/json' }
      }).then(function (r) {
        if (r.status === 404) return true;
        if (r.status === 200) return false;
        return null;
      }).catch(function () { return null; }),
      6000
    );
  }

  /* مسار بديل: نفس الباك-إند اللي الموقع بيستخدمه */
  function backendCheck(domain) {
    return withTimeout(
      fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'domain_check', name: domain.split('.')[0], tlds: [TLD] })
      }).then(function (r) { return r.json(); }).then(function (out) {
        if (!out || !out.ok || !out.results) return null;
        for (var i = 0; i < out.results.length; i++) {
          if (out.results[i].tld === TLD) return out.results[i].available;
        }
        return null;
      }).catch(function () { return null; }),
      9000
    );
  }

  /* سطر «بندوّر على: yobe» — بيتحدّث وانت بتكتب */
  function showLatin() {
    var box = el('domLatin');
    if (!box) return;
    var raw = String(el('domIn').value || '').trim();
    var latin = clean(raw);
    if (!raw || !latin) { box.style.display = 'none'; box.innerHTML = ''; return; }
    var vars = variantsOf(raw, latin);
    var html = 'بندوّر على: <b>' + esc(latin) + '.com</b>';
    if (vars.length) {
      html += ' <span class="domvars">مش قصده؟ جرّب:';
      for (var i = 0; i < vars.length; i++) {
        html += '<button type="button" class="domvar" data-v="' + esc(vars[i]) + '">' + esc(vars[i]) + '.com</button>';
      }
      html += '</span>';
    }
    box.innerHTML = html;
    box.style.display = 'block';
    var btns = box.querySelectorAll('.domvar');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        el('domIn').value = this.getAttribute('data-v');
        showLatin();
        domSearch();
      });
    }
  }

  function domSearch() {
    if (BUSY) return;
    var name = clean(el('domIn').value);
    showLatin();
    el('domErr').textContent = '';
    if (name.length < 2) { el('domErr').textContent = 'اكتب اسم من حرفين على الأقل (حروف إنجليزي أو عربي وأرقام).'; return; }
    var domain = name + '.' + TLD;
    BUSY = true;
    el('domBtn').disabled = true;
    el('domBtn').textContent = 'بيدوّر…';
    LAST = { name: name, domain: domain, av: null, checking: true, cached: false };
    render();

    var hit = cacheGet(domain);
    if (hit !== null) { done(hit, true); return; }

    rdapCom(domain).then(function (av) {
      if (av === true || av === false) return av;
      return backendCheck(domain);
    }).then(function (av) { done(av, false); });
  }

  function done(av, fromCache) {
    var ok = (av === true || av === false);
    if (ok) cacheSet(LAST.domain, av);
    LAST.av = ok ? av : null;
    LAST.checking = false;
    LAST.cached = !!fromCache;
    BUSY = false;
    el('domBtn').disabled = false;
    el('domBtn').textContent = 'شوف المتاح';
    render();
  }

  function suggestionsHtml(name) {
    var sg = [name + 'egypt', name + '-eg', name + 'store'];
    var html = '<div class="domsug"><span class="domsug-l">الاسم ده محجوز، جرّب:</span>';
    for (var i = 0; i < sg.length; i++) {
      html += '<button type="button" class="domvar domsugbtn" data-v="' + esc(sg[i]) + '">' + esc(sg[i]) + '.com</button>';
    }
    return html + '</div>';
  }

  function render() {
    if (!LAST) return;
    var p = priceOf(TLD);
    var html = '<div class="domhead">نتيجة البحث عن <b class="ltr">' + esc(LAST.domain) + '</b></div>';

    if (LAST.checking) {
      paint(html + '<div class="domlist"><div class="domrow2 checking">'
        + '<div class="domname"><b class="ltr">' + esc(LAST.domain) + '</b><span class="domchip checking">بيتأكد…</span></div>'
        + '</div></div>');
      return;
    }

    if (LAST.av === true) {
      html += '<div class="domlist"><div class="domrow2 free">'
        + '<div class="domname"><b class="ltr">' + esc(LAST.domain) + '</b><span class="domchip free">متاح</span></div>'
        + '<div class="domprice">أول سنة <b>' + egp(p.year1) + ' ج</b> · التجديد <b>' + egp(p.renew) + ' ج</b></div>'
        + '<button type="button" class="btn btn-main btn-sm dombuy" data-dom="' + esc(LAST.domain) + '">احجز</button>'
        + '</div></div>'
        + '<p class="domnote">السعر لسنة واحدة بالجنيه المصري، والتجديد بعد كده بالسعر المكتوب. الدومين بيتحجز باسمك.</p>';
    } else if (LAST.av === false) {
      html += '<div class="domlist"><div class="domrow2 taken">'
        + '<div class="domname"><b class="ltr">' + esc(LAST.domain) + '</b><span class="domchip taken">محجوز</span></div>'
        + '</div></div>' + suggestionsHtml(LAST.name);
    } else {
      html += '<p class="domunknown">مش قادرين نتأكد من <span class="ltr">' + esc(LAST.domain)
        + '</span> دلوقتي — جرّب تاني بعد شوية أو كلمني وأتأكد منه لك.</p>';
    }
    paint(html);

    var buy = el('domOut').querySelector('.dombuy');
    if (buy) buy.addEventListener('click', function () { book(this.getAttribute('data-dom')); });
    var sugs = el('domOut').querySelectorAll('.domsugbtn');
    for (var i = 0; i < sugs.length; i++) {
      sugs[i].addEventListener('click', function () {
        el('domIn').value = this.getAttribute('data-v');
        showLatin();
        domSearch();
      });
    }
  }

  /* ---- الحجز ---- */
  function book(domain) {
    var u = currentUser();
    if (!u) {
      try { state.pendingDomain = domain; state.afterAuth = 'domainbook'; } catch (e) {}
      goAuth('عايز تحجز الدومين ده؟ اعمل حسابك أو دخل برقمك — اختيارك محفوظ وهنكمّل على طول.', 'home');
      return;
    }
    paintOrder(domain, u);
  }

  function paintOrder(domain, u) {
    var p = priceOf(TLD);
    paint('<div class="domform"><div class="domhead">حجز <b class="ltr">' + esc(domain) + '</b></div>'
      + '<div class="domprice">أول سنة <b>' + egp(p.year1) + ' ج</b> · التجديد <b>' + egp(p.renew) + ' ج</b> · مدة سنة واحدة</div>'
      + '<label class="domlab">اسمك<input class="input" id="domName" autocomplete="name" value="' + esc(u.name || '') + '" placeholder="اسمك"></label>'
      + '<label class="domlab">رقم الموبايل<input class="input" id="domPhone" type="tel" inputmode="numeric" dir="ltr" autocomplete="tel" value="' + esc(u.phone || '') + '" placeholder="01xxxxxxxxx"></label>'
      + '<p class="err" id="domOrderErr"></p>'
      + '<div class="domacts"><button type="button" class="btn btn-main" id="domSend">أكد الحجز</button>'
      + '<button type="button" class="btn btn-line" id="domBack">رجوع</button></div></div>');
    el('domBack').addEventListener('click', render);
    el('domSend').addEventListener('click', function () { sendOrder(domain); });
  }

  function sendOrder(domain) {
    var name = String(el('domName').value || '').trim();
    var phone = String(el('domPhone').value || '').replace(/[^0-9]/g, '');
    var err = el('domOrderErr');
    err.textContent = '';
    if (name.length < 2) { err.textContent = 'اكتب اسمك.'; return; }
    if (phone.length < 10) { err.textContent = 'اكتب رقم موبايل صح.'; return; }
    var p = priceOf(TLD);
    var btn = el('domSend');
    btn.disabled = true;
    btn.textContent = 'بيبعت…';
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'domain_order',
        token: sessionToken(),
        name: name,
        phone: phone,
        domain: domain,
        tld: TLD,
        price_year1: p.year1,
        price_renew: p.renew
      })
    }).then(function (r) { return r.json(); }).then(function (out) {
      if (!out || !out.ok) throw new Error('fail');
      paint('<div class="domform"><div class="domdone">تم ✔ حجزك اتسجل باسم ' + esc(name) + ' — <span class="ltr">' + esc(domain) + '</span></div>'
        + '<p class="domnote">هيوصلك تأكيد من عمرو على نفس الرقم، والدومين هيتحجز باسمك بعد الدفع.</p></div>');
      LAST = null;
      cacheSet(domain, false);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'أكد الحجز';
      err.textContent = 'مش قادر أبعت الحجز دلوقتي. جرّب تاني أو كلمني على واتساب.';
    });
  }

  /* بعد ما الزائر يسجل/يدخل وهو جاي من زرار «احجز» */
  function domResume() {
    var d = null;
    try { d = state.pendingDomain; state.pendingDomain = null; } catch (e) {}
    if (!d) return;
    var nm = String(d).split('.')[0];
    if (el('domIn')) { el('domIn').value = nm; showLatin(); }
    LAST = { name: nm, domain: d, av: true, checking: false, cached: false };
    var u = currentUser();
    if (u) paintOrder(d, u);
    var box = el('domOut');
    if (box && box.scrollIntoView) { try { box.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }

  window.domSearch = domSearch;
  window.domLatin = showLatin;
  window.domResume = domResume;

  document.addEventListener('DOMContentLoaded', function () {
    var inp = el('domIn');
    if (!inp) return;
    inp.addEventListener('input', showLatin);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); domSearch(); } });
    showLatin();
  });
})();
