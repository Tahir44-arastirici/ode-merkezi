/* =========================================================
 * ÖDEME MERKEZİ - views/cards.js
 * Kredi kartları listesi, kart ekleme/düzenleme formu ve
 * kart detay ekranı (dönemler, borç, ödemeler).
 * ========================================================= */
'use strict';
OM.ui.register('cards', (function () {

  function render(params) {
    var view = document.getElementById('view-cards');
    if (params && params.cardId) return renderDetail(params.cardId);
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';
    Promise.all([OM.db.all('cards'), (function () { return Promise.resolve(null); })()]).then(function () {
      return OM.db.all('cards');
    }).then(function (cards) {
      view.innerHTML = '';
      var head = OM.el('div', { class: 'panel-head' });
      head.innerHTML = '<h3 style="margin:0;flex:1;font-size:18px">💳 Kredi Kartlarım</h3>';
      var add = OM.el('button', { class: 'btn primary' }, '＋ Kart Ekle');
      add.onclick = function () { editCard(null); };
      head.appendChild(add);
      var hp = OM.el('div', { class: 'panel' });
      hp.appendChild(head);
      view.appendChild(hp);

      if (!cards.length) {
        view.appendChild(OM.el('div', { class: 'panel' },
          '<div class="empty">Henüz kredi kartı eklenmemiş. "＋ Kart Ekle" ile başlayın.<br>' +
          '<span class="small">Güvenlik: kart numarası ve CVV asla istenmez; yalnızca son 4 hane (isteğe bağlı) tutulur.</span></div>'));
        return;
      }
      var grid = OM.el('div', { class: 'stat-grid' });
      var jobs = cards.map(function (c) {
        return OM.logic.cardSummary(c.id).then(function (sm) {
          var card = OM.el('div', { class: 'stat-card', style: 'cursor:pointer' });
          var avail = (c.limit && c.limit >= (sm.totalDebt || 0)) ? c.limit - sm.totalDebt : null;
          var anyAmount = sm.periods.some(function (p) { return (p.statementAmount || 0) > 0 || p.status === 'closed'; });
          card.innerHTML =
            '<div class="lbl">' + OM.esc(c.name) + (c.last4 ? ' •••• ' + OM.esc(c.last4) : '') + '</div>' +
            '<div class="val' + (sm.totalDebt > 0 ? ' danger' : ' ok') + '">' + OM.formatKurus(sm.totalDebt) + '</div>' +
            '<div class="sub">' + OM.esc(c.bank || '') + ' · Toplam borç</div>' +
            (!anyAmount && sm.periods.length ? '<div class="sub" style="color:var(--warn)">Ekstre borçları henüz girilmemiş — detayı açıp güncel tutarı girin.</div>' : '') +
            (c.limit ? '<div class="sub">Limit: ' + OM.formatKurus(c.limit) + (avail !== null ? ' · Kullanılabilir: ' + OM.formatKurus(avail) : '') + '</div>' : '') +
            (sm.current ? '<div class="sub">Sonraki son ödeme: <b>' + OM.ui.fmtDate(sm.current.dueDate) + '</b> (' + OM.relativeDueText(sm.current.dueDate) + ')</div>' : '');
          card.onclick = function () { renderDetail(c.id); };
          grid.appendChild(card);
        });
      });
      view.appendChild(grid);
      return Promise.all(jobs);
    }).catch(function (e) { console.error(e); });
  }

  /* ---------- Kart ekleme/düzenleme ---------- */
  function editCard(card) {
    card = card || {};
    var fields = [
      OM.ui.field({ key: 'name', label: 'Kart adı', required: true, value: card.name, placeholder: 'Örn: Axess Asıl Kart' }),
      OM.ui.field({ key: 'bank', label: 'Banka', required: true, value: card.bank, placeholder: 'Örn: Akbank' }),
      OM.ui.field({
        key: 'last4', label: 'Son 4 hane (isteğe bağlı)', value: card.last4 || '', placeholder: 'Örn: 4242',
        validate: function (v) {
          if (!v) return null;
          if (!/^\d{4}$/.test(v)) return 'Yalnızca 4 hane girin. TAM KART NUMARASI GİRMEYİN.';
          return null;
        },
        hint: 'Güvenlik: tam kart numarası, CVV veya şifre asla kaydedilmez.'
      }),
      OM.ui.field({ key: 'limit', label: 'Kart limiti (₺)', type: 'number', value: OM.kurusToInput(card.limit) }),
      OM.ui.field({ key: 'statementDay', label: 'Ekstre kesim günü (1-31)', required: true, value: card.statementDay || '', placeholder: 'Örn: 10',
        validate: function (v) { var n = parseInt(v, 10); if (!(n >= 1 && n <= 31)) return '1-31 arası olmalı.'; return null; } }),
      OM.ui.field({ key: 'dueDay', label: 'Son ödeme günü (1-31)', required: true, value: card.dueDay || '', placeholder: 'Örn: 25',
        hint: 'Ekstre gününden önceyse bir sonraki aya denk gelir.',
        validate: function (v) { var n = parseInt(v, 10); if (!(n >= 1 && n <= 31)) return '1-31 arası olmalı.'; return null; } }),
      OM.ui.field({ key: 'initialStatementAmount', label: card.id ? 'İlk dönem ekstre borcu (₺) — sonradan düzenlenebilir' : 'Mevcut dönem borcu (₺)', type: 'number', value: OM.kurusToInput(card.initialStatementAmount) }),
      OM.ui.field({ key: 'initialMinimumAmount', label: 'Asgari ödeme tutarı (₺)', type: 'number', value: OM.kurusToInput(card.initialMinimumAmount) }),
      OM.ui.field({ key: 'note', label: 'Açıklama', type: 'textarea', col: 'full', value: card.note || '' })
    ];
    var body = OM.el('div');
    var g = OM.el('div', { class: 'form-grid' });
    fields.forEach(function (f) { g.appendChild(f.wrap); });
    body.appendChild(g);
    body.appendChild(OM.el('div', { class: 'hint', style: 'margin-top:10px' },
      '💡 Yeni ekstre dönemleri ekstre kesim gününe göre otomatik oluşturulur; önceki dönemlerin borcu ve ödeme geçmişi silinmez, kalan borç yeni döneme devreder.'));

    var foot = OM.el('div');
    if (card.id) {
      var del = OM.el('button', { class: 'btn danger' }, '🗑 Kartı Sil');
      del.onclick = function () {
        OM.ui.confirm('Kartı Sil', 'Kart ve tüm dönem kayıtları silinecek. Silmeden önce yedek almanız önerilir. Emin misiniz?', { danger: true, okText: 'Evet, sil' })
          .then(function (yes) {
            if (!yes) return;
            return OM.db.all('card_periods').then(function (pers) {
              var jobs = pers.filter(function (p) { return p.cardId === card.id; })
                .map(function (p) { return OM.db.remove('card_periods', p.id); });
              return Promise.all(jobs);
            }).then(function () { return OM.db.remove('cards', card.id); })
              .then(function () { OM.ui.closeModal(); OM.toast('Kart silindi.', 'ok'); OM.events.emit('data-changed'); render({}); });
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
      var obj = Object.assign({}, card, c.values, {
        limit: c.values.limit || 0,
        initialStatementAmount: c.values.initialStatementAmount || 0,
        initialMinimumAmount: c.values.initialMinimumAmount || 0
      });
      OM.logic.saveCard(obj).then(function () {
        OM.ui.closeModal();
        OM.toast('Kart kaydedildi.', 'ok');
        OM.notify.check();
        render({});
      });
    };
    foot.appendChild(cancel); foot.appendChild(ok);
    OM.ui.openModal({ title: card.id ? '💳 Kartı Düzenle' : '💳 Yeni Kredi Kartı', body: body, foot: foot, wide: true });
  }

  /* ---------- Kart detay ---------- */
  function renderDetail(cardId) {
    var view = document.getElementById('view-cards');
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';
    Promise.all([OM.db.get('cards', cardId), OM.logic.cardSummary(cardId)]).then(function (res) {
      var card = res[0], sm = res[1];
      if (!card) { render({}); return; }
      view.innerHTML = '';

      var head = OM.el('div', { class: 'panel-head' });
      var back = OM.el('button', { class: 'btn sm' }, '‹ Tüm Kartlar');
      back.onclick = function () { render({}); };
      head.appendChild(back);
      head.appendChild(OM.el('h3', { style: 'margin:0;flex:1;font-size:18px' },
        '💳 ' + OM.esc(card.name) + (card.last4 ? ' •••• ' + OM.esc(card.last4) : '') + ' <span class="muted small">' + OM.esc(card.bank || '') + '</span>'));
      var edit = OM.el('button', { class: 'btn sm' }, '✎ Düzenle');
      edit.onclick = function () { editCard(card); };
      head.appendChild(edit);
      var hp = OM.el('div', { class: 'panel' }); hp.appendChild(head); view.appendChild(hp);

      var grid = OM.el('div', { class: 'stat-grid' });
      function sc(cls, l, v) { return OM.el('div', { class: 'stat-card ' + cls }, '<div class="lbl">' + l + '</div><div class="val">' + v + '</div>'); }
      grid.appendChild(sc('danger', 'Toplam Borç', OM.formatKurus(sm.totalDebt)));
      if (card.limit) {
        var avail = Math.max(0, card.limit - sm.totalDebt);
        grid.appendChild(sc('ok', 'Kullanılabilir Limit', OM.formatKurus(avail)));
      }
      if (sm.current) {
        grid.appendChild(sc('info', 'Sonraki Son Ödeme', OM.ui.fmtDate(sm.current.dueDate)));
        grid.appendChild(sc('warn', 'Bu Dönem Kalan', OM.formatKurus(OM.logic.periodBalance(sm.current))));
      }
      view.appendChild(grid);
      if (card.note) view.appendChild(OM.el('div', { class: 'panel small muted' }, '📝 ' + OM.esc(card.note)));

      var tblPanel = OM.el('div', { class: 'panel' }, '<div class="panel-head"><h3>Ekstre Dönemleri</h3><span class="small muted">Tıklayarak ödeme yapabilir, ekstre borcunu güncelleyebilirsiniz.</span></div>');
      var wrap = OM.el('div', { class: 'table-wrap' });
      var tbl = OM.el('table', { class: 'data' });
      tbl.innerHTML = '<thead><tr><th>Ekstre Kesim</th><th>Son Ödeme</th><th class="num">Ekstre Borcu</th>' +
        '<th class="num">Asgari</th><th class="num">Ödenen</th><th class="num">Kalan</th><th>Durum</th></tr></thead>';
      var tb = OM.el('tbody');
      var pers = sm.periods.slice().sort(function (a, b) { return a.statementDate < b.statementDate ? 1 : -1; });
      if (!pers.length) wrap.appendChild(OM.el('div', { class: 'empty' }, 'Dönem kaydı yok.'));
      pers.forEach(function (p) {
        var bal = OM.logic.periodBalance(p);
        var zeroOpen = p.status !== 'closed' && (p.statementAmount || 0) === 0 && (p.paidAmount || 0) === 0;
        var status = p.status === 'closed' ? { label: 'Ödendi', cls: 'st-paid' }
          : zeroOpen ? { label: 'Borç girilmedi', cls: 'st-future' }
          : OM.STATUS_META[OM.dueStatus({ status: 'open', dueDate: p.dueDate })];
        var tr = OM.el('tr', { class: 'row-click' });
        tr.innerHTML =
          '<td>' + OM.ui.fmtDate(p.statementDate) + '</td><td>' + OM.ui.fmtDate(p.dueDate) + '</td>' +
          '<td class="num">' + (zeroOpen ? '<span class="muted">girilmedi</span>' : OM.formatKurus(p.statementAmount || 0)) + '</td>' +
          '<td class="num muted">' + (p.minimumAmount ? OM.formatKurus(p.minimumAmount) : '—') + '</td>' +
          '<td class="num">' + OM.formatKurus(p.paidAmount || 0) + '</td>' +
          '<td class="num"><b>' + (zeroOpen ? '—' : OM.formatKurus(bal)) + '</b></td>' +
          '<td><span class="badge ' + status.cls + '">' + status.label + '</span>' +
          (p.status === 'partial' ? ' <span class="small muted">Kısmi</span>' : '') +
          (zeroOpen ? ' <span class="small muted">— tutarı girmek için tıklayın</span>' : '') + '</td>';
        tr.onclick = function () { OM.payDialog.periodDetail(p.id, function () { renderDetail(cardId); }); };
        tb.appendChild(tr);
      });
      tbl.appendChild(tb); wrap.appendChild(tbl); tblPanel.appendChild(wrap);
      view.appendChild(tblPanel);
    });
  }

  OM.cardsEdit = editCard;
  return { render: render, editCard: editCard };
})());
OM.editCard = function (card) { OM.cardsEdit && OM.cardsEdit(card); };
