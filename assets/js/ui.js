/* =========================================================
 * ÖDEME MERKEZİ - ui.js
 * Navigasyon, modal altyapısı, onay kutuları, toast,
 * form doğrulama yardımcıları, kurulum sihirbazı.
 * ========================================================= */
'use strict';
OM.ui = (function () {

  /* ---------- Navigasyon ---------- */
  var views = {};   // name -> {render(), onEnter()}
  var current = 'dashboard';

  function register(name, mod) { views[name] = mod; }

  function go(name, params) {
    if (!views[name]) name = 'dashboard';
    current = name;
    OM.qsa('.view').forEach(function (v) { v.classList.remove('active'); });
    var el = document.getElementById('view-' + name);
    if (el) el.classList.add('active');
    OM.qsa('.nav button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
    document.getElementById('sidebar').classList.remove('open');
    window.scrollTo(0, 0);
    try { localStorage.setItem('om_last_view', name); } catch (e) {}
    if (views[name] && views[name].render) Promise.resolve(views[name].render(params || {}))
      .catch(function (e) { console.error(e); OM.toast('Sayfa yüklenirken hata: ' + e.message, 'err'); });
  }
  function refresh() {
    if (views[current] && views[current].render) Promise.resolve(views[current].render({ silent: true }))
      .catch(function (e) { console.error(e); });
  }
  function getCurrent() { return current; }

  /* ---------- Toast ---------- */
  function toast(msg, kind, ms) {
    var area = document.getElementById('toast-area');
    if (!area) return;
    var t = OM.el('div', { class: 'toast ' + (kind || '') }, OM.esc(msg));
    area.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3500);
  }

  /* ---------- Modal ---------- */
  // openModal({title, body(node|html), foot(node), wide, narrow, onClose})
  function openModal(opts) {
    var back = document.getElementById('modal-backdrop');
    back.innerHTML = '';
    var m = OM.el('div', { class: 'modal' + (opts.wide ? ' wide' : '') + (opts.narrow ? ' narrow' : '') });
    var head = OM.el('div', { class: 'modal-head' });
    head.appendChild(OM.el('h3', {}, OM.esc(opts.title || '')));
    var x = OM.el('button', { class: 'x', type: 'button' }, '&times;');
    x.onclick = close;
    head.appendChild(x);
    var body = OM.el('div', { class: 'modal-body' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    m.appendChild(head); m.appendChild(body);
    if (opts.foot) {
      var foot = OM.el('div', { class: 'modal-foot' });
      if (typeof opts.foot === 'string') foot.innerHTML = opts.foot;
      else foot.appendChild(opts.foot);
      m.appendChild(foot);
    }
    back.appendChild(m);
    back.classList.add('open');
    back._onClose = opts.onClose || null;
    var focusable = m.querySelector('input,select,textarea,button.primary');
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
    return { modal: m, body: body, close: close };

    function close() {
      back.classList.remove('open');
      back.innerHTML = '';
      if (back._onClose) { var f = back._onClose; back._onClose = null; f(); }
    }
  }
  function closeModal() {
    var back = document.getElementById('modal-backdrop');
    back.classList.remove('open'); back.innerHTML = '';
  }

  /* ---------- Onay / prompt ---------- */
  function confirmBox(title, message, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var body = OM.el('div', {}, '<p style="margin:0 0 4px">' + OM.esc(message) + '</p>' +
        (opts.detail ? '<p class="muted small" style="margin:6px 0 0">' + OM.esc(opts.detail) + '</p>' : ''));
      var foot = OM.el('div');
      var cancel = OM.el('button', { class: 'btn', type: 'button' }, 'Vazgeç');
      var ok = OM.el('button', { class: 'btn ' + (opts.danger ? 'danger primary' : 'primary'), type: 'button' },
        opts.okText || 'Evet');
      cancel.onclick = function () { closeModal(); resolve(false); };
      ok.onclick = function () { closeModal(); resolve(true); };
      foot.appendChild(cancel); foot.appendChild(ok);
      openModal({ title: title, body: body, foot: foot, narrow: true, onClose: function () { resolve(false); } });
    });
  }

  function promptBox(title, label, defVal, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var body = OM.el('div');
      var f = field({ key: 'v', label: label, type: opts.type || 'text', value: defVal, required: true });
      body.appendChild(f.wrap);
      var foot = OM.el('div');
      var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
      var ok = OM.el('button', { class: 'btn primary' }, 'Tamam');
      cancel.onclick = function () { closeModal(); resolve(null); };
      ok.onclick = function () {
        var v = f.input.value;
        if (opts.type === 'number') v = OM.parseAmountToKurus(v);
        closeModal(); resolve(v);
      };
      foot.appendChild(cancel); foot.appendChild(ok);
      openModal({ title: title, body: body, foot: foot, narrow: true, onClose: function () { resolve(null); } });
    });
  }

  /* ---------- Form alanı üretici ---------- */
  /* spec: {key,label,type,value,options,required,hint,step,min,max,placeholder,col:'full'} */
  function field(spec) {
    var wrap = OM.el('div', { class: 'field' + (spec.col === 'full' ? ' full' : '') });
    var id = 'f_' + spec.key + '_' + Math.random().toString(36).slice(2, 7);
    var lbl = OM.el('label', { for: id }, OM.esc(spec.label || '') + (spec.required ? ' <span class="req">*</span>' : ''));
    wrap.appendChild(lbl);
    var input;
    if (spec.type === 'select') {
      input = OM.el('select');
      (spec.options || []).forEach(function (o) {
        var val = (typeof o === 'object') ? o.value : o;
        var lab = (typeof o === 'object') ? o.label : o;
        var op = OM.el('option', { value: val }, OM.esc(lab));
        if (String(val) === String(spec.value)) op.selected = true;
        input.appendChild(op);
      });
    } else if (spec.type === 'textarea') {
      input = OM.el('textarea');
      input.rows = spec.rows || 3;
      input.value = spec.value || '';
    } else {
      input = OM.el('input');
      input.type = (spec.type === 'number') ? 'text' : (spec.type || 'text');
      if (spec.type === 'number') input.inputMode = 'decimal';
      if (spec.type === 'date') input.type = 'date';
      if (spec.type === 'checkbox') { input.type = 'checkbox'; }
      if (spec.type === 'month') input.type = 'month';
      input.value = (spec.value === undefined || spec.value === null) ? '' : spec.value;
      if (spec.placeholder) input.placeholder = spec.placeholder;
      if (spec.min !== undefined) input.min = spec.min;
      if (spec.max !== undefined) input.max = spec.max;
    }
    input.id = id;
    if (spec.disabled) input.disabled = true;
    wrap.appendChild(input);
    if (spec.hint) wrap.appendChild(OM.el('div', { class: 'hint' }, OM.esc(spec.hint)));
    wrap.appendChild(OM.el('div', { class: 'err-msg' }, spec.errText || 'Bu alan zorunludur / geçersiz değer.'));
    return {
      wrap: wrap, input: input, key: spec.key, spec: spec,
      getValue: function () {
        if (spec.type === 'checkbox') return input.checked;
        var v = input.value.trim();
        if (spec.type === 'number') return OM.parseAmountToKurus(v);
        return v;
      },
      setError: function (msg) {
        wrap.classList.add('has-error');
        input.classList.add('invalid');
        if (msg) wrap.querySelector('.err-msg').textContent = msg;
      },
      clearError: function () { wrap.classList.remove('has-error'); input.classList.remove('invalid'); }
    };
  }

  /**
   * Form yardımcı: alan dizisinden değer toplar + doğrular.
   * Hatalıysa {ok:false}, doğruysa {ok:true, values:{}}
   */
  function collect(fields) {
    var ok = true, values = {};
    fields.forEach(function (f) {
      f.clearError();
      var v = f.getValue();
      if (f.spec.required && (v === '' || v === null || v === undefined)) {
        f.setError('Bu alan zorunludur.'); ok = false; return;
      }
      if (f.spec.type === 'number' && f.spec.required === false && f.input.value.trim() === '') v = null;
      if (f.spec.type === 'date' && v && !OM.isValidDateStr(v)) {
        f.setError('Geçerli bir tarih giriniz.'); ok = false; return;
      }
      if (f.spec.validate) {
        var msg = f.spec.validate(v, values);
        if (msg) { f.setError(msg); ok = false; return; }
      }
      values[f.key] = v;
    });
    return { ok: ok, values: values };
  }

  /* ---------- Tema ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var b = document.getElementById('theme-toggle');
    if (b) b.textContent = t === 'dark' ? '☀️' : '🌙';
  }
  function toggleTheme() {
    var s = OM.settings.all();
    var next = s.theme === 'dark' ? 'light' : 'dark';
    OM.settings.set({ theme: next });
    applyTheme(next);
  }

  /* ---------- Kurulum sihirbazı ---------- */
  function showWizard() {
    var step = 0;
    var data = {
      currency: 'TRY',
      dateFormat: 'DD.MM.YYYY',
      theme: 'dark',
      remEnabled: true, remDays: '7, 3, 1', remDayOf: true, browserNotif: false
    };
    var back = document.getElementById('modal-backdrop');

    function renderStep() {
      back.innerHTML = '';
      var m = OM.el('div', { class: 'modal' });
      var steps = OM.el('div', { class: 'wizard-steps' });
      for (var i = 0; i < 3; i++) steps.appendChild(OM.el('span', { class: i <= step ? 'done' : '' }));
      m.appendChild(OM.el('div', { class: 'modal-head' }, '<h3>Kurulum Sihirbazı — Adım ' + (step + 1) + '/3</h3>'));
      m.appendChild(steps);
      var body = OM.el('div', { class: 'modal-body' });
      var foot = OM.el('div', { class: 'modal-foot' });
      var next = OM.el('button', { class: 'btn primary' }, step === 2 ? 'Kurulumu Bitir' : 'İleri ›');
      var backB = OM.el('button', { class: 'btn', style: step ? '' : 'display:none' }, '‹ Geri');
      backB.onclick = function () { step--; renderStep(); };
      next.onclick = function () {
        if (!readStep()) return;
        if (step < 2) { step++; renderStep(); }
        else finish();
      };
      foot.appendChild(backB); foot.appendChild(next);

      if (step === 0) {
        body.innerHTML = '<p class="muted">Para birimi ve tarih biçimi seçimi. Tüm tutarlar Türk lirası (₺) olarak gösterilir.</p>';
        var g = OM.el('div', { class: 'form-grid' });
        var fCur = field({ key: 'cur', label: 'Para birimi', type: 'select', options: [{ value: 'TRY', label: 'Türk Lirası (₺) — önerilen' }], value: data.currency });
        var fFmt = field({ key: 'fmt', label: 'Tarih biçimi', type: 'select', options: [{ value: 'DD.MM.YYYY', label: 'GG.AA.YYYY (15.12.2026)' }, { value: 'YYYY-MM-DD', label: 'YYYY-AA-GG' }], value: data.dateFormat });
        var fThm = field({ key: 'thm', label: 'Tema', type: 'select', options: [{ value: 'dark', label: 'Koyu' }, { value: 'light', label: 'Açık' }], value: data.theme });
        g.appendChild(fCur.wrap); g.appendChild(fFmt.wrap); g.appendChild(fThm.wrap);
        body.appendChild(g);
        readStep = function () { data.currency = fCur.getValue(); data.dateFormat = fFmt.getValue(); data.theme = fThm.getValue(); return true; };
      } else if (step === 1) {
        body.innerHTML = '<p class="muted">Hatırlatma tercihleri. Örnek: son ödeme 15 Aralık ise 8, 12 ve 14 Aralıkta hatırlatılır.</p>';
        var g2 = OM.el('div', { class: 'form-grid' });
        var fEn = field({ key: 'en', label: 'Hatırlatmalar aktif', type: 'checkbox', value: data.remEnabled ? 'on' : '' });
        fEn.input.checked = data.remEnabled;
        var fDays = field({ key: 'days', label: 'Kaç gün önce hatırlatılsın? (virgülle)', value: data.remDays, col: 'full', hint: 'Örn: 7, 3, 1 — ödenmeyen kayıt gecikince 1 ve 3 gün sonra ayrıca uyarırsınız.' });
        var fDO = field({ key: 'do', label: 'Ödeme gününde hatırlat', type: 'checkbox' });
        fDO.input.checked = data.remDayOf;
        var fBN = field({ key: 'bn', label: 'Tarayıcı bildirimlerine izin ver (isteğe bağlı)', type: 'checkbox', hint: 'Tarayıcı kapalıyken bildirim gönderilemez; ayrıntı README dosyasında.' });
        fBN.input.checked = data.browserNotif;
        g2.appendChild(fEn.wrap); g2.appendChild(fDO.wrap); g2.appendChild(fDays.wrap); g2.appendChild(fBN.wrap);
        body.appendChild(g2);
        readStep = function () {
          data.remEnabled = fEn.getValue(); data.remDayOf = fDO.getValue(); data.browserNotif = fBN.getValue();
          data.remDays = fDays.getValue();
          return true;
        };
      } else {
        body.innerHTML =
          '<p class="muted">Son adım: verileriniz bu bilgisayarda tarayıcının IndexedDB veritabanında saklanır; ' +
          'internet gerekmez. Yedek almayı ilk hafta içinde yapmanız önerilir.</p>' +
          '<div class="panel"><b>Yedekleme konumu</b><p class="small muted">Dışa aktarma dosyaları <code>exports\\</code> ve ' +
          '<code>backups\\</code> klasörlerine indirilir. İsterseniz USB belleğe de kopyalayabilirsiniz.</p></div>';
        readStep = function () { return true; };
      }
      m.appendChild(body); m.appendChild(foot);
      back.appendChild(m);
      back.classList.add('open');
    }
    var readStep = function () { return true; };

    function finish() {
      var remDays = (data.remDays || '7,3,1').split(',')
        .map(function (x) { return parseInt(x.trim(), 10); })
        .filter(function (x) { return x > 0 && x <= 60; });
      OM.settings.set({
        firstRun: true, theme: data.theme, dateFormat: data.dateFormat,
        reminders: { enabled: data.remEnabled, daysBefore: remDays.length ? remDays : [7, 3, 1], dayOf: data.remDayOf, afterOverdue: [1, 3] }
      });
      applyTheme(data.theme);
      closeModal();
      if (data.browserNotif) {
        OM.notify.requestBrowserPermission(function (p) {
          if (p !== 'granted') toast('Tarayıcı bildirimi izni verilmedi; uygulama içi uyarılar çalışmaya devam eder.', 'warn', 6000);
        });
      }
      toast('Kurulum tamamlandı. İyi çalışmalar!', 'ok', 5000);
      OM.events.emit('data-changed');
    }

    renderStep();
  }

  /* ---------- Tarih biçimine göre gösterim ---------- */
  function fmtDate(s) {
    var st = OM.settings.all();
    if (st.dateFormat === 'YYYY-MM-DD') return s || '—';
    return OM.formatDateShort(s);
  }

  return {
    register: register, go: go, refresh: refresh, getCurrent: getCurrent,
    toast: toast, openModal: openModal, closeModal: closeModal,
    confirm: confirmBox, prompt: promptBox, field: field, collect: collect,
    applyTheme: applyTheme, toggleTheme: toggleTheme, showWizard: showWizard, fmtDate: fmtDate
  };
})();
OM.toast = OM.ui.toast;
