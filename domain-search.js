/* =========================================================
   بحث الدومين — amrgta.tech
   التوفر من أكشن domain_check في الباك-إند (بيكلم RDAP الرسمي ويعمل كاش).
   الطلب بيروح للباك-إند بتاع الموقع (Apps Script) ويظهر في لوحة الأدمن.
   مفيش أي مفتاح سري هنا.
   ========================================================= */
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbzxo3ajGUyGtGFO9TR6gz5CafcETTKK5xdK9xJjjJlX1yCCJ1fAl9bpLwFfz_gVFR3s7g/exec';
  var PRICES = window.DOMAIN_PRICES || [];
  var LAST = null;      // آخر نتيجة بحث
  var BUSY = false;

  function priceOf(tld) {
    for (var i = 0; i < PRICES.length; i++) if (PRICES[i].tld === tld) return PRICES[i];
    return null;
  }
  function egp(n) { return Number(n || 0).toLocaleString('en-US'); }
  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function clean(v) {
    return String(v || '').toLowerCase().trim()
      .replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('.')[0]
      .replace(/[^a-z0-9-]/g, '');
  }
  function el(id) { return document.getElementById(id); }

  function paint(html) { el('domOut').innerHTML = html; }

  function domSearch() {
    if (BUSY) return;
    var name = clean(el('domIn').value);
    el('domErr').textContent = '';
    if (name.length < 2) { el('domErr').textContent = 'اكتب اسم من حرفين على الأقل (حروف إنجليزي وأرقام).'; return; }
    var tlds = PRICES.map(function (p) { return p.tld; });
    BUSY = true;
    el('domBtn').disabled = true;
    el('domBtn').textContent = 'بيدوّر…';
    paint('<div class="domwait">بنسأل السجل الرسمي على ' + esc(name) + '…</div>');
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'domain_check', name: name, tlds: tlds })
    })
      .then(function (r) { return r.json(); })
      .then(function (out) {
        if (!out || !out.ok || !out.results) throw new Error('bad');
        LAST = { name: name, results: out.results };
        render();
      })
      .catch(function () {
        paint('<div class="domwait">مش قادر أتأكد من التوفر دلوقتي. جرّب تاني بعد شوية.</div>');
      })
      .then(function () {
        BUSY = false;
        el('domBtn').disabled = false;
        el('domBtn').textContent = 'شوف المتاح';
      });
  }

  function render() {
    if (!LAST) return;
    var rows = LAST.results.map(function (r) {
      var p = priceOf(r.tld) || { year1: 0, renew: 0 };
      var state, cls;
      if (r.available === true) { state = 'متاح'; cls = 'free'; }
      else if (r.available === false) { state = 'محجوز'; cls = 'taken'; }
      else { state = 'مش معروف'; cls = 'unknown'; }
      var action = r.available === true
        ? '<button class="btn btn-main btn-sm dombuy" data-dom="' + esc(r.domain) + '" data-tld="' + esc(r.tld) + '">اطلب</button>'
        : '';
      return '<div class="domrow2 ' + cls + '">'
        + '<div class="domname"><b>' + esc(r.domain) + '</b><span class="domchip ' + cls + '">' + state + '</span></div>'
        + '<div class="domprice">' + (p.year1 ? 'أول سنة <b>' + egp(p.year1) + ' ج</b> · التجديد <b>' + egp(p.renew) + ' ج</b>' : 'السعر عند الطلب') + '</div>'
        + action + '</div>';
    }).join('');
    paint('<div class="domhead">نتيجة البحث عن <b>' + esc(LAST.name) + '</b></div><div class="domlist">' + rows + '</div>'
      + '<p class="domnote">الأسعار لسنة واحدة بالجنيه المصري، والتجديد بعد كده بالسعر المكتوب. الدومين بيتحجز باسمك.</p>');
    var btns = document.querySelectorAll('.dombuy');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        openOrder(this.getAttribute('data-dom'), this.getAttribute('data-tld'));
      });
    }
  }

  function openOrder(domain, tld) {
    var p = priceOf(tld) || { year1: 0, renew: 0 };
    paint('<div class="domform"><div class="domhead">طلب دومين <b>' + esc(domain) + '</b></div>'
      + '<div class="domprice">أول سنة <b>' + egp(p.year1) + ' ج</b> · التجديد <b>' + egp(p.renew) + ' ج</b> · مدة سنة واحدة</div>'
      + '<label class="domlab">اسمك<input class="input" id="domName" autocomplete="name" placeholder="اسمك"></label>'
      + '<label class="domlab">رقم الموبايل<input class="input" id="domPhone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="01xxxxxxxxx"></label>'
      + '<p class="err" id="domOrderErr"></p>'
      + '<div class="domacts"><button class="btn btn-main" id="domSend">أكد الطلب</button>'
      + '<button class="btn btn-line" id="domBack">رجوع</button></div></div>');
    el('domBack').addEventListener('click', render);
    el('domSend').addEventListener('click', function () { sendOrder(domain, tld, p); });
  }

  function sendOrder(domain, tld, p) {
    var name = String(el('domName').value || '').trim();
    var phone = String(el('domPhone').value || '').replace(/[^0-9]/g, '');
    var err = el('domOrderErr');
    err.textContent = '';
    if (name.length < 2) { err.textContent = 'اكتب اسمك.'; return; }
    if (phone.length < 10) { err.textContent = 'اكتب رقم موبايل صح.'; return; }
    var btn = el('domSend');
    btn.disabled = true;
    btn.textContent = 'بيبعت…';
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'domain_order',
        name: name,
        phone: phone,
        domain: domain,
        tld: tld,
        price_year1: p.year1,
        price_renew: p.renew
      })
    }).then(function (r) { return r.json(); }).then(function (out) {
      if (!out || !out.ok) throw new Error('fail');
      paint('<div class="domform"><div class="domdone">تم ✔ طلبك اتسجل باسم ' + esc(name) + ' — ' + esc(domain) + '</div>'
        + '<p class="domnote">هيوصلك تأكيد من عمرو على نفس الرقم، والدومين هيتحجز باسمك بعد الدفع.</p></div>');
      LAST = null;
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'أكد الطلب';
      err.textContent = 'مش قادر أبعت الطلب دلوقتي. جرّب تاني أو كلمني على واتساب.';
    });
  }

  window.domSearch = domSearch;

  document.addEventListener('DOMContentLoaded', function () {
    var inp = el('domIn');
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') domSearch(); });
  });
})();
