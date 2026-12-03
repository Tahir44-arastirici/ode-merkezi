/* =========================================================
 * ÖDEME MERKEZİ - views/calendar.js
 * Günlük / haftalık / aylık / yıllık takvim. Ödemeler tür ve
 * duruma göre renkli; güne tıklayınca gün listesi açılır.
 * ========================================================= */
'use strict';
OM.ui.register('calendar', (function () {
  var mode = 'month';
  var anchor = OM.todayStr(); // incelenen gün
  var obsCache = null;

  function obsByDate() {
    var m = {};
    (obsCache || []).forEach(function (o) {
      if (o.status === 'cancelled') return;
      if (!o.amount && !o.payable) return;
      (m[o.dueDate] = m[o.dueDate] || []).push(o);
    });
    return m;
  }

  function statusColor(o) {
    if (o.status === 'paid') return 'var(--ok)';
    if (o.status === 'overdue') return 'var(--danger)';
    if (o.status === 'today' || o.status === 'soon') return 'var(--orange)';
    if (o.status === 'upcoming') return 'var(--warn)';
    return (OM.KIND_META[o.type] || { color: 'var(--gray)' }).color;
  }
  function kindColor(o) { return (OM.KIND_META[o.type] || { color: '#888' }).color; }

  function render(params) {
    var view = document.getElementById('view-calendar');
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';
    OM.logic.allObligations().then(function (obs) {
      obsCache = obs;
      draw(view);
    });
  }

  function draw(view) {
    var today = OM.todayStr();
    view.innerHTML = '';
    var bar = OM.el('div', { class: 'cal-toolbar' });
    function navBtn(t, d) {
      var b = OM.el('button', { class: 'btn sm' }, t);
      b.onclick = function () {
        var d = OM.strToDate(anchor);
        if (mode === 'day') { var dd = new Date(d); dd.setDate(dd.getDate() + (b._dir)); anchor = OM.dateToStr(dd); }
        if (mode === 'week') { var dw = new Date(d); dw.setDate(dw.getDate() + b._dir * 7); anchor = OM.dateToStr(dw); }
        if (mode === 'month') { var dm = new Date(d.getFullYear(), d.getMonth() + b._dir, 1); anchor = OM.dateToStr(dm); }
        if (mode === 'year') { var dy = new Date(d.getFullYear() + b._dir, 0, 1); anchor = OM.dateToStr(dy); }
        draw(view);
      };
      return b;
    }
    var prev = navBtn('‹'); prev._dir = -1;
    var next = navBtn('›'); next._dir = 1;
    var title = OM.el('b', {});
    if (mode === 'day') title.textContent = OM.formatDateLong(anchor);
    if (mode === 'year') title.textContent = anchor.slice(0, 4);
    if (mode === 'month') { var tm = OM.strToDate(anchor); title.textContent = OM.formatMonthYear(tm.getFullYear(), tm.getMonth()); }
    if (mode === 'week') title.textContent = 'Hafta: ' + OM.formatDateShort(weekStart(anchor)) + ' – ' + OM.formatDateShort(OM.addDays(weekStart(anchor), 6));

    bar.appendChild(prev); bar.appendChild(title); bar.appendChild(next);
    var todayBtn = OM.el('button', { class: 'btn sm' }, 'Bugün');
    todayBtn.onclick = function () { anchor = OM.todayStr(); draw(view); };
    bar.appendChild(todayBtn);
    var tabs = OM.el('div', { class: 'tabs', style: 'margin:0 0 0 auto' });
    [['day', 'Günlük'], ['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].forEach(function (m) {
      var b = OM.el('button', { class: mode === m[0] ? 'active' : '' }, m[1]);
      b.onclick = function () { mode = m[0]; draw(view); };
      tabs.appendChild(b);
    });
    bar.appendChild(tabs);
    var gcalBtn = OM.el('button', { class: 'btn sm' }, '📅 Google Takvim');
    gcalBtn.title = 'Son ödeme tarihlerini .ics dosyası olarak dışa aktar';
    gcalBtn.onclick = function () { OM.gcal.exportDialog(); };
    bar.appendChild(gcalBtn);
    view.appendChild(bar);

    // lejant
    var leg = OM.el('div', { class: 'small muted', style: 'margin-bottom:12px' });
    leg.innerHTML = Object.keys(OM.KIND_META).map(function (k) {
      return '<span class="kind-tag" style="background:' + OM.KIND_META[k].color + '"></span>' + OM.KIND_META[k].label + '  ';
    }).join('') + ' &nbsp;|&nbsp; 🟢 Ödendi · 🔴 Gecikmiş · 🟠 Yaklaşan · ⚪ Zamanı gelmedi';
    view.appendChild(leg);

    if (mode === 'month') drawMonth(view, false);
    if (mode === 'year') drawYear(view);
    if (mode === 'week') drawWeek(view);
    if (mode === 'day') drawDay(view, anchor);
  }

  function weekStart(dateStr) {
    var d = OM.strToDate(dateStr);
    var dow = (d.getDay() + 6) % 7; // pazartesi=0
    d.setDate(d.getDate() - dow);
    return OM.dateToStr(d);
  }

  function drawMonth(view, mini) {
    var byDate = obsByDate();
    var a = OM.strToDate(anchor);
    var y = a.getFullYear(), m = a.getMonth();
    var first = new Date(y, m, 1);
    var startDow = (first.getDay() + 6) % 7;
    var start = new Date(y, m, 1 - startDow);
    var grid = OM.el('div', { class: 'cal-grid' });
    ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].forEach(function (d) {
      grid.appendChild(OM.el('div', { class: 'cal-dow' }, d));
    });
    var today = OM.todayStr();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
      var ds = OM.dateToStr(d);
      var list = byDate[ds] || [];
      var cell = OM.el('div', {
        class: 'cal-day' + (d.getMonth() !== m ? ' other' : '') + (ds === today ? ' today' : '')
      });
      var sum = 0;
      list.forEach(function (o) { if (o.status !== 'paid') sum += o.payable; });
      cell.innerHTML = '<div class="dnum">' + d.getDate() + '</div>' +
        (sum ? '<div class="sum">' + OM.charts.shortMoney(sum / 1) + '₺</div>' : '');
      list.slice(0, 3).forEach(function (o) {
        cell.appendChild(OM.el('div', {
          class: 'cal-chip', style: 'background:' + statusColor(o)
        }, (o.status === 'paid' ? '✓ ' : '') + o.name));
      });
      if (list.length > 3) cell.appendChild(OM.el('div', { class: 'cal-more' }, '+' + (list.length - 3) + ' daha'));
      cell.onclick = function (ds) { return function () { dayPopup(ds); }; }(ds);
      grid.appendChild(cell);
    }
    view.appendChild(grid);
  }

  function drawWeek(view) {
    var byDate = obsByDate();
    var ws = weekStart(anchor);
    var grid = OM.el('div', { class: 'cal-grid' });
    for (var i = 0; i < 7; i++) grid.appendChild(OM.el('div', { class: 'cal-dow' }, OM.GUNLER[(i + 1) % 7]));
    for (var j = 0; j < 7; j++) {
      var ds = OM.addDays(ws, j);
      var list = byDate[ds] || [];
      var cell = OM.el('div', { class: 'cal-day week-col' + (ds === OM.todayStr() ? ' today' : '') });
      cell.innerHTML = '<div class="dnum">' + OM.formatDateShort(ds) + '</div>';
      list.forEach(function (o) {
        var chip = OM.el('div', { class: 'cal-chip', style: 'background:' + statusColor(o) },
          (o.status === 'paid' ? '✓ ' : '') + o.name + ' — ' + OM.formatKurus(o.payable || o.amount));
        chip.onclick = function (o2) { return function (ev) { ev.stopPropagation(); openObs(o2); }; }(o);
        cell.appendChild(chip);
      });
      if (!list.length) cell.appendChild(OM.el('div', { class: 'cal-more' }, '—'));
      cell.onclick = function (ds2) { return function () { dayPopup(ds2); }; }(ds);
      grid.appendChild(cell);
    }
    view.appendChild(grid);
  }

  function drawDay(view, ds) {
    var byDate = obsByDate();
    var list = (byDate[ds] || []).slice().sort(function (a, b) { return b.payable - a.payable; });
    var p = OM.el('div', { class: 'panel' });
    var total = 0;
    list.forEach(function (o) { if (o.status !== 'paid') total += o.payable; });
    p.innerHTML = '<div class="panel-head"><h3>' + OM.formatDateLong(ds) + '</h3>' +
      '<span class="badge ' + (total ? 'st-overdue' : 'st-paid') + '">Ödenecek toplam: ' + OM.formatKurus(total) + '</span></div>';
    if (!list.length) p.appendChild(OM.el('div', { class: 'empty' }, 'Bu tarihte ödeme yok.'));
    list.forEach(function (o) {
      var meta = OM.STATUS_META[o.status];
      var row = OM.el('div', { class: 'list-row' });
      row.innerHTML = '<span class="kind-tag" style="background:' + kindColor(o) + '"></span>' +
        '<div class="lr-main"><div class="lr-name">' + OM.esc(o.name) + '</div>' +
        '<div class="lr-sub">' + OM.esc(o.institution || '') + ' · ' + OM.esc(OM.KIND_META[o.type].label) + '</div></div>' +
        '<div class="lr-money">' + OM.formatKurus(o.payable || o.amount) + '</div>' +
        '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
      row.onclick = function () { openObs(o); };
      p.appendChild(row);
    });
    view.appendChild(p);
  }

  function drawYear(view) {
    var byDate = obsByDate();
    var y = parseInt(anchor.slice(0, 4), 10);
    var wrap = OM.el('div', { class: 'cal-mini' });
    var a = OM.todayStr();
    for (var m = 0; m < 12; m++) {
      var box = OM.el('div', { class: 'mini-month' });
      var mTotal = 0;
      var cells = '';
      var first = new Date(y, m, 1);
      var startDow = (first.getDay() + 6) % 7;
      for (var b = 0; b < startDow; b++) cells += '<div class="mini-cell"></div>';
      var dim = OM.daysInMonth(y, m);
      for (var dd = 1; dd <= dim; dd++) {
        var ds = y + '-' + OM.pad2(m + 1) + '-' + OM.pad2(dd);
        var list = byDate[ds] || [];
        var has = list.length > 0;
        var paid = has && list.every(function (o) { return o.status === 'paid'; });
        var over = list.some(function (o) { return o.status === 'overdue'; });
        var bg = over ? 'var(--danger)' : (paid ? 'var(--ok)' : (has ? 'var(--accent)' : 'transparent'));
        list.forEach(function (o) { if (o.status !== 'paid') mTotal += o.payable; });
        cells += '<div class="mini-cell' + (has ? ' has' : '') + '" style="background:' + bg + '" title="' +
          (has ? list.length + ' ödeme' : '') + '">' + dd + '</div>';
      }
      box.innerHTML = '<h4>' + OM.AYLAR[m] + ' <span class="muted small">' +
        (mTotal ? OM.formatKurus(mTotal) : '') + '</span></h4><div class="mini-grid">' + cells + '</div>';
      box.onclick = function (mm) { return function () {
        anchor = y + '-' + OM.pad2(mm + 1) + '-01'; mode = 'month';
        draw(document.getElementById('view-calendar'));
      }; }(m);
      wrap.appendChild(box);
    }
    view.appendChild(wrap);
  }

  function dayPopup(ds) {
    drawDayInto(ds, function (p) {
      OM.ui.openModal({ title: '📅 ' + OM.formatDateLong(ds), body: p, wide: true });
    });
  }
  function drawDayInto(ds, cb) {
    var byDate = obsByDate();
    var list = byDate[ds] || [];
    var p = OM.el('div');
    if (!list.length) p.innerHTML = '<div class="empty">Bu tarihte ödeme yok.</div>';
    list.forEach(function (o) {
      var meta = OM.STATUS_META[o.status];
      var row = OM.el('div', { class: 'list-row' });
      row.innerHTML = '<span class="kind-tag" style="background:' + kindColor(o) + '"></span>' +
        '<div class="lr-main"><div class="lr-name">' + OM.esc(o.name) + '</div>' +
        '<div class="lr-sub">' + OM.esc(o.institution || '') + ' · ' + OM.esc(OM.KIND_META[o.type].label) + '</div></div>' +
        '<div class="lr-money">' + OM.formatKurus(o.payable || o.amount) + '</div>' +
        '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
      row.onclick = function () { OM.ui.closeModal(); openObs(o); };
      p.appendChild(row);
    });
    cb(p);
  }

  function openObs(o) {
    if (o.type === 'card_period') OM.payDialog.periodDetail(o.id, function () { render({}); });
    else OM.payDialog.recordDetail(o.id, function () { render({}); });
  }

  return { render: render };
})());
