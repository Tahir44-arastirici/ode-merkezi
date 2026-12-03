/* =========================================================
 * ÖDEME MERKEZİ - views/dashboard.js
 * Genel bakış: özet kutuları, yaklaşan/gecikmiş/bugünkü
 * listeler, son ödemeler, aylık ve kategori grafikleri.
 * ========================================================= */
'use strict';
OM.ui.register('dashboard', (function () {

  function statCard(cls, label, value, sub) {
    return OM.el('div', { class: 'stat-card ' + cls },
      '<div class="lbl">' + label + '</div><div class="val">' + value + '</div>' +
      (sub ? '<div class="sub">' + sub + '</div>' : ''));
  }

  function listRow(o) {
    var kind = OM.KIND_META[o.type] || { color: '#888', label: '' };
    var meta = OM.STATUS_META[o.status] || OM.STATUS_META.open;
    var row = OM.el('div', { class: 'list-row' });
    row.innerHTML =
      '<span class="kind-tag" style="background:' + kind.color + '"></span>' +
      '<div class="lr-main"><div class="lr-name">' + OM.esc(o.name) + '</div>' +
      '<div class="lr-sub">' + OM.esc(o.institution ? o.institution + ' · ' : '') +
      OM.ui.fmtDate(o.dueDate) + ' · ' + OM.relativeDueText(o.dueDate) + '</div></div>' +
      '<div class="lr-money">' + OM.formatKurus(o.payable) + '</div>' +
      '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
    row.onclick = function () {
      if (o.type === 'card_period') OM.payDialog.periodDetail(o.id);
      else OM.payDialog.recordDetail(o.id);
    };
    return row;
  }

  function panel(title, id, extra) {
    return OM.el('div', { class: 'panel' },
      '<div class="panel-head"><h3>' + title + '</h3>' + (extra || '') + '</div><div id="' + id + '"></div>');
  }

  function render() {
    var view = document.getElementById('view-dashboard');
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';
    var today = OM.todayStr();
    OM.logic.dashboardStats(today).then(function (s) {
      var html = '';
      view.innerHTML = '';

      // Üst buton satırı
      var hero = OM.el('div', { class: 'panel', style: 'display:flex;gap:14px;align-items:center;flex-wrap:wrap' });
      hero.innerHTML = '<div style="flex:1"><h3 style="margin:0 0 3px">Merhaba! 👋 Bugünkü finansal durumunuz</h3>' +
        '<div class="muted small">' + OM.formatDateLong(today) + '</div></div>';
      var big = OM.el('button', { class: 'btn primary big' }, '＋ Yeni Ödeme Ekle');
      big.onclick = function () { OM.newPaymentDialog(); };
      hero.appendChild(big);
      if (s.overdueAmount > 0) {
        var warn = OM.el('button', { class: 'btn big', style: 'border-color:var(--danger);color:var(--danger)' },
          '⚠ ' + s.overdueList.length + ' Gecikmiş Ödeme');
        warn.onclick = function () { OM.ui.go('history', { filter: 'overdue' }); };
        hero.appendChild(warn);
      }
      view.appendChild(hero);

      // Özet kutuları
      var grid = OM.el('div', { class: 'stat-grid' });
      grid.appendChild(statCard('info', 'Bu Ay Ödenecek', OM.formatKurus(s.monthDue), OM.formatMonthYear(new Date().getFullYear(), new Date().getMonth())));
      grid.appendChild(statCard('ok', 'Bu Ay Ödenen', OM.formatKurus(s.monthPaid), 'ödemelere göre'));
      grid.appendChild(statCard('warn', 'Yaklaşan Tutar', OM.formatKurus(s.upcomingAmount), '7 gün içindeki + bugünküler'));
      grid.appendChild(statCard('danger', 'Gecikmiş Tutar', OM.formatKurus(s.overdueAmount), s.overdueList.length + ' kayıt'));
      grid.appendChild(statCard('orange', 'Bugün Ödenmesi Gereken', OM.formatKurus(s.todayAmount), s.todayList.length + ' kayıt'));
      grid.appendChild(statCard('info', '7 Gün İçinde', OM.formatKurus(s.in7), 'bugün dahil'));
      grid.appendChild(statCard('info', '30 Gün İçinde', OM.formatKurus(s.in30), 'bugün dahil'));
      view.appendChild(grid);

      // Sonraki önemli ödeme
      if (s.nextImportant) {
        var n = s.nextImportant;
        var nx = OM.el('div', { class: 'panel', style: 'display:flex;align-items:center;gap:12px;cursor:pointer;border-color:var(--accent)' });
        var meta = OM.STATUS_META[n.status];
        nx.innerHTML = '<span style="font-size:24px">⭐</span><div style="flex:1">' +
          '<div class="small muted">Sonraki Önemli Ödeme</div>' +
          '<b>' + OM.esc(n.name) + '</b> — ' + OM.formatKurus(n.payable) +
          '<div class="small muted">' + OM.formatDateLong(n.dueDate) + ' · ' + OM.relativeDueText(n.dueDate) + '</div></div>' +
          '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
        nx.onclick = function () {
          if (n.type === 'card_period') OM.payDialog.periodDetail(n.id); else OM.payDialog.recordDetail(n.id);
        };
        view.appendChild(nx);
      }

      // Liste panelleri
      var lists = OM.el('div', { class: 'grid-2' });
      lists.appendChild(panel('🟡 Yaklaşan Ödemeler', 'dash-soon'));
      lists.appendChild(panel('🔴 Gecikmiş Ödemeler', 'dash-over'));
      lists.appendChild(panel('🟠 Bugünün Ödeme Görevleri', 'dash-today'));
      lists.appendChild(panel('🟢 Son Yapılan Ödemeler', 'dash-recent'));
      view.appendChild(lists);

      function fill(id, arr, emptyMsg) {
        var box = document.getElementById(id);
        if (!arr.length) { box.innerHTML = '<div class="empty">' + emptyMsg + '</div>'; return; }
        arr.slice(0, 8).forEach(function (o) { box.appendChild(listRow(o)); });
        if (arr.length > 8) box.appendChild(OM.el('div', { class: 'empty small' }, '+' + (arr.length - 8) + ' kayıt daha — Ödeme Geçmişi sayfasında filtrelerle inceleyin.'));
      }
      fill('dash-soon', s.soonList, 'Yaklaşan ödeme yok. 🎉');
      fill('dash-over', s.overdueList, 'Gecikmiş ödeme yok. Harika!');
      fill('dash-today', s.todayList, 'Bugün ödenecek ödeme yok.');
      fill('dash-recent', s.recentPaid, 'Henüz ödenmiş kayıt yok.');

      // Grafikler
      var charts = OM.el('div', { class: 'grid-2' });
      var p1 = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>📊 Aylık Ödeme Grafiği (son 6 + gelecek 3 ay)</h3></div><div id="chart-monthly"></div>');
      var p2 = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>🍩 Bu Ayın Kategori Dağılımı</h3></div><div id="chart-cats"></div>');
      charts.appendChild(p1); charts.appendChild(p2);
      view.appendChild(charts);

      OM.charts.bars(document.getElementById('chart-monthly'),
        s.monthly.map(function (m) { return { label: m.label, value: m.paid, value2: m.planned, future: m.future }; }),
        { height: 230 });
      OM.charts.donut(document.getElementById('chart-cats'), s.byCategory, { height: 230 });
    }).catch(function (e) {
      view.innerHTML = '<div class="panel">Pano yüklenemedi: ' + OM.esc(e.message) + '</div>';
      console.error(e);
    });
  }

  return { render: render };
})());
