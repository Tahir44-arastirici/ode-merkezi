/* =========================================================
 * ÖDEME MERKEZİ - views/budget.js
 * Aylık bütçe, kategori limitleri, uyarılar; aylık/yıllık
 * raporlar ve gelecek 30/60/90 gün tahmini yük.
 * ========================================================= */
'use strict';
OM.ui.register('budget', (function () {
  var reportTab = 'monthly';
  var reportYear = new Date().getFullYear();

  function render() {
    var view = document.getElementById('view-budget');
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';
    Promise.all([OM.logic.budgetStatus(), OM.db.all('records')]).then(function (res) {
      var bs = res[0];
      view.innerHTML = '';
      drawBudget(view, bs);
      drawReports(view);
    });
  }

  function drawBudget(view, bs) {
    var p = OM.el('div', { class: 'panel' });
    p.innerHTML = '<div class="panel-head"><h3>💼 Aylık Bütçe</h3><span class="small muted">' +
      OM.formatMonthYear(new Date().getFullYear(), new Date().getMonth()) + '</span></div>';

    var monthly = bs.budgets.monthly || 0;
    var planned = bs.planned, actual = bs.actual;
    var grid = OM.el('div', { class: 'stat-grid' });
    function sc(cls, l, v, sub) {
      return OM.el('div', { class: 'stat-card ' + cls },
        '<div class="lbl">' + l + '</div><div class="val">' + v + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : ''));
    }
    grid.appendChild(sc('info', 'Aylık Bütçe', OM.formatKurus(monthly)));
    grid.appendChild(sc('', 'Beklenen Ödemeler (bu ay)', OM.formatKurus(planned), 'ödenmemiş kayıtların kalanı'));
    grid.appendChild(sc('ok', 'Gerçekleşen Ödemeler', OM.formatKurus(actual)));
    var rem = monthly - actual;
    grid.appendChild(sc(rem < 0 ? 'danger' : 'ok', 'Kalan Bütçe', OM.formatKurus(rem)));
    p.appendChild(grid);

    if (monthly > 0) {
      var pct = Math.min(100, Math.round(actual / monthly * 100));
      var cls = pct >= 100 ? 'danger' : (pct >= 80 ? 'warn' : '');
      var pr = OM.el('div', { class: 'progress ' + cls }, '<div style="width:' + pct + '%"></div>');
      p.appendChild(pr);
      p.appendChild(OM.el('div', { class: 'small muted', style: 'margin-top:6px' }, 'Gerçekleşen / Bütçe: %' + pct));
      if (pct >= 80 && pct < 100) p.appendChild(OM.el('div', { class: 'badge st-soon', style: 'margin-top:8px' }, '⚠ Bütçe aşılmak üzere!'));
      if (pct >= 100) p.appendChild(OM.el('div', { class: 'badge st-overdue', style: 'margin-top:8px' }, '🚨 Bütçe aşıldı!'));
    }

    var editRow = OM.el('div', { style: 'margin-top:14px;display:flex;gap:10px;flex-wrap:wrap' });
    var editBtn = OM.el('button', { class: 'btn' }, '✎ Bütçeyi ve kategori limitlerini düzenle');
    editBtn.onclick = editBudgets;
    editRow.appendChild(editBtn);
    p.appendChild(editRow);

    // kategori bazlı (limit varsa göster)
    var cats = bs.budgets.categories || {};
    var catNames = Object.keys(cats).filter(function (k) { return cats[k] > 0; });
    if (catNames.length) {
      var ct = OM.el('div', { class: 'table-wrap' });
      var tbl = OM.el('table', { class: 'data' });
      tbl.innerHTML = '<thead><tr><th>Kategori</th><th class="num">Limit</th><th class="num">Planlanan</th><th>Durum</th></tr></thead>';
      var tb = OM.el('tbody');
      catNames.forEach(function (c) {
        var lim = cats[c], plan = bs.byCatPlanned[c] || 0;
        var warn = plan > lim ? '<span class="badge st-overdue">Limit aşıldı</span>'
          : (plan > lim * 0.8 ? '<span class="badge st-soon">Sınıra yaklaşılıyor</span>' : '<span class="badge st-paid">Uygun</span>');
        var tr = OM.el('tr');
        tr.innerHTML = '<td>' + OM.esc(c) + '</td><td class="num">' + OM.formatKurus(lim) + '</td>' +
          '<td class="num">' + OM.formatKurus(plan) + '</td><td>' + warn + '</td>';
        tb.appendChild(tr);
      });
      tbl.appendChild(tb); ct.appendChild(tbl); p.appendChild(ct);
    }
    view.appendChild(p);

    // tahmini yük
    var f = OM.el('div', { class: 'panel' });
    f.innerHTML = '<div class="panel-head"><h3>🔮 Beklenen Ödeme Yükü</h3>' +
      '<span class="badge st-upcoming">Tahmini — henüz ödenmemiş kayıtların toplamı</span></div>';
    var fg = OM.el('div', { class: 'stat-grid' });
    fg.appendChild(sc('warn', 'İlk 30 gün', OM.formatKurus(bs.f30), 'tahmini'));
    fg.appendChild(sc('warn', 'İlk 60 gün', OM.formatKurus(bs.f60), 'tahmini'));
    fg.appendChild(sc('warn', 'İlk 90 gün', OM.formatKurus(bs.f90), 'tahmini'));
    f.appendChild(fg);
    f.appendChild(OM.el('div', { class: 'small muted' }, 'Not: Geleceğe ait tutarlar, şu an kayıtlı borçlara göre hesaplanmış TAHMİNİ yüktür; değişken faturalar son girilen tutarla hesaplanır.'));
    view.appendChild(f);
  }

  function editBudgets() {
    OM.logic.getBudgets().then(function (b) {
      var body = OM.el('div');
      var fMonthly = OM.ui.field({ key: 'm', label: 'Aylık toplam bütçe (₺)', type: 'number', value: OM.kurusToInput(b.monthly) });
      body.appendChild(fMonthly.wrap);
      body.appendChild(OM.el('div', { class: 'panel-head', style: 'margin-top:14px' }, '<h3>Kategori Limitleri (₺)</h3>'));
      var cats = b.categories || {};
      var catSel = OM.ui.field({
        key: 'cat', label: 'Kategori', type: 'select',
        options: ['Tümü (genel bütçe alanı yeterli ise boş bırakın)'].concat(
          OM.logic.BILL_CATEGORIES, OM.logic.TAX_CATEGORIES, OM.logic.ROUTINE_CATEGORIES, ['Kredi Kartı'])
      });
      body.appendChild(catSel.wrap);
      var fLim = OM.ui.field({ key: 'lim', label: 'Limit (₺) — 0 = limitsiz', type: 'number', value: '' });
      body.appendChild(fLim.wrap);
      var listWrap = OM.el('div', { style: 'margin-top:10px' });
      body.appendChild(listWrap);

      function renderCatList() {
        listWrap.innerHTML = '';
        Object.keys(cats).filter(function (k) { return cats[k] > 0; }).forEach(function (k) {
          var row = OM.el('div', { class: 'list-row' });
          row.innerHTML = '<div class="lr-main"><div class="lr-name">' + OM.esc(k) + '</div></div>' +
            '<div class="lr-money">' + OM.formatKurus(cats[k]) + '</div>';
          var del = OM.el('button', { class: 'btn sm danger' }, 'Kaldır');
          del.onclick = function () { cats[k] = 0; renderCatList(); };
          row.appendChild(del);
          listWrap.appendChild(row);
        });
      }
      renderCatList();
      var addCat = OM.el('button', { class: 'btn sm', style: 'margin-top:6px' }, '＋ Limit ekle / güncelle');
      addCat.onclick = function () {
        var idx = catSel.input.selectedIndex;
        if (idx <= 0) { OM.toast('Kategori seçin.', 'warn'); return; }
        var name = catSel.input.value;
        var v = fLim.getValue();
        if (v === null) { OM.toast('Limit tutarı girin (0 = kaldırır).', 'warn'); return; }
        cats[name] = v; renderCatList();
      };
      body.appendChild(addCat);

      var foot = OM.el('div');
      var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
      cancel.onclick = function () { OM.ui.closeModal(); };
      var ok = OM.el('button', { class: 'btn primary' }, 'Kaydet');
      ok.onclick = function () {
        var m = fMonthly.getValue() || 0;
        OM.logic.saveBudgets({ monthly: m, categories: cats }).then(function () {
          OM.ui.closeModal(); OM.toast('Bütçe kaydedildi.', 'ok'); render();
        });
      };
      foot.appendChild(cancel); foot.appendChild(ok);
      OM.ui.openModal({ title: '💼 Bütçe Ayarları', body: body, foot: foot });
    });
  }

  /* ---------- RAPORLAR ---------- */
  function drawReports(view) {
    var p = OM.el('div', { class: 'panel' });
    var head = OM.el('div', { class: 'panel-head' });
    head.innerHTML = '<h3 style="flex:1">📈 Finansal Raporlar</h3>';
    var tabs = OM.el('div', { class: 'tabs', style: 'margin:0' });
    var tA = OM.el('button', { class: reportTab === 'monthly' ? 'active' : '' }, 'Aylık');
    var tB = OM.el('button', { class: reportTab === 'yearly' ? 'active' : '' }, 'Yıllık');
    tA.onclick = function () { reportTab = 'monthly'; drawReportBody(p, true); paintTabs(); };
    tB.onclick = function () { reportTab = 'yearly'; drawReportBody(p, true); paintTabs(); };
    tabs.appendChild(tA); tabs.appendChild(tB);
    head.appendChild(tabs);
    var ySel = OM.el('select');
    var cy = new Date().getFullYear();
    for (var yy = cy - 3; yy <= cy + 1; yy++) {
      var op = OM.el('option', { value: yy }, String(yy));
      if (yy === reportYear) op.selected = true;
      ySel.appendChild(op);
    }
    ySel.onchange = function () { reportYear = parseInt(ySel.value, 10); drawReportBody(p, true); };
    head.appendChild(ySel);
    p.appendChild(head);
    var body = OM.el('div', { id: 'report-body' });
    p.appendChild(body);
    view.appendChild(p);
    drawReportBody(p, false);

    function paintTabs() {
      tA.className = reportTab === 'monthly' ? 'active' : '';
      tB.className = reportTab === 'yearly' ? 'active' : '';
    }
  }

  function drawReportBody(panelEl, only) {
    var body = panelEl.querySelector('#report-body');
    body.innerHTML = '<p class="muted">Hesaplanıyor…</p>';
    OM.logic.reportData(reportYear).then(function (r) {
      body.innerHTML = '';
      var grid = OM.el('div', { class: 'stat-grid' });
      function sc(cls, l, v, sub) {
        return OM.el('div', { class: 'stat-card ' + cls },
          '<div class="lbl">' + l + '</div><div class="val">' + v + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : ''));
      }
      grid.appendChild(sc('ok', reportYear + ' Toplam Ödeme', OM.formatKurus(r.yearTotal), 'fiilen ödenen (ödeme kayıtları)'));
      grid.appendChild(sc('', 'Ödenmiş Kayıt Değeri', OM.formatKurus(r.paidTotal)));
      grid.appendChild(sc('warn', 'Ödenmemiş Toplam', OM.formatKurus(r.unpaid)));
      grid.appendChild(sc('danger', 'Gecikmiş', OM.formatKurus(r.overdue)));
      body.appendChild(grid);

      var g2 = OM.el('div', { class: 'grid-2' });

      // Aylık ödeme (ödenen) grafiği
      var pBars = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>' +
        (reportTab === 'yearly' ? reportYear + ' Aylar Bazında Ödenen' : 'Son 12 Ay — Ödenen / Planlanan') + '</h3></div><div id="rep-bars"></div>');
      var pDonut = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>' + reportYear + ' Kategori Bazlı Giderler</h3></div><div id="rep-donut"></div>');
      g2.appendChild(pBars); g2.appendChild(pDonut);
      body.appendChild(g2);

      if (reportTab === 'yearly') {
        var items = [];
        for (var m = 0; m < 12; m++) {
          var key = reportYear + '-' + OM.pad2(m + 1);
          items.push({ label: OM.AYLAR[m].slice(0, 3), value: r.monthlyPaid[key] || 0 });
        }
        OM.charts.bars(pBars.querySelector('#rep-bars'), items, { height: 230 });
      } else {
        OM.logic.dashboardStats().then(function (s) {
          OM.charts.bars(pBars.querySelector('#rep-bars'),
            s.monthly.map(function (mo) { return { label: mo.label, value: mo.paid, value2: mo.planned, future: mo.future }; }),
            { height: 230 });
        });
      }
      OM.charts.donut(pDonut.querySelector('#rep-donut'), r.byCatYear, { height: 240 });

      // kart borçları
      if (r.cardDebts.length) {
        var pc = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>Banka / Kart Bazında Borçlar</h3></div>');
        var ct = OM.el('div', { class: 'table-wrap' });
        var tbl = OM.el('table', { class: 'data' });
        tbl.innerHTML = '<thead><tr><th>Kart</th><th>Banka</th><th class="num">Toplam Borç</th></tr></thead>';
        var tb = OM.el('tbody');
        r.cardDebts.forEach(function (d) {
          tb.appendChild(OM.el('tr', {}, '<td>' + OM.esc(d.name) + '</td><td>' + OM.esc(d.bank || '') +
            '</td><td class="num"><b>' + OM.formatKurus(d.debt) + '</b></td>'));
        });
        tbl.appendChild(tb); ct.appendChild(tbl); pc.appendChild(ct);
        body.appendChild(pc);
      }

      // gelecek aylar tahmini
      var pu = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>Gelecek 6 Ay — Tahmini Ödeme Yükü</h3>' +
        '<span class="badge st-upcoming">Tahmini</span></div><div id="rep-upcoming"></div>');
      body.appendChild(pu);
      OM.charts.bars(pu.querySelector('#rep-upcoming'),
        r.upcomingMonths.map(function (u) { return { label: u.label, value: u.value, future: true }; }),
        { height: 200 });
    });
  }

  return { render: render };
})());
