/* =========================================================
 * ÖDEME MERKEZİ - views/history.js
 * İki sekme: Tüm Yükümlülükler (durum/tarih/kategori
 * filtreleri) ve Ödeme İşlemleri geçmişi.
 * ========================================================= */
'use strict';
OM.ui.register('history', (function () {
  var tab = 'records';
  var st = 'active';       // durum filtresi
  var kindF = 'all';
  var q = '';
  var from = '', to = '';

  function render(params) {
    if (params && params.filter) {
      st = params.filter; tab = 'records';
    }
    var view = document.getElementById('view-history');
    view.innerHTML = '';

    var tabs = OM.el('div', { class: 'tabs' });
    var t1 = OM.el('button', { class: tab === 'records' ? 'active' : '' }, '📚 Tüm Yükümlülükler');
    var t2 = OM.el('button', { class: tab === 'payments' ? 'active' : '' }, '🧷 Ödeme İşlemleri');
    t1.onclick = function () { tab = 'records'; render({}); };
    t2.onclick = function () { tab = 'payments'; render({}); };
    tabs.appendChild(t1); tabs.appendChild(t2);
    view.appendChild(tabs);

    var fbar = OM.el('div', { class: 'filters' });
    function wrapField(label, node) {
      var d = OM.el('div', { class: 'field' }, '<label>' + label + '</label>');
      d.appendChild(node); return d;
    }
    var qIn = OM.el('input'); qIn.type = 'search'; qIn.value = q;
    qIn.placeholder = '🔍 Ad, kurum, banka, kategori…';
    qIn.oninput = function () { q = qIn.value; fill(); };
    fbar.appendChild(wrapField('Arama', qIn));

    if (tab === 'records') {
      var selSt = OM.el('select');
      [['active', 'Ödenmemiş / Bekleyen'], ['paid', 'Ödenenler'], ['overdue', 'Gecikenler'],
       ['soon', 'Yaklaşanlar'], ['all', 'Tümü']]
        .forEach(function (o) { var op = OM.el('option', { value: o[0] }, o[1]); if (st === o[0]) op.selected = true; selSt.appendChild(op); });
      selSt.onchange = function () { st = selSt.value; fill(); };
      fbar.appendChild(wrapField('Durum', selSt));

      var selK = OM.el('select');
      [['all', 'Tüm türler'], ['card_period', 'Kredi Kartı'], ['bill', 'Fatura'], ['tax', 'Vergi'], ['routine', 'Rutin']]
        .forEach(function (o) { var op = OM.el('option', { value: o[0] }, o[1]); if (kindF === o[0]) op.selected = true; selK.appendChild(op); });
      selK.onchange = function () { kindF = selK.value; fill(); };
      fbar.appendChild(wrapField('Tür', selK));
    } else {
      var selM = OM.el('select');
      selM.appendChild(OM.el('option', { value: 'all' }, 'Tüm yöntemler'));
      Object.keys(OM.logic.PAY_METHODS).forEach(function (k) {
        selM.appendChild(OM.el('option', { value: k }, OM.logic.PAY_METHODS[k]));
      });
      selM.onchange = function () { methodF = selM.value; fill(); };
      fbar.appendChild(wrapField('Yöntem', selM));
    }

    var fIn = OM.el('input'); fIn.type = 'date'; fIn.value = from;
    fIn.onchange = function () { from = fIn.value; fill(); };
    var tIn = OM.el('input'); tIn.type = 'date'; tIn.value = to;
    tIn.onchange = function () { to = tIn.value; fill(); };
    fbar.appendChild(wrapField('Başlangıç tarihi', fIn));
    fbar.appendChild(wrapField('Bitiş tarihi', tIn));

    var expBtn = OM.el('button', { class: 'btn sm' }, '⬇ CSV');
    expBtn.onclick = function () { OM.backup.exportCsv(tab === 'payments' ? 'payments' : 'records'); };
    fbar.appendChild(expBtn);
    view.appendChild(fbar);

    var panel = OM.el('div', { class: 'panel' });
    panel.innerHTML = '<div class="table-wrap" id="hist-tbl"></div>';
    view.appendChild(panel);
    fill();
  }

  var methodF = 'all';

  function matchesQ(o, extra) {
    if (!q) return true;
    var ql = q.toLocaleLowerCase('tr');
    return (o.name + ' ' + (o.institution || '') + ' ' + (o.category || '') + ' ' + (extra || '')).toLocaleLowerCase('tr').indexOf(ql) > -1;
  }
  function inRange(ds) {
    if (from && ds < from) return false;
    if (to && ds > to) return false;
    return true;
  }

  function fill() {
    var wrap = document.getElementById('hist-tbl');
    wrap.innerHTML = '';
    if (tab === 'records') {
      OM.logic.allObligations().then(function (obs) {
        var rows = obs.filter(function (o) {
          if (kindF !== 'all' && o.type !== kindF) return false;
          if (st === 'active' && ['paid', 'cancelled'].indexOf(o.status) > -1) return false;
          if (st === 'paid' && o.status !== 'paid') return false;
          if (st === 'overdue' && o.status !== 'overdue') return false;
          if (st === 'soon' && ['today', 'soon', 'upcoming'].indexOf(o.status) === -1) return false;
          if (!matchesQ(o)) return false;
          if (!inRange(o.dueDate)) return false;
          return true;
        }).sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });

        var sumDue = 0, sumPaid = 0;
        rows.forEach(function (o) { sumDue += o.payable; sumPaid += o.paidAmount; });
        var head = OM.el('div', { class: 'panel-head' },
          '<h3>' + rows.length + ' kayıt</h3><span class="badge st-overdue">Toplam kalan: ' + OM.formatKurus(sumDue) +
          '</span> <span class="badge st-paid">Ödenen: ' + OM.formatKurus(sumPaid) + '</span>');
        wrap.appendChild(head);

        var tbl = OM.el('table', { class: 'data' });
        tbl.innerHTML = '<thead><tr><th>Tür</th><th>Ad</th><th>Kurum</th><th>Son ödeme</th>' +
          '<th class="num">Tutar</th><th class="num">Ödenen</th><th class="num">Kalan</th><th>Durum</th></tr></thead>';
        var tb = OM.el('tbody');
        rows.forEach(function (o) {
          var meta = OM.STATUS_META[o.status];
          var tr = OM.el('tr', { class: 'row-click' });
          tr.innerHTML =
            '<td><span class="kind-tag" style="background:' + (OM.KIND_META[o.type] || {}).color + '"></span>' +
            '<span class="small">' + OM.KIND_META[o.type].label + '</span></td>' +
            '<td>' + OM.esc(o.name) + '</td><td class="small">' + OM.esc(o.institution || '—') + '</td>' +
            '<td style="white-space:nowrap">' + OM.ui.fmtDate(o.dueDate) + '</td>' +
            '<td class="num">' + OM.formatKurus(o.amount) + '</td>' +
            '<td class="num">' + OM.formatKurus(o.paidAmount) + '</td>' +
            '<td class="num"><b>' + OM.formatKurus(o.payable) + '</b></td>' +
            '<td><span class="badge ' + meta.cls + '">' + meta.label + '</span></td>';
          tr.onclick = function () {
            if (o.type === 'card_period') OM.payDialog.periodDetail(o.id, function () { render({}); });
            else OM.payDialog.recordDetail(o.id, function () { render({}); });
          };
          tb.appendChild(tr);
        });
        tbl.appendChild(tb); wrap.appendChild(tbl);
        if (!rows.length) wrap.appendChild(OM.el('div', { class: 'empty' }, 'Filtrelere uyan kayıt yok.'));
      });
    } else {
      Promise.all([OM.db.all('payments'), OM.db.all('records'), OM.db.all('cards'), OM.db.all('card_periods')])
        .then(function (res) {
          var pays = res[0], recs = res[1], cards = res[2], pers = res[3];
          var recById = {}; recs.forEach(function (r) { recById[r.id] = r; });
          var cardById = {}; cards.forEach(function (c) { cardById[c.id] = c; });
          var perById = {}; pers.forEach(function (p) { perById[p.id] = p; });
          var nameOf = function (p) {
            if (p.targetType === 'record') {
              var r = recById[p.targetId];
              return { name: r ? r.name : '(silinmiş kayıt)', inst: r ? r.institution : '', kind: r ? r.kind : '' };
            }
            var pe = perById[p.targetId];
            var c = pe && cardById[pe.cardId];
            return { name: (c ? c.name : 'Kart') + ' ekstre', inst: c ? c.bank : '', kind: 'card_period' };
          };
          var rows = pays.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; })
            .filter(function (p) {
              if (methodF !== 'all' && p.method !== methodF) return false;
              if (!inRange(p.date)) return false;
              var n = nameOf(p);
              return matchesQ({ name: n.name, institution: n.inst, category: '' });
            });
          var sum = 0;
          rows.forEach(function (p) { sum += p.amount; });
          var head = OM.el('div', { class: 'panel-head' },
            '<h3>' + rows.length + ' ödeme işlemi</h3><span class="badge st-paid">Toplam: ' + OM.formatKurus(sum) + '</span>');
          wrap.appendChild(head);
          var tbl = OM.el('table', { class: 'data' });
          tbl.innerHTML = '<thead><tr><th>Tarih</th><th>Tür</th><th>Kayıt</th><th class="num">Tutar</th><th>Yöntem</th><th>Açıklama</th></tr></thead>';
          var tb = OM.el('tbody');
          rows.forEach(function (p) {
            var n = nameOf(p);
            var tr = OM.el('tr', { class: 'row-click' });
            tr.innerHTML = '<td style="white-space:nowrap">' + OM.ui.fmtDate(p.date) + '</td>' +
              '<td><span class="kind-tag" style="background:' + ((OM.KIND_META[n.kind] || {}).color || '#888') + '"></span>' +
              '<span class="small">' + ((OM.KIND_META[n.kind] || {}).label || '—') + '</span></td>' +
              '<td>' + OM.esc(n.name) + '</td><td class="num">' + OM.formatKurus(p.amount) + '</td>' +
              '<td class="small">' + OM.esc(OM.logic.PAY_METHODS[p.method] || p.method) + '</td>' +
              '<td class="muted small">' + OM.esc(p.note || '') + '</td>';
            tr.onclick = function () {
              if (p.targetType === 'card_period') OM.payDialog.periodDetail(p.targetId);
              else if (recById[p.targetId]) OM.payDialog.recordDetail(p.targetId);
            };
            tb.appendChild(tr);
          });
          tbl.appendChild(tb); wrap.appendChild(tbl);
          if (!rows.length) wrap.appendChild(OM.el('div', { class: 'empty' }, 'Ödeme işlemi bulunamadı.'));
        });
    }
  }

  return { render: render };
})());
