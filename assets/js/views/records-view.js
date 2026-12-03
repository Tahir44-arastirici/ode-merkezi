/* =========================================================
 * ÖDEME MERKEZİ - views/records-view.js
 * Faturalar, Vergiler ve Rutin Ödemeler için ortak liste/
 * form motoru + "＋ Yeni Ödeme Ekle" diyalogu + MTV tarzı
 * taksit asistanı.
 * ========================================================= */
'use strict';
OM.recordForm = function (kind, rec, opts) {
  opts = opts || {};
  rec = rec || {};
  var isEdit = !!rec.id;
  var cats = kind === 'bill' ? OM.logic.BILL_CATEGORIES
    : kind === 'tax' ? OM.logic.TAX_CATEGORIES
    : OM.logic.ROUTINE_CATEGORIES;

  var titleMap = {
    bill: 'Fatura', tax: 'Vergi / Resmi Ödeme', routine: 'Rutin Ödeme'
  };
  var fields = [];
  var recKind = kind;

  fields.push(OM.ui.field({ key: 'name', label: titleMap[kind] + ' adı', required: true, value: rec.name, col: 'full', placeholder: kind === 'bill' ? 'Örn: Elektrik Faturası' : kind === 'tax' ? 'Örn: MTV 2026 1. Taksit' : 'Örn: Netflix' }));
  fields.push(OM.ui.field({ key: 'category', label: 'Kategori', type: 'select', required: true, value: rec.category || cats[0], options: cats }));
  fields.push(OM.ui.field({ key: 'institution', label: 'Kurum / Şirket', value: rec.institution, placeholder: 'Örn: Enerjisa' }));
  if (kind === 'bill') {
    fields.push(OM.ui.field({ key: 'accountNo', label: 'Abone numarası (isteğe bağlı)', value: rec.accountNo || '' }));
  }
  fields.push(OM.ui.field({
    key: 'amount',
    label: kind === 'bill' ? 'Fatura tutarı (₺) — boş bırakılabilir, aylar değişebilir' : 'Ödenecek tutar (₺)',
    type: 'number', required: kind !== 'bill', value: OM.kurusToInput(rec.amount),
    hint: kind === 'bill' ? 'Tutarı sonra ekstre/detay ekranından da girebilirsiniz.' : '',
    validate: function (v) { if (v !== null && v < 0) return 'Tutar negatif olamaz.'; return null; }
  }));

  if (kind === 'tax') {
    fields.push(OM.ui.field({ key: 'periodLabel', label: 'Vergi dönemi', value: rec.periodLabel || '', placeholder: 'Örn: 2026 / 1. Taksit (Ocak)' }));
    fields.push(OM.ui.field({ key: 'installmentNo', label: 'Taksit no', value: rec.installmentNo || '' }));
    fields.push(OM.ui.field({ key: 'installmentCount', label: 'Toplam taksit', value: rec.installmentCount || '' }));
  } else {
    fields.push(OM.ui.field({ key: 'periodLabel', label: kind === 'bill' ? 'Fatura dönemi' : 'Dönem etiketi (isteğe bağlı)', value: rec.periodLabel || '', placeholder: 'Örn: Kasım 2026' }));
  }

  if (kind === 'routine') {
    fields.push(OM.ui.field({ key: 'startDate', label: 'Başlangıç tarihi', type: 'date', required: true, value: rec.recurrence ? rec.recurrence.startDate : (rec.dueDate || OM.todayStr()) }));
    var freqOpts = Object.keys(OM.logic.FREQS).map(function (k) { return { value: k, label: OM.logic.FREQS[k].label }; });
    freqOpts.push({ value: 'custom', label: 'Özel aralık (n günde bir)' });
    fields.push(OM.ui.field({
      key: 'freq', label: 'Tekrarlama sıklığı', type: 'select', required: true,
      value: rec.recurrence ? rec.recurrence.freq : 'monthly', options: freqOpts
    }));
    fields.push(OM.ui.field({
      key: 'intervalDays', label: 'Özel aralık: kaç günde bir?', type: 'number',
      value: rec.recurrence && rec.recurrence.intervalDays ? rec.recurrence.intervalDays : '',
      validate: function (v, vals) {
        if (vals.freq === 'custom' && !(v >= 1)) return 'Özel aralık için gün sayısı girin (örn 10).';
        return null;
      }
    }));
    fields.push(OM.ui.field({ key: 'endDate', label: 'Bitiş tarihi (isteğe bağlı — otomatik tekrarı bitirir)', type: 'date', value: rec.recurrence ? rec.recurrence.endDate || '' : '' }));
  } else {
    fields.push(OM.ui.field({ key: 'dueDate', label: 'Son ödeme tarihi', type: 'date', required: true, value: rec.dueDate || '' }));
    // Faturalarda aylık tekrar seçeneği
    if (kind === 'bill') {
      fields.push(OM.ui.field({
        key: 'recurring', label: 'Her ay otomatik tekrarlasın', type: 'checkbox'
      }));
      fields[fields.length - 1].input.checked = !!rec.recurrence;
    }
  }

  fields.push(OM.ui.field({
    key: 'remDays', label: 'Özel hatırlatma günleri (boş = varsayılan)', value: rec.reminders ? (rec.reminders.daysBefore || []).join(', ') : '',
    hint: 'Örn: "14, 3" → 14 ve 3 gün önce hatırlat. Ödeme günü ve gecikme uyarıları her zaman aktiftir.'
  }));
  fields.push(OM.ui.field({ key: 'note', label: 'Açıklama', type: 'textarea', col: 'full', value: rec.note || '' }));

  var body = OM.el('div');
  var g = OM.el('div', { class: 'form-grid' });
  fields.forEach(function (f) { g.appendChild(f.wrap); });
  body.appendChild(g);
  if (kind === 'routine') {
    body.appendChild(OM.el('div', { class: 'hint', style: 'margin-top:10px' },
      '💡 Rutin ödeme bir ŞABLONDUR: seçtiğiniz sıklıkla gelecek 60 günün örnek kayıtları otomatik üretilir. Her örnek bağımsız ödenir/ödenmez.'));
  }
  if (kind === 'bill') {
    body.appendChild(OM.el('div', { class: 'hint', style: 'margin-top:10px' },
      '💡 Elektrik gibi değişken tutarlı faturalarda tutarı her dönem güncelleyin; geçmiş aylar arşiv olarak korunur.'));
  }

  var foot = OM.el('div');
  if (isEdit) {
    var del = OM.el('button', { class: 'btn danger' }, '🗑 Sil');
    del.onclick = function () {
      OM.ui.confirm('Kaydı Sil', 'Kayıt ve ilişkili ödeme kayıtları silinecek. Emin misiniz?', { danger: true, okText: 'Evet, sil' })
        .then(function (yes) {
          if (!yes) return;
          return OM.logic.deleteRecord(rec.id).then(function () {
            OM.ui.closeModal(); OM.toast('Kayıt silindi.', 'ok');
            if (opts.onSaved) opts.onSaved();
          });
        });
    };
    foot.appendChild(del);
  }
  foot.appendChild(OM.el('span', { style: 'flex:1' }));
  var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
  cancel.onclick = function () { OM.ui.closeModal(); };
  var ok = OM.el('button', { class: 'btn primary' }, 'Kaydet');
  ok.onclick = function () {
    var c = OM.ui.collect(fields);
    if (!c.ok) return;
    var v = c.values;
    var obj = Object.assign({}, rec, {
      kind: recKind,
      name: v.name, category: v.category, institution: v.institution || '',
      accountNo: v.accountNo || '', amount: v.amount,
      periodLabel: v.periodLabel || '', note: v.note || ''
    });
    delete obj.installmentNo; delete obj.installmentCount;
    if (kind === 'tax') { obj.installmentNo = v.installmentNo; obj.installmentCount = v.installmentCount; }
    if (v.remDays && String(v.remDays).trim()) {
      var days = String(v.remDays).split(',').map(function (x) { return parseInt(x.trim(), 10); }).filter(function (x) { return x > 0 && x <= 365; });
      var base = OM.settings.all().reminders;
      obj.reminders = { enabled: true, daysBefore: days, dayOf: base.dayOf, afterOverdue: base.afterOverdue };
    } else {
      obj.reminders = null;
    }

    var saveP;
    if (kind === 'routine') {
      obj.recurrence = {
        freq: v.freq, intervalDays: v.intervalDays || 0,
        startDate: v.startDate, endDate: v.endDate || null, enabled: true
      };
      obj.dueDate = v.startDate;
      obj.status = rec.status || 'open';
      saveP = OM.logic.saveRecord(obj);
    } else if (kind === 'bill' && v.recurring) {
      obj.recurrence = { freq: 'monthly', startDate: v.dueDate, endDate: null, enabled: true };
      obj.status = 'open';
      saveP = OM.logic.saveRecord(obj);
    } else {
      obj.dueDate = v.dueDate;
      delete obj.recurrence;
      // parentId/occurrence KORUNUR: tekrarlayan faturanın tek bir örneği
      // düzenleniyorsa şablonla bağı kalmalı (aynı aya yeniden örnek üretilmesin).
      saveP = OM.logic.saveRecord(obj);
    }
    saveP.then(function () {
      OM.ui.closeModal();
      OM.toast(titleMap[kind] + ' kaydedildi.', 'ok');
      OM.notify.check();
      if (opts.onSaved) opts.onSaved();
    }).catch(function (e) { OM.toast('Kaydedilemedi: ' + e.message, 'err', 6000); });
  };
  foot.appendChild(cancel); foot.appendChild(ok);
  OM.ui.openModal({
    title: (isEdit ? '✎ Düzenle: ' : '＋ Yeni ') + titleMap[kind],
    body: body, foot: foot, wide: true
  });
};

