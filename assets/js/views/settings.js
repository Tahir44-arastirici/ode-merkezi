/* =========================================================
 * ÖDEME MERKEZİ - views/settings.js
 * Yedekleme (JSON/CSV), geri yükleme (doğrulamalı + otomatik
 * ön yedek), tema, hatırlatma tercih özeti, tehlikeli işlemler.
 * ========================================================= */
'use strict';
OM.ui.register('settings', (function () {

  function render() {
    var view = document.getElementById('view-settings');
    view.innerHTML = '';
    var s = OM.settings.all();

    // Veri durumu
    Promise.all([OM.db.all('records'), OM.db.all('payments'), OM.db.all('cards'), OM.db.all('card_periods')])
      .then(function (res) {
        var p0 = OM.el('div', { class: 'panel' });
        p0.innerHTML = '<div class="panel-head"><h3>🗄️ Veri Durumu</h3></div>';
        var grid = OM.el('div', { class: 'stat-grid' });
        function sc(l, v) { return OM.el('div', { class: 'stat-card' }, '<div class="lbl">' + l + '</div><div class="val" style="font-size:18px">' + v + '</div>'); }
        grid.appendChild(sc('Kayıt (fatura/vergi/rutin)', res[0].length));
        grid.appendChild(sc('Ödeme işlemi', res[1].length));
        grid.appendChild(sc('Kredi kartı', res[2].length));
        grid.appendChild(sc('Ekstre dönemi', res[3].length));
        p0.appendChild(grid);
        p0.appendChild(OM.el('div', { class: 'small muted' },
          'Veritabanı sürücüsü: <b>' + OM.db.driver + '</b> — veriler bu bilgisayarda, tarayıcının IndexedDB ' +
          'depolama alanında saklanır; silinmediği sürece kalıcıdır. Son yedek: <b>' +
          (s.lastBackupAt ? OM.formatDateTime(s.lastBackupAt) : 'hiç yedek alınmadı!') + '</b>'));
        view.appendChild(p0);
      });

    // Yedekleme paneli
    var p1 = OM.el('div', { class: 'panel' });
    p1.innerHTML = '<div class="panel-head"><h3>💾 Yedekleme</h3>' +
      '<span class="small muted">Tüm veriler tek JSON dosyasına yazılır. exports/ ve backups/ klasörlerini düzenli aralıklarla USB/bulut kopyasıyla destekleyin.</span></div>';
    var row1 = OM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' });
    var exJ = OM.el('button', { class: 'btn primary' }, '⬇ Tüm Verileri Yedekle (JSON)');
    exJ.onclick = function () { OM.backup.exportJson(); };
    row1.appendChild(exJ);
    var exR = OM.el('button', { class: 'btn' }, '⬇ Kayıtlar CSV');
    exR.onclick = function () { OM.backup.exportCsv('records'); };
    row1.appendChild(exR);
    var exP = OM.el('button', { class: 'btn' }, '⬇ Ödeme Geçmişi CSV');
    exP.onclick = function () { OM.backup.exportCsv('payments'); };
    row1.appendChild(exP);
    var exFolder = OM.el('button', { class: 'btn' }, '💾 Yedeği proje backups klasörüne yaz');
    exFolder.title = 'Sunucu modunda doğrudan klasöre yazar; diğer modda tarayıcıya indirir';
    exFolder.onclick = function () { OM.backup.saveToProjectBackups(); };
    row1.appendChild(exFolder);
    p1.appendChild(row1);

    var row2 = OM.el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px' });
    var fileIn = OM.el('input', { type: 'file', accept: '.json,application/json' });
    fileIn.style.maxWidth = '280px';
    var restoreBtn = OM.el('button', { class: 'btn danger' }, '⬆ JSON Yedekten Geri Yükle');
    restoreBtn.onclick = function () {
      var f = fileIn.files && fileIn.files[0];
      if (!f) { OM.toast('Önce bir yedek dosyası seçin.', 'warn'); return; }
      OM.ui.confirm('Geri Yükleme', 'Mevcut TÜM veriler seçilen yedekle değiştirilecek. ' +
        'Güvenlik için mevcut verilerinizin yedeği otomatik indirilecektir. Devam edilsin mi?',
      { danger: true, okText: 'Kontrol et ve yükle' }).then(function (yes) {
        if (!yes) return;
        OM.backup.importFromFile(f).then(function (obj) {
          return OM.ui.confirm('Dosya geçerli ✔',
            'Dosya doğrulandı. Yükleme onaylanıyor — mevcut veriler yedeklenip değiştirilecek.',
            { okText: 'Evet, geri yükle' }).then(function (y2) {
              if (!y2) return null;
              return OM.backup.restoreFromData(obj);
            });
        }).catch(function (e) {
          OM.toast('Geri yükleme reddedildi: ' + e.message, 'err', 9000);
        });
      });
    };
    row2.appendChild(fileIn); row2.appendChild(restoreBtn);
    p1.appendChild(row2);
    var fset = OM.el('fieldset', { class: 'fset', style: 'margin-top:14px' });
    fset.appendChild(OM.el('legend', {}, 'Otomatik yedek hatırlatması'));
    var fRem = OM.ui.field({ key: 'rem', label: 'Kaç günde bir yedek almam hatırlatılsın?', type: 'number', value: s.backupReminderDays });
    fset.appendChild(fRem.wrap);
    var fAuto = OM.ui.field({ key: 'auto', label: 'Sunucu modunda değişiklikleri exports/otomatik-yedek.json dosyasına da yaz', type: 'checkbox' });
    fAuto.input.checked = !!s.autoMirror;
    fset.appendChild(fAuto.wrap);
    var saveRem = OM.el('button', { class: 'btn sm primary', style: 'margin-top:8px' }, 'Kaydet');
    saveRem.onclick = function () {
      OM.settings.set({ backupReminderDays: fRem.getValue() || 7, autoMirror: fAuto.getValue() });
      OM.toast('Ayarlar kaydedildi.', 'ok');
    };
    fset.appendChild(saveRem);
    p1.appendChild(fset);
    view.appendChild(p1);

    // Google Takvim paneli
    var pG = OM.el('div', { class: 'panel' });
    pG.innerHTML = '<div class="panel-head"><h3>📅 Google Takvim</h3></div>' +
      '<p class="small muted">Son ödeme tarihlerini ve ödenecek kart/fatura bilgilerini bir takvim dosyası (.ics) olarak dışa aktarın; ' +
      'Google Takvim\'de "İçe aktarma" ile yükleyin. Hatırlatıcılar (7/3/1 gün, ödeme günü) etkinliklere gömülür. ' +
      'Dosya tamamen bu bilgisayarda üretilir.</p>';
    var gRow = OM.el('div');
    var gcalBtn = OM.el('button', { class: 'btn primary' }, '📅 Google Takvim Dosyası Oluştur (.ics)');
    gcalBtn.onclick = function () { OM.gcal.exportDialog(); };
    gRow.appendChild(gcalBtn);
    pG.appendChild(gRow);
    view.appendChild(pG);

    // Genel ayarlar
    var p2 = OM.el('div', { class: 'panel' });
    p2.innerHTML = '<div class="panel-head"><h3>🎨 Görünüm ve Format</h3></div>';
    var g2 = OM.el('div', { class: 'form-grid' });
    var fTh = OM.ui.field({ key: 'th', label: 'Tema', type: 'select', options: [{ value: 'dark', label: 'Koyu' }, { value: 'light', label: 'Açık' }], value: s.theme });
    var fFmt = OM.ui.field({ key: 'fmt', label: 'Tarih biçimi', type: 'select', options: [{ value: 'DD.MM.YYYY', label: 'GG.AA.YYYY' }, { value: 'YYYY-MM-DD', label: 'YYYY-AA-GG' }], value: s.dateFormat });
    fTh.input.onchange = function () { OM.settings.set({ theme: fTh.getValue() }); OM.ui.applyTheme(fTh.getValue()); };
    fFmt.input.onchange = function () { OM.settings.set({ dateFormat: fFmt.getValue() }); OM.toast('Tarih biçimi güncellendi.', 'ok'); };
    g2.appendChild(fTh.wrap); g2.appendChild(fFmt.wrap);
    p2.appendChild(g2);
    view.appendChild(p2);

    // Tehlikeli bölge
    var p3 = OM.el('div', { class: 'panel', style: 'border-color:var(--danger)' });
    p3.innerHTML = '<div class="panel-head"><h3 style="color:var(--danger)">⚠️ Tehlikeli İşlemler</h3>' +
      '<span class="small muted">Önce JSON yedeği alın!</span></div>';
    var wipe = OM.el('button', { class: 'btn danger' }, '🗑 Tüm Verileri Sil (sıfırla)');
    wipe.onclick = function () {
      OM.ui.confirm('TÜM VERİLERİ SİL', 'Tüm kartlar, kayıtlar, ödemeler ve bildirimler kalıcı olarak silinecek. ' +
        'Bu işlem geri alınamaz — yedeğiniz yoksa veriler gider. Onaylıyor musunuz?',
      { danger: true, okText: 'Önce JSON yedeği al, sonra sıfırla' }).then(function (yes) {
        if (!yes) return;
        OM.backup.exportJson(true).then(function (data) {
          return OM.ui.confirm('Yedek indirildi ✔',
            '"odeme-merkezi-yedek_*.json" dosyasını INDIRDIKTEN sonra sıfırlamayı onaylayın.',
            { danger: true, okText: 'Evet, şimdi sıfırla' }).then(function (y2) {
              if (!y2) return;
              return OM.db.replaceAll({}).then(function () {
                OM.settings.set({ firstRun: false });
                OM.toast('Tüm veriler silindi. Kurulum sihirbazı tekrar çalışacak.', 'ok', 6000);
                setTimeout(function () { location.reload(); }, 1500);
              });
            });
        });
      });
    };
    p3.appendChild(wipe);
    view.appendChild(p3);

    // Uygulama bilgisi
    var p4 = OM.el('div', { class: 'panel small muted' });
    p4.innerHTML = '<b>Ödeme Merkezi v1.0</b> — tamamen yerel, çevrimdışı çalışır. ' +
      'Kart numarası/CVV/şifre asla istenmez ve saklanmaz. Veriler: tarayıcı IndexedDB + ayarlar LocalStorage. ' +
      'Güncellemede veriler silinmez (şema sürümü korunduğu sürece).';
    view.appendChild(p4);
  }

  return { render: render };
})());
