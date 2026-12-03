/* =========================================================
 * ÖDEME MERKEZİ - pay-dialog.js
 * Ortak diyaloglar: ödeme yap / kısmi ödeme, ödeme geçmişi,
 * kayıt ve kart dönemi detay ekranları, belge iliştirme.
 * ========================================================= */
'use strict';
OM.payDialog = (function () {

  /* ---------- Ödeme yap / kısmi ödeme ---------- */
  // target: {type:'record'|'card_period', id}, info: {name, remaining, amount}
  function openPayment(target, info, onDone) {
    var fields = [
      OM.ui.field({
        key: 'amount', label: 'Ödenecek tutar (₺)', type: 'number', required: true, col: 'full',
        value: info.remaining ? OM.kurusToInput(info.remaining) : '',
        hint: info.remaining ? 'Kalan borç: ' + OM.formatKurus(info.remaining) +
          ' — daha az tutar girerek kısmi ödeme yapabilirsiniz.' : 'Tutar giriniz.',
        validate: function (v) {
          if (v === null || v <= 0) return 'Sıfırdan büyük bir tutar giriniz.';
          return null;
        }
      }),
      OM.ui.field({ key: 'date', label: 'Gerçek ödeme tarihi', type: 'date', required: true, value: OM.todayStr() }),
      OM.ui.field({
        key: 'method', label: 'Ödeme yöntemi', type: 'select', required: true,
        value: 'eft',
        options: Object.keys(OM.logic.PAY_METHODS).map(function (k) {
          return { value: k, label: OM.logic.PAY_METHODS[k] };
        })
      }),
      OM.ui.field({ key: 'note', label: 'Açıklama', type: 'textarea', col: 'full' })
    ];
    var body = OM.el('div');
    body.appendChild(OM.el('p', { class: 'muted small', style: 'margin-top:0' },
      OM.esc(info.name) + (info.remaining ? ' — kalan: <b>' + OM.formatKurus(info.remaining) + '</b>' : '')));
    var g = OM.el('div', { class: 'form-grid' });
    fields.forEach(function (f) { g.appendChild(f.wrap); });
    body.appendChild(g);
    if (info.remaining) {
      var quick = OM.el('div', { class: 'small', style: 'margin-top:8px' },
        'Hızlı: ');
      [0.25, 0.5, 1].forEach(function (frac) {
        var b = OM.el('button', { class: 'btn sm', type: 'button' },
          frac === 1 ? 'Tamamı' : '%' + (frac * 100));
        b.onclick = function () { fields[0].input.value = OM.kurusToInput(Math.round(info.remaining * frac)); };
        quick.appendChild(b);
      });
      body.appendChild(quick);
    }

    var foot = OM.el('div');
    var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
    var ok = OM.el('button', { class: 'btn primary' }, 'Ödemeyi Kaydet');
    cancel.onclick = function () { OM.ui.closeModal(); };
    ok.onclick = function () {
      var c = OM.ui.collect(fields);
      if (!c.ok) return;
      OM.logic.addPayment(target, {
        amountKurus: c.values.amount, date: c.values.date,
        method: c.values.method, note: c.values.note, allowZero: false
      }).then(function (pay) {
        OM.ui.closeModal();
        var msg = 'Ödeme kaydedildi: ' + OM.formatKurus(pay.amount);
        if (pay.amount < c.values.amount) msg += ' (kalan borç kadar uygulanıp kapandı)';
        OM.toast(msg, 'ok');
        if (onDone) onDone();
      }).catch(function (e) {
        OM.toast(e.message, 'err', 6000);
      });
    };
    foot.appendChild(cancel); foot.appendChild(ok);
    OM.ui.openModal({ title: '💸 Ödeme Yap: ' + info.name, body: body, foot: foot, narrow: false });
  }

  /* ---------- Ödeme geçmişi (hedef bazlı) ---------- */
  function openHistory(target, name, onDone) {
    OM.logic.paymentsFor(target.type, target.id).then(function (pays) {
      var body = OM.el('div');
      if (!pays.length) {
        body.innerHTML = '<div class="empty">Bu kayıt için ödeme yapılmamış.</div>';
      } else {
        var wrap = OM.el('div', { class: 'table-wrap' });
        var tbl = OM.el('table', { class: 'data' });
        tbl.innerHTML = '<thead><tr><th>Tarih</th><th>Tutar</th><th>Yöntem</th><th>Açıklama</th><th></th></tr></thead>';
        var tb = OM.el('tbody');
        pays.forEach(function (p) {
          var tr = OM.el('tr');
          tr.innerHTML =
            '<td>' + OM.ui.fmtDate(p.date) + '</td>' +
            '<td class="num">' + OM.formatKurus(p.amount) + '</td>' +
            '<td>' + OM.esc(OM.logic.PAY_METHODS[p.method] || p.method) + '</td>' +
            '<td class="muted small">' + OM.esc(p.note || '') + '</td>';
          var td = OM.el('td');
          var ed = OM.el('button', { class: 'btn sm', type: 'button' }, '✎');
          ed.title = 'Ödeme tarihini/tutarını değiştir';
          ed.onclick = function () {
            editPayment(p, function () {
              OM.ui.closeModal();
              openHistory(target, name, onDone);
            });
          };
          td.appendChild(ed);
          var del = OM.el('button', { class: 'btn sm danger', type: 'button' }, 'Sil');
          del.onclick = function () {
            OM.ui.confirm('Ödemeyi Sil', 'Bu ödeme kaydı silinecek. Kalan borç yeniden hesaplanacak. Emin misiniz?', { danger: true, okText: 'Evet, sil' })
              .then(function (yes) {
                if (!yes) return;
                return OM.logic.deletePayment(p.id).then(function () {
                  OM.toast('Ödeme silindi, bakiye güncellendi.', 'ok');
                  OM.ui.closeModal();
                  if (onDone) onDone();
                });
              });
          };
          td.appendChild(del);
          tr.appendChild(td);
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
        wrap.appendChild(tbl);
        body.appendChild(wrap);
      }
      OM.ui.openModal({
        title: '🧷 Ödeme Geçmişi: ' + name, body: body,
        foot: (function () {
          var f = OM.el('div');
          var cl = OM.el('button', { class: 'btn' }, 'Kapat');
          cl.onclick = function () { OM.ui.closeModal(); if (onDone) onDone(); };
          f.appendChild(cl); return f;
        })()
      });
    });
  }

  /* ---------- Ödeme kaydını düzenle ---------- */
  function editPayment(p, onDone) {
    var fields = [
      OM.ui.field({ key: 'date', label: 'Ödeme tarihi', type: 'date', required: true, value: p.date }),
      OM.ui.field({ key: 'amount', label: 'Ödenen tutar (₺)', type: 'number', required: true, value: OM.kurusToInput(p.amount),
        validate: function (v) { if (v === null || v <= 0) return 'Sıfırdan büyük tutar girin.'; return null; } }),
      OM.ui.field({ key: 'method', label: 'Yöntem', type: 'select', value: p.method,
        options: Object.keys(OM.logic.PAY_METHODS).map(function (k) { return { value: k, label: OM.logic.PAY_METHODS[k] }; }) }),
      OM.ui.field({ key: 'note', label: 'Açıklama', type: 'textarea', col: 'full', value: p.note || '' })
    ];
    var body = OM.el('div');
    var g = OM.el('div', { class: 'form-grid' });
    fields.forEach(function (f) { g.appendChild(f.wrap); });
    body.appendChild(g);
    body.appendChild(OM.el('div', { class: 'hint', style: 'margin-top:8px' },
      'Değişiklik sonrası hedef kaydın kalan borcu otomatik yeniden hesaplanır.'));
    var foot = OM.el('div');
    var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
    cancel.onclick = function () { OM.ui.closeModal(); onDone(); };
    var ok = OM.el('button', { class: 'btn primary' }, 'Kaydet');
    ok.onclick = function () {
      var c = OM.ui.collect(fields);
      if (!c.ok) return;
      OM.logic.updatePayment(p.id, {
        date: c.values.date, amountKurus: c.values.amount, method: c.values.method, note: c.values.note
      }).then(function () {
        OM.ui.closeModal();
        OM.toast('Ödeme kaydı güncellendi, bakiye yeniden hesaplandı.', 'ok');
        onDone();
      }).catch(function (e) { OM.toast(e.message, 'err', 6000); });
    };
    foot.appendChild(cancel); foot.appendChild(ok);
    OM.ui.openModal({ title: '✎ Ödeme Kaydını Düzenle', body: body, foot: foot });
  }

  /* ---------- Belge iliştirme ---------- */
  function attachDoc(targetKey, currentDocId, cb) {
    var body = OM.el('div');
    var inp = OM.el('input', { type: 'file' });
    body.appendChild(OM.el('p', { class: 'small muted', style: 'margin-top:0' },
      'Dekont/belge seçin (en fazla 1,5 MB — uygulamaya gömülü saklanır).'));
    body.appendChild(inp);
    var foot = OM.el('div');
    var rm = OM.el('button', { class: 'btn danger' }, 'Belgeyi Kaldır');
    rm.style.display = currentDocId ? '' : 'none';
    rm.onclick = function () { OM.db.remove('docs', currentDocId).then(function () {
      cb(null); OM.ui.closeModal(); OM.toast('Belge kaldırıldı.', 'ok');
    }); };
    var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
    cancel.onclick = function () { OM.ui.closeModal(); };
    var ok = OM.el('button', { class: 'btn primary' }, 'Yükle');
    ok.onclick = function () {
      var f = inp.files && inp.files[0];
      if (!f) { OM.toast('Dosya seçilmedi.', 'warn'); return; }
      if (f.size > 1500000) { OM.toast('Dosya 1,5 MB sınırını aşıyor. exports/documents klasörüne koyup yolunu açıklamaya yazabilirsiniz.', 'err', 6000); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var doc = { id: OM.uid('doc'), name: f.name, mime: f.type, size: f.size, at: Date.now(), data: rd.result };
        OM.db.put('docs', doc).then(function () {
          cb(doc.id); OM.ui.closeModal(); OM.toast('Belge iliştirildi: ' + f.name, 'ok');
        });
      };
      rd.readAsDataURL(f);
    };
    foot.appendChild(rm); foot.appendChild(OM.el('span', { style: 'flex:1' }));
    foot.appendChild(cancel); foot.appendChild(ok);
    OM.ui.openModal({ title: '📎 Belge / Dekont İliştir', body: body, foot: foot, narrow: true });
  }

  function docLink(docId) {
    if (!docId) return null;
    var a = OM.el('a', { href: '#', class: 'small' }, '📎 Belgeyi indir / görüntüle');
    a.onclick = function (ev) {
      ev.preventDefault();
      OM.db.get('docs', docId).then(function (d) {
        if (!d) { OM.toast('Belge bulunamadı.', 'err'); return; }
        var a2 = document.createElement('a');
        a2.href = d.data; a2.download = d.name;
        document.body.appendChild(a2); a2.click(); a2.remove();
      });
    };
    return a;
  }

  /* ---------- KAYIT DETAYI (fatura/vergi/rutin örnek) ---------- */
  function recordDetail(recordId, onDone) {
    OM.db.get('records', recordId).then(function (rec) {
      if (!rec) { OM.toast('Kayıt bulunamadı.', 'err'); return; }
      var remaining = Math.max(0, (rec.amount || 0) - (rec.paidAmount || 0));
      var status = OM.dueStatus(rec);
      var meta = OM.STATUS_META[status] || OM.STATUS_META.open;
      var body = OM.el('div');

      var dl = OM.el('dl', { class: 'kv' });
      function row(k, v) { dl.appendChild(OM.el('dt', {}, k)); dl.appendChild(OM.el('dd', {}, v)); }
      row('Tür', OM.esc((OM.KIND_META[rec.kind] || {}).label || rec.kind) + (rec.category ? ' / ' + OM.esc(rec.category) : ''));
      if (rec.institution) row('Kurum', OM.esc(rec.institution));
      if (rec.accountNo) row('Abone/Referans No', OM.esc(rec.accountNo));
      row('Son ödeme tarihi', '<b>' + OM.formatDateLong(rec.dueDate) + '</b>');
      row('Tutar', OM.formatKurus(rec.amount || 0));
      if (rec.paidAmount) row('Ödenen', OM.formatKurus(rec.paidAmount));
      if (rec.status !== 'paid') row('Kalan', '<b>' + OM.formatKurus(remaining) + '</b>');
      row('Durum', '<span class="badge ' + meta.cls + '">' + meta.label + '</span>');
      if (rec.periodLabel) row('Dönem', OM.esc(rec.periodLabel));
      if (rec.paidDate) row('Ödeme tarihi', OM.ui.fmtDate(rec.paidDate));
      if (rec.note) row('Açıklama', OM.esc(rec.note));
      body.appendChild(dl);
      var link = docLink(rec.docId);
      if (link) body.appendChild(link);

      if (rec.amount && rec.amount > 0 && !remaining) {
        body.appendChild(OM.el('p', { class: 'small muted' }, 'Bu kayıt tamamen ödenmiş görünüyor; tekrar ödeme eklemek için ödeme geçmişinden mevcut ödemeyi silip yeniden girebilirsiniz.'));
      }
      var foot = OM.el('div');
      foot.style.flexWrap = 'wrap';
      function fbtn(label, cls, fn) {
        var b = OM.el('button', { class: 'btn sm ' + cls, type: 'button' }, label);
        b.onclick = fn; foot.appendChild(b); return b;
      }
      if (remaining > 0 && rec.status !== 'cancelled' && rec.status !== 'paid') {
        fbtn('💸 Ödeme Yap', 'primary', function () {
          OM.ui.closeModal();
          openPayment({ type: 'record', id: rec.id },
            { name: rec.name, remaining: remaining }, function () { refreshAll(rec); });
        });
      }
      fbtn('🧷 Ödeme Geçmişi', '', function () {
        OM.ui.closeModal();
        openHistory({ type: 'record', id: rec.id }, rec.name, function () { refreshAll(rec); });
      });
      if (!rec.recurrence || rec.parentId) {
        fbtn('✎ Kaydı düzenle', '', function () {
          OM.ui.closeModal();
          OM.recordForm(rec.kind, rec, { onSaved: function () { if (onDone) onDone(); OM.ui.refresh(); } });
        });
      }
      fbtn('📎 Belge', '', function () {
        attachDoc('record:' + rec.id, rec.docId, function (docId) {
          rec.docId = docId || null;
          OM.db.put('records', rec).then(function () { OM.events.emit('data-changed'); });
        });
      });
      if (rec.status !== 'paid' && rec.status !== 'cancelled') {
        fbtn('✔ Ödendi işaretle', '', function () {
          var amt = rec.amount || 0;
          if (amt > 0 && (rec.paidAmount || 0) < amt) {
            OM.logic.addPayment({ type: 'record', id: rec.id },
              { amountKurus: amt - (rec.paidAmount || 0), date: OM.todayStr(), method: 'other', note: 'Manuel ödendi işareti', allowZero: true })
              .then(function () { OM.ui.closeModal(); refreshAll(rec); });
          } else {
            rec.status = 'paid'; rec.paidDate = OM.todayStr();
            OM.db.put('records', rec).then(function () { OM.ui.closeModal(); OM.events.emit('data-changed'); refreshAll(rec); });
          }
        });
        fbtn('🚫 İptal Et', 'danger', function () {
          OM.ui.confirm('Kaydı İptal Et', 'Kayıt iptal edilecek, hatırlatmalar duracak. Emin misiniz?', { danger: true, okText: 'İptal et' })
            .then(function (yes) {
              if (!yes) return;
              rec.status = 'cancelled'; rec.updatedAt = Date.now();
              return OM.db.put('records', rec).then(function () {
                OM.toast('Kayıt iptal edildi.', 'ok');
                OM.ui.closeModal(); OM.events.emit('data-changed'); refreshAll(rec);
              });
            });
        });
      }
      var closeB = OM.el('button', { class: 'btn' }, 'Kapat');
      closeB.onclick = function () { OM.ui.closeModal(); if (onDone) onDone(); };
      foot.appendChild(OM.el('span', { style: 'flex:1' }));
      foot.appendChild(closeB);

      OM.ui.openModal({ title: '📄 ' + rec.name, body: body, foot: foot });
    });
  }

  /* ---------- KART DÖNEMİ DETAYI ---------- */
  function periodDetail(periodId, onDone) {
    Promise.all([OM.db.get('card_periods', periodId), OM.db.all('cards'), OM.db.all('card_periods')]).then(function (res) {
      var p = res[0];
      if (!p) { OM.toast('Dönem bulunamadı.', 'err'); return; }
      var card = res[1].filter(function (c) { return c.id === p.cardId; })[0] || {};
      var siblings = res[2].filter(function (x) { return x.cardId === p.cardId; })
        .sort(function (a, b) { return a.statementDate < b.statementDate ? -1 : 1; });
      var idx = siblings.findIndex(function (x) { return x.id === p.id; });
      var prev = idx > 0 ? siblings[idx - 1] : null;
      var prevBal = prev ? OM.logic.periodBalance(prev) : 0;
      var bal = OM.logic.periodBalance(p);
      var zeroOpen = p.status !== 'closed' && (p.statementAmount || 0) === 0 && (p.paidAmount || 0) === 0;
      var status = p.status === 'closed' ? 'paid' : (zeroOpen ? 'future' : OM.dueStatus({ status: 'open', dueDate: p.dueDate }));
      var meta = OM.STATUS_META[status];
      var body = OM.el('div');
      var dl = OM.el('dl', { class: 'kv' });
      function row(k, v) { dl.appendChild(OM.el('dt', {}, k)); dl.appendChild(OM.el('dd', {}, v)); }
      row('Kart', OM.esc(card.name || '—') + (card.bank ? ' — ' + OM.esc(card.bank) : ''));
      row('Ekstre kesim tarihi', OM.ui.fmtDate(p.statementDate));
      row('Son ödeme tarihi', '<b>' + OM.formatDateLong(p.dueDate) + '</b>');
      row('Ekstre borcu', OM.formatKurus(p.statementAmount || 0));
      if (prev) {
        row('Önceki dönem (' + OM.ui.fmtDate(prev.statementDate) + ') kalanı',
          prevBal > 0 ? '<b style="color:var(--danger)">' + OM.formatKurus(prevBal) + '</b> <span class="small muted">— bu tutar önceki dönemde açık kaldığı sürece toplam borçta görünür ve silinmez</span>' : 'kapalı ✔');
      }
      if (p.minimumAmount) row('Asgari ödeme', OM.formatKurus(p.minimumAmount));
      row('Ödenen', OM.formatKurus(p.paidAmount || 0));
      row('Bu dönem kalan borç', '<b>' + OM.formatKurus(bal) + '</b>');
      row('Ödeme durumu', '<span class="badge ' + meta.cls + '">' +
        (zeroOpen ? 'Borç girilmedi' : meta.label) + '</span>' +
        (p.status === 'partial' ? ' — Kısmi Ödeme' : '') +
        (zeroOpen ? ' <span class="small muted">— "Ekstre borcunu düzenle" ile güncel tutarı girin; hatırlatmalar o zaman başlar</span>' : ''));
      if (p.note) row('Açıklama', OM.esc(p.note));
      body.appendChild(dl);

      var foot = OM.el('div');
      if (bal > 0) {
        var payBtn = OM.el('button', { class: 'btn primary sm' }, '💸 Ödeme Yap');
        payBtn.onclick = function () {
          OM.ui.closeModal();
          openPayment({ type: 'card_period', id: p.id },
            { name: (card.name || 'Kart') + ' — ' + OM.ui.fmtDate(p.statementDate) + ' ekstresi', remaining: bal },
            function () { if (onDone) onDone(); OM.events.emit('data-changed'); });
        };
        foot.appendChild(payBtn);
      }
      var editBtn = OM.el('button', { class: 'btn sm' }, '✎ Ekstre tutarını düzenle');
      editBtn.onclick = function () {
        OM.ui.prompt('Ekstre Borcu', 'Dönem ekstre borcu (₺) — fatura tutarı değişebildiği için güncelleyebilirsiniz:', OM.kurusToInput(p.statementAmount), { type: 'number' })
          .then(function (val) {
            if (val === null) return;
            if (val === null || val < 0) { OM.toast('Geçersiz tutar.', 'err'); return; }
            p.statementAmount = val; p.updatedAt = Date.now();
            OM.logic.refreshPeriodStatus(p.id).then(function () {
              OM.toast('Ekstre borcu güncellendi.', 'ok');
              OM.ui.closeModal();
              if (onDone) onDone(); OM.events.emit('data-changed');
            });
          });
      };
      foot.appendChild(editBtn);
      var histBtn = OM.el('button', { class: 'btn sm' }, '🧷 Ödemeler');
      histBtn.onclick = function () {
        OM.ui.closeModal();
        openHistory({ type: 'card_period', id: p.id }, (card.name || 'Kart') + ' ekstresi', onDone);
      };
      foot.appendChild(histBtn);
      foot.appendChild(OM.el('span', { style: 'flex:1' }));
      var closeB = OM.el('button', { class: 'btn' }, 'Kapat');
      closeB.onclick = function () { OM.ui.closeModal(); if (onDone) onDone(); };
      foot.appendChild(closeB);
      OM.ui.openModal({ title: '💳 Ekstre Dönemi', body: body, foot: foot });
    });
  }

  function refreshAll(rec) {
    OM.notify.check();
    OM.events.emit('data-changed');
    if (OM.ui.getCurrent() === 'dashboard' || true) OM.ui.refresh();
  }

  return {
    openPayment: openPayment, openHistory: openHistory,
    recordDetail: recordDetail, periodDetail: periodDetail,
    attachDoc: attachDoc, docLink: docLink
  };
})();