/* ================= ORTAK LİSTE MOTORU ================= */
function makeRecordView(kind, cfg) {
  var state = { status: 'active', range: 'all', q: '' };

  function matches(o) {
    if (state.q) {
      var q = state.q.toLocaleLowerCase('tr');
      var hay = (o.name + ' ' + (o.institution || '') + ' ' + (o.category || '')).toLocaleLowerCase('tr');
      if (hay.indexOf(q) === -1) return false;
    }
    if (state.status === 'active' && ['paid', 'cancelled'].indexOf(o.status) > -1) return false;
    if (state.status === 'paid' && o.status !== 'paid') return false;
    if (state.status === 'unpaid' && ['paid'].indexOf(o.status) > -1) return false;
    if (state.status === 'overdue' && o.status !== 'overdue') return false;
    if (state.status === 'soon' && ['today', 'soon', 'upcoming'].indexOf(o.status) === -1) return false;
    if (state.status === 'cancelled' && o.status !== 'cancelled') return false;
    if (state.range !== 'all') {
      var t = OM.todayStr();
      var d = OM.diffDays(t, o.dueDate);
      if (state.range === 'thismonth' && (o.dueDate || '').slice(0, 7) !== t.slice(0, 7)) return false;
      if (state.range === 'nextmonth') {
        var nd = new Date(); nd.setDate(1); nd.setMonth(nd.getMonth() + 1);
        var nk = nd.getFullYear() + '-' + OM.pad2(nd.getMonth() + 1);
        if ((o.dueDate || '').slice(0, 7) !== nk) return false;
      }
      if (state.range === 'past' && !(d < 0)) return false;
    }
    return true;
  }

  function render() {
    var view = document.getElementById('view-' + cfg.viewName);
    view.innerHTML = '';
    var head = OM.el('div', { class: 'panel-head' });
    head.innerHTML = '<h3 style="margin:0;flex:1;font-size:18px">' + cfg.title + '</h3>';
    if (cfg.assistant) {
      var asst = OM.el('button', { class: 'btn' }, cfg.assistant.label);
      asst.onclick = cfg.assistant.fn;
      head.appendChild(asst);
    }
    var add = OM.el('button', { class: 'btn primary' }, '＋ Yeni Kayıt');
    add.onclick = function () { OM.recordForm(kind, null, { onSaved: function () { render(); } }); };
    head.appendChild(add);
    var hp = OM.el('div', { class: 'panel' }); hp.appendChild(head); view.appendChild(hp);

    // Filtreler
    var fbar = OM.el('div', { class: 'filters' });
    var q = OM.el('input'); q.type = 'search'; q.placeholder = '🔍 Ad / kurum / kategori ara'; q.value = state.q;
    q.oninput = function () { state.q = q.value; fill(); };
    var selSt = OM.el('select');
    [['active', 'Aktif (ödenmemiş + bekleyen)'], ['soon', 'Yaklaşanlar'], ['overdue', 'Gecikenler'],
     ['paid', 'Ödenenler'], ['cancelled', 'İptal edilenler'], ['all', 'Tümü']]
      .forEach(function (o) {
        var op = OM.el('option', { value: o[0] }, o[1]);
        if (state.status === o[0]) op.selected = true;
        selSt.appendChild(op);
      });
    selSt.onchange = function () { state.status = selSt.value; fill(); };
    var selR = OM.el('select');
    [['all', 'Tüm tarihler'], ['thismonth', 'Bu ay'], ['nextmonth', 'Gelecek ay'], ['past', 'Geçmiş']]
      .forEach(function (o) {
        var op = OM.el('option', { value: o[0] }, o[1]);
        if (state.range === o[0]) op.selected = true;
        selR.appendChild(op);
      });
    selR.onchange = function () { state.range = selR.value; fill(); };
    fbar.appendChild(OM.el('div', { class: 'field', style: 'flex:1;min-width:220px' }, '<label>Arama</label>'));
    fbar.lastChild.appendChild(q);
    fbar.appendChild(OM.el('div', { class: 'field' }, '<label>Durum</label>')).appendChild(selSt);
    fbar.appendChild(OM.el('div', { class: 'field' }, '<label>Tarih aralığı</label>')).appendChild(selR);
    view.appendChild(fbar);

    var tblPanel = OM.el('div', { class: 'panel' });
    var tblId = cfg.viewName + '-tbl';
    tblPanel.innerHTML = '<div class="table-wrap" id="' + tblId + '"></div>';
    view.appendChild(tblPanel);

    // Tekrarlayan şablonlar (rutin ve tekrarlayan faturalar)
    var tplPanel = OM.el('div', { class: 'panel', id: cfg.viewName + '-tpl' });
    view.appendChild(tplPanel);

    fill();
  }

  function fill() {
    var today = OM.todayStr();
    OM.logic.allObligations(today).then(function (obs) {
      var mine = obs.filter(function (o) { return o.type === kind && !o.raw.recurrence; })
        .filter(matches)
        .sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });

      var wrap = document.getElementById(cfg.viewName + '-tbl');
      wrap.innerHTML = '';
      var tbl = OM.el('table', { class: 'data' });
      tbl.innerHTML = '<thead><tr><th>Ad</th><th>Kategori</th><th>Kurum</th><th>Tarih</th>' +
        '<th class="num">Tutar</th><th class="num">Kalan</th><th>Durum</th><th></th></tr></thead>';
      var tb = OM.el('tbody');
      if (!mine.length) {
        wrap.appendChild(OM.el('div', { class: 'empty' }, 'Filtrelere uyan kayıt yok.'));
      }
      mine.forEach(function (o) {
        var r = o.raw;
        var meta = OM.STATUS_META[o.status];
        var tr = OM.el('tr', { class: 'row-click' });
        var label = OM.esc(o.name) + (r.periodLabel ? ' <span class="muted small">' + OM.esc(r.periodLabel) + '</span>' : '');
        tr.innerHTML =
          '<td>' + label + '</td><td class="small">' + OM.esc(o.category) + '</td>' +
          '<td class="small">' + OM.esc(o.institution || '—') + '</td>' +
          '<td style="white-space:nowrap">' + OM.ui.fmtDate(o.dueDate) +
          '<div class="muted small">' + OM.relativeDueText(o.dueDate, today) + '</div></td>' +
          '<td class="num">' + OM.formatKurus(o.amount) + '</td>' +
          '<td class="num"><b>' + OM.formatKurus(o.payable) + '</b></td>' +
          '<td><span class="badge ' + meta.cls + '">' + meta.label + '</span></td>';
        var td = OM.el('td', { class: 'row-actions' });
        if (o.payable > 0 && o.status !== 'cancelled') {
          var pb = OM.el('button', { class: 'btn sm primary' }, 'Öde');
          pb.onclick = function (ev) {
            ev.stopPropagation();
            OM.payDialog.openPayment({ type: 'record', id: r.id }, { name: r.name, remaining: o.payable }, fill);
          };
          td.appendChild(pb);
        }
        var eb = OM.el('button', { class: 'btn sm' }, '✎');
        eb.title = 'Düzenle / detay';
        eb.onclick = function (ev) { ev.stopPropagation(); OM.payDialog.recordDetail(r.id, fill); };
        td.appendChild(eb);
        tr.appendChild(td);
        tr.onclick = function () { OM.payDialog.recordDetail(r.id, fill); };
        tb.appendChild(tr);
      });
      tbl.appendChild(tb);
      wrap.appendChild(tbl);
      var tplPanel = document.getElementById(cfg.viewName + '-tpl');
      if (tplPanel) fillTemplates(kind, tplPanel, fill);
    });
  }

  function fillTemplates(k, panel, reload) {
    OM.db.all('records').then(function (recs) {
      var tpls = recs.filter(function (r) { return r.kind === k && r.recurrence && !r.parentId; });
      panel.innerHTML = '';
      if (!tpls.length) return;
      var h = OM.el('div', { class: 'panel-head' }, '<h3>🔁 Tekrarlayan Tanımlar (şablonlar)</h3><span class="small muted">Gelecek örnek kayıtlar bunlardan otomatik üretilir.</span>');
      panel.appendChild(h);
      var tbl = OM.el('table', { class: 'data' });
      tbl.innerHTML = '<thead><tr><th>Ad</th><th>Sıklık</th><th class="num">Tutar</th><th>Başlangıç</th><th>Bitiş</th><th>Aktif</th><th></th></tr></thead>';
      var tb = OM.el('tbody');
      tpls.forEach(function (t) {
        var tr = OM.el('tr');
        var freqLbl = t.recurrence.freq === 'custom'
          ? (t.recurrence.intervalDays + ' günde bir')
          : (OM.logic.FREQS[t.recurrence.freq] || {}).label || t.recurrence.freq;
        tr.innerHTML = '<td>' + OM.esc(t.name) + '</td><td class="small">' + freqLbl + '</td>' +
          '<td class="num">' + (t.amount ? OM.formatKurus(t.amount) : '<span class="muted">değişken</span>') + '</td>' +
          '<td>' + OM.ui.fmtDate(t.recurrence.startDate) + '</td>' +
          '<td>' + (t.recurrence.endDate ? OM.ui.fmtDate(t.recurrence.endDate) : '<span class="muted">—</span>') + '</td>';
        var tdOn = OM.el('td');
        var chk = OM.el('input', { type: 'checkbox' });
        chk.checked = t.recurrence.enabled !== false;
        chk.onchange = function () {
          t.recurrence.enabled = chk.checked;
          OM.db.put('records', t).then(function () {
            OM.toast(chk.checked ? 'Tekrarlama açıldı.' : 'Tekrarlama kapatıldı — yeni örnek üretilmeyecek.', 'ok');
            reload();
          });
        };
        tdOn.appendChild(chk); tr.appendChild(tdOn);
        var tdA = OM.el('td', { class: 'row-actions' });
        var eb = OM.el('button', { class: 'btn sm' }, '✎ Şablonu düzenle');
        eb.onclick = function () { OM.recordForm(k, t, { onSaved: reload }); };
        tdA.appendChild(eb);
        tr.appendChild(tdA);
        tb.appendChild(tr);
      });
      tbl.appendChild(tb); panel.appendChild(tbl);
    });
  }

  return { render: render };
}

