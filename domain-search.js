/* =========================================================
   حجز الدومين — amrgta.tech
   .com بس: فحص الأسماء بالتوازي عبر RDAP (rdap.verisign.com) + كاش.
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

  // المفاتيح من غير تشكيل أو همزة على الألف؛ كل تهجئة بالترتيب المفضل.
  var AR_NAMES = {
    'محمد': ['mohamed', 'mohammed', 'mohammad'],
    'احمد': ['ahmed', 'ahmad'], 'محمود': ['mahmoud', 'mahmood'],
    'مصطفى': ['mostafa', 'mustafa'], 'عمرو': ['amr'],
    'اسلام': ['eslam', 'islam'], 'يوسف': ['youssef', 'yousef'],
    'ابراهيم': ['ibrahim'], 'خالد': ['khaled'], 'عمر': ['omar'],
    'عبدالله': ['abdullah', 'abdallah'], 'سارة': ['sara', 'sarah'],
    'مريم': ['mariam', 'maryam'], 'فاطمة': ['fatma', 'fatima'],
    'نور': ['nour', 'noor'], 'سلمى': ['salma'], 'ايمان': ['eman', 'iman'],
    'رانيا': ['rania'], 'هدير': ['hadeer'], 'يوبي': ['yobe', 'yobi', 'yuby']
  };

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
    return null;
  }
  function egp(n) { return Number(n || 0).toLocaleString('en-US'); }
  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function validLabel(v) { return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])$/.test(v); }
  function domainInput(raw) {
    return String(raw || '').normalize('NFKC').toLowerCase().trim()
      .replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('.');
  }
  function spellingsOf(raw) {
    var src = domainInput(raw)[0].trim();
    var key = src.replace(TASHKEEL, '').replace(/[أإآٱ]/g, 'ا').replace(/[\s-]+/g, '');
    if (Object.prototype.hasOwnProperty.call(AR_NAMES, key)) return AR_NAMES[key];
    var base = translit(src).replace(/[^a-z0-9-]/g, '');
    if (!validLabel(base)) return [];
    return [base].concat(variantsOf(src, base)).filter(validLabel);
  }
  function asciiDomain(domain) {
    try {
      var ascii = new URL('https://' + domain).hostname;
      return /^[a-z0-9-]{2,63}\.com$/.test(ascii) ? ascii : '';
    } catch (e) { return ''; }
  }
  function idnOf(raw) {
    var label = domainInput(raw)[0].replace(TASHKEEL, '').trim().replace(/\s+/g, '');
    var arabicLetters = /[\u0621-\u063A\u0641-\u064A\u0671\u067E\u0686\u06A4\u06AF]/;
    if (!arabicLetters.test(label) || !/^[\u0621-\u063A\u0641-\u064A\u0671\u067E\u0686\u06A4\u06AF0-9-]+$/.test(label)
        || label.length < 2 || /^-|-$/.test(label)) return null;
    var domain = label + '.' + TLD;
    var ascii = asciiDomain(domain);
    return ascii.indexOf('xn--') === 0 ? { domain: domain, ascii: ascii } : null;
  }
  function hash32(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function domainPrice(domain) {
    var p = priceOf(TLD);
    var ascii = asciiDomain(domain);
    if (!p || !ascii) return null;
    if (typeof p.year1MarkupMin !== 'number' || typeof p.renewMarkupMin !== 'number') {
      if (typeof p.year1 === 'number' && typeof p.renew === 'number') {
        return { tld: TLD, year1: p.year1, renew: p.renew };
      }
      return null;
    }
    var year1Span = p.year1MarkupMax - p.year1MarkupMin + 1;
    var renewSpan = p.renewMarkupMax - p.renewMarkupMin + 1;
    if (year1Span < 1 || renewSpan < 1) return null;
    var year1Markup = p.year1MarkupMin + (hash32(ascii) % year1Span);
    var renewMarkup = p.renewMarkupMin + (hash32(ascii + '|r') % renewSpan);
    return {
      tld: TLD,
      year1: Math.round(p.baseCost + year1Markup),
      renew: Math.round(p.baseCost + renewMarkup)
    };
  }
  function domainHtml(domain) {
    var label = domain.slice(0, -(TLD.length + 1));
    if (/[^\x00-\x7F]/.test(label)) {
      return '<b class="ltr"><bdi dir="rtl">' + esc(label) + '</bdi>.' + TLD + '</b>';
    }
    return '<b class="ltr">' + esc(domain) + '</b>';
  }
  function candidatesOf(spellings, idn) {
    var names = new Set(spellings);
    spellings.forEach(function (name) {
      [name + '-eg', name + 'egypt', name + 'store'].forEach(function (alt) {
        if (validLabel(alt)) names.add(alt);
      });
    });
    var candidates = idn ? [idn] : [];
    Array.from(names).forEach(function (name) {
      var domain = name + '.' + TLD;
      if (!idn || idn.ascii !== domain) candidates.push({ domain: domain, ascii: domain });
    });
    return candidates;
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

  /* سطر «بندوّر على» بيتحدّث وانت بتكتب، قبل فحص التوافر. */
  function showLatin() {
    var box = el('domLatin');
    if (!box) return;
    var raw = String(el('domIn').value || '').trim();
    var spellings = spellingsOf(raw);
    var idn = idnOf(raw);
    if (idn && !domainPrice(idn.domain)) idn = null;
    if (!spellings.length && !idn) { box.style.display = 'none'; box.innerHTML = ''; return; }
    var html = 'بندوّر على: ' + domainHtml(idn ? idn.domain : spellings[0] + '.' + TLD);
    if (spellings.length > 1 && (!LAST || LAST.raw !== raw)) {
      html += ' <span class="domvars">تهجئات تانية:';
      spellings.slice(1).forEach(function (name) {
        html += '<button type="button" class="domvar" data-v="' + esc(name) + '">' + esc(name) + '.com</button>';
      });
      html += '</span>';
    }
    box.innerHTML = html;
    box.style.display = 'block';
    box.querySelectorAll('.domvar').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (BUSY) return;
        el('domIn').value = btn.getAttribute('data-v');
        domSearch();
      });
    });
  }

  function check(candidate) {
    var domain = candidate.ascii;
    var hit = cacheGet(domain);
    if (hit !== null) return Promise.resolve({ domain: candidate.domain, av: hit });
    return rdapCom(domain).then(function (av) {
      return typeof av === 'boolean' ? av : backendCheck(domain);
    }).then(function (av) {
      if (typeof av === 'boolean') cacheSet(domain, av);
      return { domain: candidate.domain, av: typeof av === 'boolean' ? av : null };
    });
  }

  function domSearch() {
    if (BUSY) return;
    var raw = String(el('domIn').value || '').trim();
    var spellings = spellingsOf(raw);
    el('domErr').textContent = '';
    var idn = idnOf(raw);
    if (idn && !domainPrice(idn.domain)) idn = null;
    if (!spellings.length && !idn) {
      showLatin();
      el('domErr').textContent = 'اكتب اسم من حرفين لـ 63 حرف، من غير شرطة في أوله أو آخره.';
      return;
    }
    BUSY = true;
    el('domBtn').disabled = true;
    el('domBtn').textContent = 'بيدوّر…';
    var search = LAST = {
      raw: raw, domain: idn ? idn.domain : spellings[0] + '.' + TLD, checking: true, results: []
    };
    showLatin();
    render();

    Promise.all(candidatesOf(spellings, idn).map(check)).then(function (results) {
      search.results = results;
      search.checking = false;
      BUSY = false;
      el('domBtn').disabled = false;
      el('domBtn').textContent = 'شوف المتاح';
      if (LAST === search) render();
    });
  }

  function freeRow(domain, p) {
    return '<div class="domrow2 free">'
      + '<div class="domname">' + domainHtml(domain) + '<span class="domchip free">متاح</span></div>'
      + '<div class="domprice">أول سنة <b>' + egp(p.year1) + ' ج</b> · التجديد <b>' + egp(p.renew) + ' ج</b></div>'
      + '<button type="button" class="btn btn-main btn-sm dombuy" data-dom="' + esc(domain) + '" aria-label="احجز ' + esc(domain) + '">احجز</button>'
      + '</div>';
  }

  function render() {
    if (!LAST) return;
    var html = '<div class="domhead">نتيجة البحث عن ' + domainHtml(LAST.domain) + '</div>';
    if (LAST.checking) {
      paint(html + '<p class="domwait" role="status">بنتأكد من الاسم وكل الاقتراحات…</p>');
      return;
    }
    var free = LAST.results.filter(function (r) { return r.av === true; });
    var unchecked = LAST.results.some(function (r) { return r.av === null; });
    if (free.length) {
      html += '<p class="domnote">الأسماء المتاحة (' + free.length + ')</p>'
        + '<div class="domlist">' + free.map(function (r) { return freeRow(r.domain, domainPrice(r.domain)); }).join('') + '</div>'
        + '<p class="domnote">السعر لسنة واحدة بالجنيه المصري، والتجديد بعد كده بالسعر المكتوب. الدومين بيتحجز باسمك.</p>';
    } else if (!unchecked) {
      html += '<p class="domnote">ملقيناش اسم متاح من الاقتراحات دي. جرّب اسم تاني.</p>';
    }
    if (unchecked) {
      html += '<p class="domunknown">مش قادرين نتأكد من كل الأسماء دلوقتي. جرّب تاني بعد شوية.</p>';
    }
    paint(html);
    el('domOut').querySelectorAll('.dombuy').forEach(function (btn) {
      btn.addEventListener('click', function () { book(btn.getAttribute('data-dom')); });
    });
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
    var p = domainPrice(domain);
    if (!p) return;
    paint('<div class="domform"><div class="domhead">حجز ' + domainHtml(domain) + '</div>'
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
    var p = domainPrice(domain);
    var ascii = asciiDomain(domain);
    if (!p || !ascii) { err.textContent = 'مش قادرين نأكد بيانات الدومين.'; return; }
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
        price_renew: p.renew,
        // الباك-إند بيحفظ الاسم في domain وبيحفظ صيغة التسجيل في notes.
        notes: ascii !== domain ? 'Punycode: ' + ascii : ''
      })
    }).then(function (r) { return r.json(); }).then(function (out) {
      if (!out || !out.ok) throw new Error('fail');
      paint('<div class="domform"><div class="domdone">تم ✔ حجزك اتسجل باسم ' + esc(name) + ' — ' + domainHtml(domain) + '</div>'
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
    LAST = { raw: nm, domain: d, checking: false, results: [{ domain: d, av: true }] };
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
