/* =========================================================
 * ÖDEME MERKEZİ - views/notifications.js
 * Bildirim geçmişi, okundu işaretleme, tarayıcı izni,
 * hatırlatma tercihleri.
 * ========================================================= */
'use strict';
OM.ui.register('notifications', (function () {

  function render() {
    var view = document.getElementById('view-notifications');
    view.innerHTML = '<p class="muted">Yükleniyor…</p>';

    var settings = OM.settings.all();
    // Tercihler paneli
    var p0 = OM.el('div', { class: 'panel' });
    p0.innerHTML = '<div class="panel-head"><h3>⚙️ Hatırlatma Tercihleri</h3></div>';
    var g = OM.el('div', { class: 'form-grid' });
    var fEn = OM.ui.field({ key: 'en', label: 'Hatırlatmalar aktif', type: 'checkbox' });
    fEn.input.checked = settings.reminders.enabled !== false;
    var fDays = OM.ui.field({ key: 'days', label: 'Kaç gün önce (virgülle)', value: (settings.reminders.daysBefore || []).join(', ') });
    var fDo = OM.ui.field({ key: 'do', label: 'Ödeme gününde hatırlat', type: 'checkbox' });
    fDo.input.checked = !!settings.reminders.dayOf;
    var fOver = OM.ui.field({ key: 'over', label: 'Gecikmeden kaç gün sonra uyar (virgülle)', value: (settings.reminders.afterOverdue || [1, 3]).join(', ') });
    [fEn, fDays, fDo, fOver].forEach(function (f) { g.appendChild(f.wrap); });
    p0.appendChild(g);
    var saveRow = OM.el('div', { style: 'display:flex;gap:10px;margin-top:10px;flex-wrap:wrap' });
    var save = OM.el('button', { class: 'btn primary' }, 'Tercihleri Kaydet');
    save.onclick = function () {
      var days = fDays.getValue().split(',').map(function (x) { return parseInt(x.trim(), 10); }).filter(function (x) { return x > 0 && x <= 365; });
      var over = fOver.getValue().split(',').map(function (x) { return parseInt(x.trim(), 10); }).filter(function (x) { return x > 0 && x <= 365; });
      OM.settings.set({
        reminders: { enabled: fEn.getValue(), daysBefore: days.length ? days : [7, 3, 1], dayOf: fDo.getValue(), afterOverdue: over.length ? over : [1, 3] }
      });
      OM.toast('Tercihler kaydedildi. Örnek: son ödeme 15.12 ise → ' +
        (days.length ? days : [7, 3, 1]).map(function (d) { return OM.formatDateShort(OM.addDays('2026-12-15', -d)); }).join(', ') +
        ' ve 15.12.2026 günlerinde hatırlatılır.', 'ok', 9000);
      OM.notify.check();
    };
    saveRow.appendChild(save);
    var perm = OM.el('button', { class: 'btn' }, '🖥️ Tarayıcı bildirimi izni iste');
    perm.onclick = function () {
      OM.notify.requestBrowserPermission(function (p) {
        if (p === 'granted') OM.toast('Tarayıcı bildirimleri açıldı.', 'ok');
        else if (p === 'unsupported') OM.toast('Bu tarayıcı/dosya modu bildirim API sini desteklemiyor; uygulama içi uyarılar çalışır.', 'warn', 7000);
        else OM.toast('Bildirim izni verilmedi; uygulama içi uyarılar çalışmaya devam eder.', 'warn');
      });
    };
    saveRow.appendChild(perm);
    var checkBtn = OM.el('button', { class: 'btn' }, '⟳ Şimdi kontrol et');
    checkBtn.onclick = function () {
      OM.notify.check().then(function (n) {
        OM.toast(n ? n + ' yeni hatırlatma oluşturuldu.' : 'Yeni hatırlatma yok. Takip eden günlerde yine otomatik kontrol edilir.', 'ok', 5000);
        render();
      });
    };
    saveRow.appendChild(checkBtn);
    p0.appendChild(saveRow);
    p0.appendChild(OM.el('div', { class: 'hint', style: 'margin-top:10px' },
      'Not: Tarayıcı kapalıyken bu sayfa çalışmaz. Windows açıkken oturum açılışında kontrol için helper klasöründeki "Kayitli gorev kur.bat" dosyasını kullanın (README dosyasında anlatılıyor).'));
    view.appendChild(p0);

    // Bildirim geçmişi
    OM.notify.listAll().then(function (list) {
      var p = OM.el('div', { class: 'panel' });
      var head = OM.el('div', { class: 'panel-head' });
      head.innerHTML = '<h3 style="flex:1">🔔 Bildirim Geçmişi (' + list.length + ')</h3>';
      var allBtn = OM.el('button', { class: 'btn sm' }, 'Hepsini okundu işaretle');
      allBtn.onclick = function () { OM.notify.markAllRead().then(render); };
      head.appendChild(allBtn);
      var clr = OM.el('button', { class: 'btn sm danger' }, 'Geçmişi temizle');
      clr.onclick = function () {
        OM.ui.confirm('Bildirim Geçmişi', 'Tüm bildirim geçmişi silinecek. Emin misiniz?', { danger: true, okText: 'Temizle' })
          .then(function (y) { if (y) return OM.notify.clearLog().then(render); });
      };
      head.appendChild(clr);
      p.appendChild(head);
      if (!list.length) p.appendChild(OM.el('div', { class: 'empty' }, 'Henüz bildirim yok. Yaklaşan ödemeleriniz için hatırlatmalar otomatik oluşur.'));
      list.forEach(function (n) {
        var row = OM.el('div', { class: 'ntf' + (n.read ? '' : ' unread') });
        row.innerHTML = '<div class="ntf-main"><b>' + OM.esc(n.title) + '</b>' +
          '<div class="small">' + OM.esc(n.message) + '</div>' +
          '<div class="ntf-time">' + OM.formatDateTime(n.at) + '</div></div>';
        if (!n.read) {
          var b = OM.el('button', { class: 'btn sm' }, 'Okundu');
          b.onclick = function () { OM.notify.markRead(n.id).then(render); };
          row.appendChild(b);
        }
        var goB = OM.el('button', { class: 'btn sm' }, 'Kaydı aç');
        goB.onclick = function () {
          if (n.targetType === 'card_period') OM.payDialog.periodDetail(n.targetId, render);
          else OM.payDialog.recordDetail(n.targetId, render);
        };
        row.appendChild(goB);
        p.appendChild(row);
      });
      view.appendChild(p);
    });
  }

  return { render: render };
})());