/* ================= MTV / TAKSİT ASİSTANI ================= */
OM.taxInstallmentWizard = function (onDone) {
  var fields = [
    OM.ui.field({ key: 'category', label: 'Vergi türü', type: 'select', required: true, options: OM.logic.TAX_CATEGORIES, value: 'Motorlu Taşıtlar Vergisi (MTV)' }),
    OM.ui.field({ key: 'institution', label: 'İlgili kurum', value: 'GİB / Vergi Dairesi' }),
    OM.ui.field({ key: 'name', label: 'Kayıt adı', required: true, placeholder: 'Örn: MTV 2026' }),
    OM.ui.field({ key: 'period', label: 'Vergi dönemi', placeholder: 'Örn: 2026' }),
    OM.ui.field({ key: 'total', label: 'Toplam tutar (₺)', type: 'number', required: true, hint: 'Taksitlere eşit bölünür; kuruş farkı son taksite eklenir.' }),
    OM.ui.field({ key: 'count', label: 'Taksit sayısı', required: true, placeholder: 'Örn: 2' }),
    OM.ui.field({ key: 'firstDate', label: 'İlk taksit son ödeme tarihi', type: 'date', required: true }),
    OM.ui.field({ key: 'gapMonths', label: 'Taksitler arası ay sayısı', required: true, value: '6', hint: 'MTV için genelde 6 (Ocak/Temmuz), gelir vergisi için 1 olabilir.' }),
    OM.ui.field({ key: 'note', label: 'Açıklama', type: 'textarea', col: 'full' })
  ];
  var body = OM.el('div');
  var g = OM.el('div', { class: 'form-grid' });
  fields.forEach(function (f) { g.appendChild(f.wrap); });
  body.appendChild(g);
  var preview = OM.el('div', { class: 'hint', style: 'margin-top:10px' });
  body.appendChild(preview);

  function updPreview() {
    var total = fields[4].getValue();
    var cnt = parseInt(fields[5].input.value, 10);
    var fd = fields[6].getValue();
    var gap = parseInt(fields[7].input.value, 10);
    if (!(total > 0) || !(cnt >= 1) || !fd || !(gap >= 0)) { preview.textContent = 'Taksit planı önizlemesi için alanları doldurun.'; return; }
    var each = Math.floor(total / cnt);
    var lines = [];
    for (var i = 0; i < cnt; i++) {
      var d = i === 0 ? fd : OM.addMonths(fd, gap * i, true);
      var amt = (i === cnt - 1) ? total - each * (cnt - 1) : each;
      lines.push((i + 1) + '. taksit: ' + OM.formatDateShort(d) + ' → ' + OM.formatKurus(amt));
    }
    preview.innerHTML = '<b>Plan:</b><br>' + lines.map(OM.esc).join('<br>');
  }
  fields.forEach(function (f) { f.input.addEventListener('input', updPreview); });
  updPreview();

  var foot = OM.el('div');
  var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
  cancel.onclick = function () { OM.ui.closeModal(); };
  var ok = OM.el('button', { class: 'btn primary' }, 'Taksitleri Oluştur');
  ok.onclick = function () {
    var c = OM.ui.collect(fields);
    if (!c.ok) return;
    var v = c.values;
    var cnt = parseInt(v.count, 10);
    var gap = parseInt(v.gapMonths, 10);
    if (!(cnt >= 1 && cnt <= 36)) { OM.toast('Taksit sayısı 1-36 olmalı.', 'err'); return; }
    if (!(gap >= 0 && gap <= 12)) { OM.toast('Ay aralığı 0-12 olmalı.', 'err'); return; }
    var each = Math.floor(v.total / cnt);
    var jobs = Promise.resolve();
    for (var i = 0; i < cnt; i++) {
      (function (i) {
        jobs = jobs.then(function () {
          var d = i === 0 ? v.firstDate : OM.addMonths(v.firstDate, gap * i, true);
          var amt = (i === cnt - 1) ? v.total - each * (cnt - 1) : each;
          return OM.logic.saveRecord({
            kind: 'tax', category: v.category, institution: v.institution || '',
            name: v.name + ' — ' + (i + 1) + '. Taksit',
            amount: amt, dueDate: d, periodLabel: (v.period || '') + ' / ' + (i + 1) + '. Taksit',
            installmentNo: String(i + 1), installmentCount: String(cnt),
            note: v.note || '', status: 'open', paidAmount: 0
          });
        });
      })(i);
    }
    jobs.then(function () {
      OM.ui.closeModal();
      OM.toast(cnt + ' taksit kaydedildi; her biri bağımsız takip edilir.', 'ok', 5000);
      OM.notify.check();
      if (onDone) onDone();
    });
  };
  foot.appendChild(cancel); foot.appendChild(ok);
  OM.ui.openModal({ title: '🧮 Taksitli Vergi Asistanı', body: body, foot: foot, wide: true });
};

