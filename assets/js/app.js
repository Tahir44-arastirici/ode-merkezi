/* =========================================================
 * ÖDEME MERKEZİ - app.js
 * Başlatma: veritabanı, tema, navigasyon, global arama,
 * kurulum sihirbazı, tekrar üretimi, hatırlatma motoru.
 * ========================================================= */
'use strict';
(function () {

  function setDbStatus() {
    var el = document.getElementById('db-status');
    if (el) {
      el.textContent = OM.db.driver === 'indexeddb'
        ? '✅ Veritabanı: IndexedDB (kalıcı)'
        : '⚠️ Bellek modu — veriler kapanınca silinir! (IndexedDB açılamadı)';
    }
  }
  function setBackupStatus() {
    var el = document.getElementById('backup-status');
    var s = OM.settings.all();
    if (el) el.textContent = s.lastBackupAt ? 'Son yedek: ' + OM.formatDateShort(
      new Date(s.lastBackupAt).getFullYear() + '-' +
      String(new Date(s.lastBackupAt).getMonth() + 1).padStart(2, '0') + '-' +
      String(new Date(s.lastBackupAt).getDate()).padStart(2, '0')) : 'Yedek: hiç alınmadı';
  }

  function boot() {
    var s = OM.settings.all();
    OM.ui.applyTheme(s.theme || 'dark');
    document.getElementById('topbar-date').textContent = '📆 ' + OM.formatDateLong(OM.todayStr());

    // Navigasyon
    document.getElementById('main-nav').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-view]');
      if (b) OM.ui.go(b.getAttribute('data-view'));
    });
    document.getElementById('hamburger').onclick = function () {
      document.getElementById('sidebar').classList.toggle('open');
    };
    document.getElementById('theme-toggle').onclick = OM.ui.toggleTheme;
    document.getElementById('btn-new-payment').onclick = function () { OM.newPaymentDialog(); };
    document.getElementById('btn-bell').onclick = function () { OM.ui.go('notifications'); };

    // Global arama
    var gs = document.getElementById('global-search');
    gs.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        OM.ui.go('history');
        setTimeout(function () {
          var inp = document.querySelector('#view-history input[type=search]');
          if (inp) {
            // history görünümünün kendi durum değişkenine yazmak için input olayı tetikle
            inp.value = gs.value;
            inp.dispatchEvent(new Event('input'));
          }
        }, 120);
      }
    });

    // Rozetler
    function paintBadge(n) {
      var nb = document.getElementById('nav-badge');
      var dot = document.getElementById('bell-dot');
      if (nb) { nb.style.display = n ? '' : 'none'; nb.textContent = n; }
      if (dot) { dot.style.display = n ? '' : 'none'; dot.textContent = n > 9 ? '9+' : n; }
    }
    OM.notify.onUnreadChange(paintBadge);

    // Veri değişimlerinde görünümleri tazele
    OM.events.on('data-changed', function () {
      OM.ui.refresh();
      setBackupStatus();
    });
    OM.events.on('notifications-changed', function () {
      if (OM.ui.getCurrent() === 'notifications') OM.ui.refresh();
    });

    // Veritabanını aç
    OM.db.init().then(function (driver) {
      setDbStatus();
      setBackupStatus();

      // İlk açılış: sihirbaz
      var settings = OM.settings.all();
      if (!settings.firstRun) {
        OM.ui.showWizard();
      }

      // Tekrarlayan kayıtların gelecek örneklerini üret + bildirimleri kontrol et
      return OM.logic.generateAll();
    }).then(function () {
      OM.notify.start();
      OM.backup.checkBackupReminder();
      OM.backup.startAutoMirror();
      OM.backup.probeServer().then(function (ok) {
        if (ok) {
          var el = document.getElementById('db-status');
          el.textContent += ' · Otomatik yedekleme aktif ✔';
          OM.backup.dailyAutoBackup();
          OM.events.on('data-changed', function () { OM.backup.dailyAutoBackup(); });
        }
        // Bu bilgisayarda veri yoksa klasördeki yedeği geri yüklemeyi öner
        OM.backup.maybeOfferFolderRestore();
      });
      // Son görünümü geri yükle
      var last = 'dashboard';
      try { last = localStorage.getItem('om_last_view') || 'dashboard'; } catch (e) {}
      OM.ui.go(last);
    }).catch(function (e) {
      console.error(e);
      OM.toast('Uygulama başlatma hatası: ' + e.message, 'err', 10000);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
