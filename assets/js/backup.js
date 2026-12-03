/* =========================================================
 * ÖDEME MERKEZİ - backup.js
 * JSON dışa aktarma / geri yükleme (doğrulamalı), CSV dışa
 * aktarma, yedekleme hatırlatması, sunucu modunda otomatik
 * ayna (exports/otomatik-yedek.json).
 * ========================================================= */
'use strict';
OM.backup = (function () {

  function stamp() {
    var d = new Date();
    return d.getFullYear() + OM.pad2(d.getMonth() + 1) + OM.pad2(d.getDate()) +
      '_' + OM.pad2(d.getHours()) + OM.pad2(d.getMinutes());
  }

  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- JSON DIŞA AKTARMA ---------- */
  function exportJson(autoMark) {
    return OM.db.exportAll().then(function (data) {
      data.__app = 'ODEME_MERKEZI';
      data.__version = 1;
      data.__exportedAt = new Date().toISOString();
      var name = 'odeme-merkezi-yedek_' + stamp() + '.json';
      downloadText(name, JSON.stringify(data, null, 2));
      OM.settings.set({ lastBackupAt: Date.now() });
      mirror(data);
      OM.events.emit('backup-done');
      if (!autoMark) OM.toast('Yedek indirildi: ' + name + ' (backups klasörüne kaydetmeyi unutmayın)', 'ok', 6500);
      return data;
    });
  }

  /* ---------- DOĞRULAMA + GERİ YÜKLEME ---------- */
  var REQUIRED_STORES = ['cards', 'card_periods', 'records', 'payments', 'notifyLog'];

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') return 'Dosya JSON nesnesi değil.';
    if (obj.__app !== 'ODEME_MERKEZI') return 'Bu dosya Ödeme Merkezi yedeği değil (başlık eksik/yanlış).';
    for (var i = 0; i < REQUIRED_STORES.length; i++) {
      var s = REQUIRED_STORES[i];
      if (obj[s] && !Array.isArray(obj[s])) return s + ' bölümü bozuk (liste olmalı).';
    }
    var total = 0;
    REQUIRED_STORES.forEach(function (st) { total += (obj[st] || []).length; });
    if (total === 0 && !obj.meta) return 'Dosyada hiç kayıt yok — boş veya bozuk dosya.';
    // id tutarlılığı: kayıtların id'si olmalı
    var bad = null;
    REQUIRED_STORES.forEach(function (st) {
      (obj[st] || []).forEach(function (o) {
        if (!o || typeof o.id !== 'string' || !o.id) bad = st + ' içinde idsize kayıt var.';
      });
    });
    if (bad) return bad;
    return null;
  }

  function importFromFile(file) {
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onerror = function () { reject(new Error('Dosya okunamadı.')); };
      rd.onload = function () {
        var obj;
        try { obj = JSON.parse(rd.result); }
        catch (e) { reject(new Error('JSON çözümlenemedi: dosya bozuk görünüyor. Mevcut verilerinize dokunulmadı.')); return; }
        var err = validateBackup(obj);
        if (err) { reject(new Error(err + ' Mevcut verilerinize dokunulmadı.')); return; }
        resolve(obj);
      };
      rd.readAsText(file, 'utf-8');
    });
  }

  // Geri yükleme akışı: (varsayılan) önce MEVCUT verinin yedeğini indir,
  // sonra değiştir. skipPreBackup: veritabanı boşken (flash bellek taşıma)
  // gereksiz indirme yapma.
  function restoreFromData(obj, opts) {
    opts = opts || {};
    var once = opts.skipPreBackup
      ? Promise.resolve(null)
      : exportJson(true).then(function (currentBackup) {
          downloadText('geri-yukleme-oncesi_' + stamp() + '.json', JSON.stringify(currentBackup, null, 2));
          return currentBackup;
        });
    return once.then(function () {
      // id'ye göre birleştirme: aynı id => dosyadaki kazanır (çoğalma önlenir)
      return OM.db.replaceAll({
        cards: dedupe(obj.cards), card_periods: dedupe(obj.card_periods),
        records: dedupe(obj.records), payments: dedupe(obj.payments),
        notifyLog: dedupe(obj.notifyLog), docs: dedupe(obj.docs),
        meta: dedupe(obj.meta)
      });
    }).then(function () {
      return OM.logic.generateAll();
    }).then(function () {
      OM.events.emit('data-changed');
      OM.toast(opts.skipPreBackup
        ? 'Veriler klasör yedeğinden geri yüklendi.'
        : 'Veriler geri yüklendi. Önceki verilerinizin yedeği otomatik indirildi.', 'ok', 7000);
    });
  }

  function dedupe(rows) {
    var seen = {}, out = [];
    (rows || []).forEach(function (o) {
      if (o && o.id && !seen[o.id]) { seen[o.id] = 1; out.push(o); }
    });
    return out;
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = (v === null || v === undefined) ? '' : String(v);
    if (/[";\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function exportCsv(kind) {
    return Promise.all([OM.db.all('records'), OM.db.all('payments'), OM.db.all('cards'), OM.db.all('card_periods')])
      .then(function (res) {
        var recs = res[0], pays = res[1], cards = res[2], pers = res[3];
        var rows = [];
        if (kind === 'payments') {
          rows.push(['Tarih', 'Tür', 'Kayıt', 'Tutar_TL', 'Yöntem', 'Açıklama']);
          var cardById = {}; cards.forEach(function (c) { cardById[c.id] = c; });
          var perById = {}; pers.forEach(function (p) { perById[p.id] = p; });
          pays.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (p) {
            var name = '';
            if (p.targetType === 'record') {
              var r = recs.filter(function (x) { return x.id === p.targetId; })[0];
              name = r ? r.name : '(silinmiş kayıt)';
            } else {
              var pe = perById[p.targetId];
              var c = pe && cardById[pe.cardId];
              name = (c ? c.name : 'Kart') + ' ekstre ' + (pe ? pe.statementDate : '');
            }
            rows.push([p.date, p.targetType === 'record' ? 'Kayıt' : 'Kart Dönemi', name,
              (p.amount / 100).toFixed(2).replace('.', ','), OM.logic.PAY_METHODS[p.method] || p.method, p.note || '']);
          });
        } else {
          rows.push(['Tür', 'Kategori', 'Ad', 'Kurum', 'Son Ödeme', 'Tutar_TL', 'Ödenen_TL', 'Durum', 'Açıklama']);
          recs.forEach(function (r) {
            rows.push([
              (OM.KIND_META[r.kind] || {}).label || r.kind, r.category || '', r.name, r.institution || '',
              r.dueDate, ((r.amount || 0) / 100).toFixed(2).replace('.', ','),
              ((r.paidAmount || 0) / 100).toFixed(2).replace('.', ','),
              (OM.STATUS_META[OM.dueStatus(r)] || {}).label || r.status, r.note || ''
            ]);
          });
          pers.forEach(function (p) {
            var c = cardById[p.cardId] || {};
            rows.push(['Kredi Kartı', 'Kredi Kartı', (c.name || '') + ' ekstre', c.bank || '', p.dueDate,
              ((p.statementAmount || 0) / 100).toFixed(2).replace('.', ','),
              ((p.paidAmount || 0) / 100).toFixed(2).replace('.', ','),
              p.status === 'closed' ? 'Ödendi' : ((OM.STATUS_META[OM.dueStatus({ status: 'open', dueDate: p.dueDate })] || {}).label || ''),
              p.note || '']);
          });
        }
        var csv = '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
        var name = (kind === 'payments' ? 'odeme-gecmisi' : 'tum-kayitlar') + '_' + stamp() + '.csv';
        downloadText(name, csv, 'text/csv;charset=utf-8');
        OM.toast('CSV indirildi: ' + name, 'ok');
      });
  }

  /* ---------- YEDEK HATIRLATMASI ---------- */
  function checkBackupReminder() {
    var s = OM.settings.all();
    if (!s.firstRun) return;
    var days = s.backupReminderDays || 7;
    var last = s.lastBackupAt || 0;
    if (!last) {
      OM.toast('⚠️ Henüz yedek almadınız. Yedekleme ve Ayarlar bölümünden JSON yedeği oluşturun.', 'warn', 9000);
      return;
    }
    var age = (Date.now() - last) / 86400000;
    if (age > days) {
      OM.toast('⚠️ Son yedeklemeden ' + Math.floor(age) + ' gün geçmiş. Yedek almanız önerilir.', 'warn', 9000);
    }
  }

  /* ---------- OTOMATİK AYNA (yalnızca start.bat sunucu modunda) ---------- */
  var mirrorT = null;
  var serverAvailable = false;
  function probeServer() {
    if (location.protocol === 'file:' || typeof fetch === 'undefined') return Promise.resolve(false);
    return fetch('api/ping').then(function (r) { return r.ok; }).catch(function () { return false; })
      .then(function (ok) { serverAvailable = ok; return ok; });
  }
  function mirror(data) {
    if (!serverAvailable || !OM.settings.all().autoMirror) return;
    try {
      fetch('api/autosave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .catch(function () {});
    } catch (e) {}
  }
  function startAutoMirror() {
    probeServer().then(function (ok) {
      if (!ok) return;
      var pending = false;
      OM.events.on('data-changed', function () {
        if (pending) return;
        pending = true;
        clearTimeout(mirrorT);
        mirrorT = setTimeout(function () {
          pending = false;
          OM.db.exportAll().then(mirror).catch(function () {});
        }, 5000);
      });
      // kapatırken son durum
      window.addEventListener('beforeunload', function () {
        if (!OM.settings.all().autoMirror) return;
        try {
          // sendBeacon JSON gövdesi senkron gönderim için
          OM.db.exportAll().then(function (d) {
            navigator.sendBeacon('api/autosave', new Blob([JSON.stringify(d)], { type: 'application/json' }));
          });
        } catch (e) {}
      });
    });
  }

  /* ---------- TAŞINABİLİRLİK (flash bellek / başka PC) ---------- */

  // Proje klasöründeki (backups/ + exports/) yedek listesi — sunucu modunda
  function listFolderBackups() {
    if (!serverAvailable || typeof fetch === 'undefined') return Promise.resolve([]);
    return fetch('api/backups').then(function (r) {
      return r.ok ? r.json() : { files: [] };
    }).then(function (j) { return j.files || []; })
      .catch(function () { return []; });
  }

  // Yedeği İNDİRMEK yerine doğrudan projenin backups/ klasörüne yazar
  function saveToProjectBackups() {
    return OM.db.exportAll().then(function (data) {
      if (serverAvailable && typeof fetch !== 'undefined') {
        return fetch('api/backup', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        }).then(function (r) { return r.json(); }).then(function (j) {
          if (!j.ok) throw new Error(j.error || 'Sunucuya yazılamadı');
          OM.settings.set({ lastBackupAt: Date.now() });
          OM.events.emit('backup-done');
          OM.toast('Yedek proje klasörüne kaydedildi: backups/' + j.file, 'ok', 6500);
          return j.file;
        }).catch(function (e) {
          OM.toast('Klasöre yazılamadı (' + e.message + '); tarayıcıya indiriliyor.', 'warn', 6000);
          return exportJson();
        });
      }
      OM.toast('Sunucu modu değil: yedek tarayıcıya indirildi — indirilen dosyayı backups klasörüne taşıyın.', 'warn', 7000);
      return exportJson();
    });
  }

  // Sunucu modunda: günde bir kez otomatik kalıcı yedek (flash hep güncel kalsın)
  function dailyAutoBackup() {
    if (!serverAvailable || typeof fetch === 'undefined' || !OM.settings.all().autoMirror) return;
    var today = OM.todayStr();
    var last = null;
    try { last = localStorage.getItem('om_daily_backup'); } catch (e) {}
    if (last === today) return;
    OM.db.exportAll().then(function (data) {
      // BOŞ veritabanını yedek olarak YAZMA (güvenlik: eski iyi yedeklerin üstünü örter)
      var dolu = (data.cards || []).length + (data.card_periods || []).length +
                 (data.records || []).length + (data.payments || []).length;
      if (!dolu) return null;
      return fetch('api/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      }).then(function (r) {
        if (r.ok) {
          try { localStorage.setItem('om_daily_backup', today); } catch (e) {}
          OM.settings.set({ lastBackupAt: Date.now() });
          OM.events.emit('backup-done');
        }
      });
    }).catch(function () {});
  }

  // Boş veritabanıyla açıldıysa: klasördeki en son yedeği öner (taşıma senaryosu)
  function maybeOfferFolderRestore() {
    Promise.all([OM.db.all('records'), OM.db.all('cards'), OM.db.all('payments')])
      .then(function (res) {
        var empty = (res[0].length + res[1].length + res[2].length) === 0;
        if (!empty) return null;
        if (location.protocol === 'file:' || !serverAvailable) {
          setTimeout(function () {
            OM.toast('Bu bilgisayarda veri yok. Flash bellekteki ODEME_MERKEZI\\backups dosyasını "Yedekleme ve Ayarlar" sayfasından geri yükleyin.', 'warn', 10000);
          }, 1500);
          return null;
        }
        return listFolderBackups().then(function (files) {
          if (!files.length) {
            setTimeout(function () {
              OM.toast('Bu bilgisayarda veri yok ve klasörde yedek dosyası bulunamadı.', 'warn', 8000);
            }, 1500);
            return null;
          }
          // En yeni GEÇERLI (bos olmayan) yedegi bul — eski/boş dosyalar atlanır
          function deneye(i) {
            if (i >= files.length) {
              setTimeout(function () {
                OM.toast('Klasörde geçerli (boş olmayan) yedek bulunamadı.', 'warn', 8000);
              }, 1500);
              return;
            }
            var f = files[i];
            fetch(f.url).then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
              var obj = null, err = 'okunamadi';
              try { obj = JSON.parse(txt); err = validateBackup(obj); } catch (e) { err = e.message; }
              if (err) { deneye(i + 1); return; }   // boş/bozuk → sıradakini dene
              var zaman = f.exportedAt ? OM.formatDateTime(new Date(f.exportedAt).getTime()) : f.name;
              OM.ui.confirm('Veri bulunamadı',
                'Bu bilgisayarda henüz kayıt yok. Proje klasöründeki en son geçerli yedek (' + zaman +
                ') otomatik geri yüklensin mi?', { okText: 'Evet, geri yükle' })
                .then(function (yes) {
                  if (!yes) return;
                  restoreFromData(obj, { skipPreBackup: true }).then(function () {
                    OM.settings.set({ firstRun: true });
                    return OM.db.exportAll().then(mirror);
                  }).catch(function (e) { OM.toast('Geri yükleme başarısız: ' + e.message, 'err', 8000); });
                });
            }).catch(function () { deneye(i + 1); });
          }
          deneye(0);
        });
      });
  }

  return {
    exportJson: exportJson, importFromFile: importFromFile, restoreFromData: restoreFromData,
    validateBackup: validateBackup, exportCsv: exportCsv, checkBackupReminder: checkBackupReminder,
    probeServer: probeServer, startAutoMirror: startAutoMirror, stamp: stamp,
    listFolderBackups: listFolderBackups, saveToProjectBackups: saveToProjectBackups,
    dailyAutoBackup: dailyAutoBackup, maybeOfferFolderRestore: maybeOfferFolderRestore
  };
})();