/* ================= YENİ ÖDEME Ekle DİYALOGU ================= */
OM.newPaymentDialog = function () {
  var body = OM.el('div');
  body.appendChild(OM.el('p', { class: 'muted small', style: 'margin-top:0' }, 'Ne tür bir ödeme kaydı eklemek istiyorsunuz?'));
  var grid = OM.el('div', { class: 'stat-grid' });
  var opts = [
    { ico: '💳', t: 'Kredi Kartı', d: 'Yeni kart ve ekstre takibi', go: function () { OM.ui.closeModal(); OM.ui.go('cards'); setTimeout(function () { OM.cardsEdit(null); }, 80); } },
    { ico: '🧾', t: 'Fatura', d: 'Elektrik, su, internet, kira…', go: function () { OM.ui.closeModal(); OM.recordForm('bill', null, { onSaved: function () { OM.ui.go('bills'); } }); } },
    { ico: '🏛️', t: 'Vergi / Resmi', d: 'MTV, KDV, ceza… taksitli destekli', go: function () { OM.ui.closeModal(); OM.recordForm('tax', null, { onSaved: function () { OM.ui.go('taxes'); } }); } },
    { ico: '🔄', t: 'Rutin Ödeme', d: 'Abonelikler, aidat, sigorta…', go: function () { OM.ui.closeModal(); OM.recordForm('routine', null, { onSaved: function () { OM.ui.go('routines'); } }); } }
  ];
  opts.forEach(function (o) {
    var c = OM.el('div', { class: 'stat-card', style: 'cursor:pointer;text-align:center' });
    c.innerHTML = '<div style="font-size:30px">' + o.ico + '</div><div class="val" style="font-size:16px">' + o.t + '</div><div class="sub">' + o.d + '</div>';
    c.onclick = o.go;
    grid.appendChild(c);
  });
  body.appendChild(grid);
  var extra = OM.el('div', { style: 'margin-top:12px;display:flex;gap:10px;flex-wrap:wrap' });
  var taxWiz = OM.el('button', { class: 'btn' }, '🧮 Taksitli vergi asistanı (MTV vb.)');
  taxWiz.onclick = function () { OM.ui.closeModal(); OM.taxInstallmentWizard(function () { OM.ui.go('taxes'); }); };
  extra.appendChild(taxWiz);
  body.appendChild(extra);
  OM.ui.openModal({ title: '＋ Yeni Ödeme Ekle', body: body, narrow: false });
};

/* ================= KAYITLI GÖRÜNÜMLER ================= */
OM.ui.register('bills', makeRecordView('bill', { viewName: 'bills', title: '🧾 Faturalarım' }));
OM.ui.register('taxes', makeRecordView('tax', {
  viewName: 'taxes', title: '🏛️ Vergi ve Resmi Ödemeler',
  assistant: { label: '🧮 Taksit Asistanı', fn: function () { OM.taxInstallmentWizard(function () { OM.ui.go('taxes'); }); } }
}));
OM.ui.register('routines', makeRecordView('routine', { viewName: 'routines', title: '🔄 Rutin Ödemeler' }));
