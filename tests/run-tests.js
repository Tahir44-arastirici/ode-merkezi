/* =========================================================
 * ÖDEME MERKEZİ - tests/run-tests.js
 * Uygulamanın GERÇEK js dosyalarını Node içinde yükleyip
 * işlev senaryolarını test eder (20 senaryo).
 * Çalıştırma:  node tests/run-tests.js
 * ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

/* ---------- Tarayıcı ortami taklidi (minimal) ---------- */
let lsData = {};
const localStorageStub = {
  getItem: k => (k in lsData ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
const sandbox = {
  console, Promise, Date, Math, JSON, Intl, parseInt, parseFloat, isNaN,
  isFinite, String, Number, Object, Array, Map, Set, RegExp, Error, setTimeout,
  localStorage: localStorageStub,
  location: { protocol: 'file:' },
  window: {},
  fetch: () => Promise.reject(new Error('yok')),
  Blob: class Blob { constructor(parts) { this.parts = parts; } },
  URL: { createObjectURL: () => 'blob:stub', revokeObjectURL: () => {} },
  FileReader: class FileReader {
    readAsText(file) { this.result = file.__content; if (this.onload) this.onload(); }
  },
  document: {
    createElement: () => ({ style: {}, click() {}, remove() {}, appendChild() {} }),
    body: { appendChild() {} },
    getElementById: () => null
  }
};
vm.createContext(sandbox);

/* ---------- Modülleri yükle ---------- */
['assets/js/utils.js', 'assets/js/db.js', 'assets/js/logic.js',
  'assets/js/notify.js', 'assets/js/backup.js', 'assets/js/gcal.js'].forEach(f => {
  const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
});
const OM = sandbox.OM;
OM.toast = function () {}; // test ortamında sessiz bildirim
OM.db.memoryOnly = true; // testte bellek modu

/* ---------- Test çerçevesi ---------- */
let pass = 0, fail = 0;
const results = [];
function t(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { pass++; results.push('GEÇTİ   ✔ ' + name); })
    .catch(e => { fail++; results.push('KALDI   ✘ ' + name + '  →  ' + (e && e.message || e)); });
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert hatası'); }
function eqKurus(a, b, msg) {
  assert(a === b, (msg || '') + ' beklenen ' + OM.formatKurus(b) + ', gelen ' + OM.formatKurus(a));
}

(async function main() {
  await OM.db.init();
  await OM.db.replaceAll({});

  /* 1. Yeni kredi kartı ekleme */
  await t('1. Yeni kredi kartı ekleme + dönem üretimi', async () => {
    const card = await OM.logic.saveCard({
      name: 'Test Kart', bank: 'TestBank', last4: '4242',
      limit: 100000000, statementDay: 10, dueDay: 25,
      initialStatementAmount: 2500000, initialMinimumAmount: 500000
    }, '2026-11-27');
    assert(card.id, 'id yok');
    const periods = (await OM.db.all('card_periods')).filter(p => p.cardId === card.id);
    assert(periods.length >= 1, 'dönem üretilmedi');
    const p0 = periods[0];
    eqKurus(p0.statementAmount, 2500000, 'ilk ekstre borcu:');
    // ekstre 10 Kasım 2026, son ödeme 25 Kasım 2026 (dueDay > statementDay → aynı ay)
    assert(p0.dueDate === '2026-11-25', 'son ödeme yanlış: ' + p0.dueDate);
  });

  /* 2. Ekstre/son ödeme günü hesapları (29-31 dahil) */
  await t('2. Ekstre kesim ve son ödeme tarihi hesaplamaları', async () => {
    // ekstre 28, ödeme 10 → son ödeme bir sonraki ay
    let d = OM.logic.computeDueDate(2026, 10, 28, 10);
    assert(d === '2026-12-10', 'ay sınırı: ' + d);
    // ekstre 31 Ocak (2028 artık değil, Şubat 28): kesim 31 Ocak, ödeme günü 9 → 9 Şubat
    d = OM.logic.computeDueDate(2028, 0, 31, 9);
    assert(d === '2028-02-09', 'şubat 9: ' + d);
    // kesim 30 Kasım, ödeme günü 31 → 31 Aralık
    d = OM.logic.computeDueDate(2026, 10, 30, 31);
    assert(d === '2026-12-31', '31 aralık: ' + d);
    // kesim 31 Ocak 2028, ödeme 31 → Şubat'ta 31 yok → 29 Şubat (2028 artık)
    d = OM.logic.computeDueDate(2028, 0, 31, 31);
    assert(d === '2028-02-29', 'artık yıl kırpma: ' + d);
    // kart: ekstre günü 31 → dönem üretilirken ay sonları kırpmalı
    const c = await OM.logic.saveCard({ name: 'Ay Sonu Kart', bank: 'B', statementDay: 31, dueDay: 15 }, '2026-02-10');
    const ps = (await OM.db.all('card_periods')).filter(p => p.cardId === c.id).sort((a, b) => a.statementDate < b.statementDate ? -1 : 1);
    assert(ps[0].statementDate === '2026-01-31', 'ocak 31 kesim: ' + ps[0].statementDate);
    assert(ps[1].statementDate === '2026-02-28', 'şubat 28 kesim (kırpma): ' + ps[1].statementDate);
    assert(ps[1].dueDate === '2026-03-15', 'şubat ekstresi son ödemesi 15 mart: ' + ps[1].dueDate);
  });

  /* 3. Kısmi ödeme ve kalan borcun doğru hesaplanması */
  let card1, period1;
  await t('3. Kredi kartına kısmi ödeme — ekstre 25.000, ödeme 10.000 → kalan 15.000', async () => {
    const cards = await OM.db.all('cards');
    card1 = cards.find(c => c.name === 'Test Kart');
    period1 = (await OM.db.all('card_periods'))
      .filter(p => p.cardId === card1.id).sort((a, b) => a.statementDate < b.statementDate ? -1 : 1)[0];
    // Asgari kontrol senaryosu: 5.000 asgari — 10.000 öde
    await OM.logic.addPayment({ type: 'card_period', id: period1.id },
      { amountKurus: 1000000, date: '2026-11-20', method: 'eft' });
    let p = await OM.db.get('card_periods', period1.id);
    eqKurus(p.paidAmount, 1000000, 'ödenen:');
    eqKurus(OM.logic.periodBalance(p), 1500000, 'kalan 15.000 olmalı:');
    assert(p.status === 'partial', 'durum partial olmalı: ' + p.status);
    // 2. kısmi: 7.500,50 → kalan 7.499,50
    await OM.logic.addPayment({ type: 'card_period', id: period1.id },
      { amountKurus: 750050, date: '2026-11-22', method: 'credit' });
    p = await OM.db.get('card_periods', period1.id);
    eqKurus(OM.logic.periodBalance(p), 749950, 'kalan 7.499,50:');
    // kapanışa kalan
    await OM.logic.addPayment({ type: 'card_period', id: period1.id },
      { amountKurus: 749950, date: '2026-11-25', method: 'debit' });
    p = await OM.db.get('card_periods', period1.id);
    assert(p.status === 'closed', 'dönem kapanmalı: ' + p.status);
  });

  /* 4. Ödeme üst sınırı: kalanın üstünde ödeme kalan kadar uygulanır */
  await t('4. Kalan borçtan büyük ödeme — tutar kalana kırpılır', async () => {
    const rec = await OM.logic.saveRecord({ kind: 'bill', category: 'Elektrik', name: 'Kırpmalık', institution: 'X', amount: 100000, dueDate: '2026-12-05' }, '2026-11-27');
    const pay = await OM.logic.addPayment({ type: 'record', id: rec.id }, { amountKurus: 999999999, date: '2026-11-27', method: 'cash' });
    eqKurus(pay.amount, 100000, 'uygulanan tutar:');
    const r2 = await OM.db.get('records', rec.id);
    assert(r2.status === 'paid', 'paid olmalı');
  });

  /* 5. Elektrik faturası: değişken tutar, aylık kayıt */
  await t('5. Elektrik faturası ekleme ve tutarın sonraki ay değişmesi', async () => {
    const nov = await OM.logic.saveRecord({ kind: 'bill', category: 'Elektrik', name: 'Elektrik', institution: 'Enerjisa', amount: 120000, dueDate: '2026-11-15', periodLabel: 'Kasım 2026' }, '2026-11-01');
    await OM.logic.addPayment({ type: 'record', id: nov.id }, { amountKurus: 120000, date: '2026-11-14', method: 'eft' });
    const dec = await OM.logic.saveRecord({ kind: 'bill', category: 'Elektrik', name: 'Elektrik', institution: 'Enerjisa', amount: 145000, dueDate: '2026-12-15', periodLabel: 'Aralık 2026' }, '2026-11-27');
    const n = await OM.db.get('records', nov.id);
    const d = await OM.db.get('records', dec.id);
    eqKurus(n.amount, 120000, 'kasım:'); eqKurus(d.amount, 145000, 'aralık:');
    assert(n.status === 'paid' && d.status === 'open', 'durumlar');
  });

  /* 6. Aylık tekrarlayan fatura üretimi + duplicate koruması */
  await t('6. Aylık tekrarlayan fatura — örnek üretimi ve tekilleştirme', async () => {
    const tpl = await OM.logic.saveRecord({
      kind: 'bill', category: 'İnternet', name: 'İnternet (tekrarlayan)', institution: 'TTNet',
      amount: 60000, dueDate: '2026-11-20', recurrence: { freq: 'monthly', startDate: '2026-11-20', enabled: true }
    }, '2026-11-27');
    let insts = (await OM.db.all('records')).filter(r => r.parentId === tpl.id);
    assert(insts.length >= 2, 'en az kasım-aralık örnekleri: ' + insts.length);
    const dates = insts.map(i => i.dueDate).sort();
    assert(new Set(dates).size === dates.length, 'aynı tarihe çift örnek var!');
    const before = insts.length;
    await OM.logic.generateOccurrences(tpl, '2026-11-27'); // tekrar çalıştır
    insts = (await OM.db.all('records')).filter(r => r.parentId === tpl.id);
    assert(insts.length === before, 'ikinci üretim örnek çoğalttı: ' + before + '→' + insts.length);
  });

  /* 7. MTV taksitleri (taksit asistanının hesap mantığı) */
  await t('7. MTV taksitleri — eşit bölme, kuruş farkı son taksite', async () => {
    const total = 999957; // 9.999,57 TL — 2'ye tam bölünmez
    const cnt = 2, gap = 6;
    const each = Math.floor(total / cnt);
    const t1 = await OM.logic.saveRecord({ kind: 'tax', category: 'Motorlu Taşıtlar Vergisi (MTV)', name: 'MTV 2026 — 1. Taksit', amount: each, dueDate: '2026-01-31', installmentNo: '1', installmentCount: '2' }, '2026-11-27');
    const amt2 = total - each;
    const d2 = OM.addMonths('2026-01-31', gap, true);
    assert(d2 === '2026-07-31', 'temmuz tarihi: ' + d2);
    const t2 = await OM.logic.saveRecord({ kind: 'tax', category: 'Motorlu Taşıtlar Vergisi (MTV)', name: 'MTV 2026 — 2. Taksit', amount: amt2, dueDate: d2, installmentNo: '2', installmentCount: '2' }, '2026-11-27');
    const r1 = await OM.db.get('records', t1.id), r2 = await OM.db.get('records', t2.id);
    eqKurus(r1.amount + r2.amount, total, 'taksitler toplamı ana parayı vermeli:');
    assert(r1.id !== r2.id, 'taksitler bağımsız kayıt olmalı');
    // 1. taksiyi öde → 2. etkilenmez
    await OM.logic.addPayment({ type: 'record', id: r1.id }, { amountKurus: r1.amount, date: '2026-01-30', method: 'eft' });
    const r2b = await OM.db.get('records', r2.id);
    assert(r2b.status === 'open', '2. taksit bağımsız kalmalı');
  });

  /* 8. Yıllık abonelik */
  await t('8. Yıllık abonelik — bir sonraki yıl tarihi (artık yıl dahil)', async () => {
    const tpl = await OM.logic.saveRecord({
      kind: 'routine', category: 'Dijital Abonelik', name: 'Yıllık Abonelik',
      amount: 99900, recurrence: { freq: 'yearly', startDate: '2026-11-30', enabled: true }
    }, '2026-11-27');
    assert(tpl.dueDate === '2026-11-30', 'başlangıç: ' + tpl.dueDate);
    assert(OM.addMonths('2028-02-29', 12, true) === '2029-02-28', '29 şubat + 12 ay → 28 şubat: ' + OM.addMonths('2028-02-29', 12, true));
    const inst = (await OM.db.all('records')).filter(r => r.parentId === tpl.id);
    assert(inst.some(i => i.dueDate === '2026-11-30'), 'ilk yıl örneği üretilmeli');
  });

  /* 9. Hatırlatma kuralları: 7/3/1 gün + ödeme günü + gecikme */
  var suRec;
  async function firesOnRec(recId, today) {
    var before = (await OM.db.all('notifyLog')).filter(function (l) { return l.targetId === recId; }).length;
    await OM.notify.check(today);
    var after = (await OM.db.all('notifyLog')).filter(function (l) { return l.targetId === recId; }).length;
    return after - before;
  }
  await t('9. Hatırlatma zamanlaması — 15.12 için 8, 12, 14 ve 15.12 + gecikme', async () => {
    suRec = await OM.logic.saveRecord({ kind: 'bill', category: 'Su', name: 'Su Faturası', institution: 'İSKİ', amount: 80000, dueDate: '2026-12-15' }, '2026-11-27');
    assert(await firesOnRec(suRec.id, '2026-12-07') === 0, '7. gün: hatırlatma yok');
    assert(await firesOnRec(suRec.id, '2026-12-08') === 1, '8 aralık 7 gün kaldı');
    assert(await firesOnRec(suRec.id, '2026-12-12') === 1, '12 aralık 3 gün kaldı');
    assert(await firesOnRec(suRec.id, '2026-12-14') === 1, '14 aralık yarın son gün');
    assert(await firesOnRec(suRec.id, '2026-12-15') === 1, '15 aralık bugün son gün');
    assert(await firesOnRec(suRec.id, '2026-12-16') === 1, 'gecikme +1');
    assert(await firesOnRec(suRec.id, '2026-12-18') === 1, 'gecikme +3');
  });

  /* 10. Aynı bildirim tekrar etmez */
  await t('10. Aynı bildirimin tekrar tekrar gönderilmemesi', async () => {
    const first = await OM.notify.check('2026-12-08');
    assert(first === 0, '8 aralık için hiç yeni bildirim üretilmemeli, gelen: ' + first);
    const again = await OM.notify.check('2026-12-08');
    assert(again === 0, 'üçüncü kontrol de sessiz kalmalı');
    assert(await firesOnRec(suRec.id, '2026-12-14') === 0, 'aynı gün tekrar denemesi sessiz');
  });

  /* 11. Gecikmiş ödemenin tespiti */
  await t('11. Gecikmiş ödemenin tespiti', async () => {
    const rec = await OM.logic.saveRecord({ kind: 'tax', category: 'Trafik Cezası', name: 'Trafik Cezası', amount: 250000, dueDate: '2026-11-20' }, '2026-11-27');
    const r = await OM.db.get('records', rec.id);
    assert(OM.dueStatus(r, '2026-11-27') === 'overdue', 'overdue olmalı');
    const stats = await OM.logic.dashboardStats('2026-11-27');
    assert(stats.overdueList.some(o => o.id === r.id), 'panoda gecikmiş listesinde olmalı');
    assert(stats.overdueAmount >= 250000, 'gecikmiş toplam hesaplanmalı');
  });

  /* 12. Ödeme yapılınca hatırlatma kapanır */
  await t('12. Ödeme yapıldığında hatırlatmanın kapanması', async () => {
    const rec = await OM.logic.saveRecord({ kind: 'bill', category: 'Doğalgaz', name: 'Doğalgaz Kapama Testi', amount: 90000, dueDate: '2027-01-10' }, '2026-11-27');
    assert(await firesOnRec(rec.id, '2027-01-09') === 1, 'önce hatırlatma üretmeli');
    await OM.logic.addPayment({ type: 'record', id: rec.id }, { amountKurus: 90000, date: '2027-01-09', method: 'auto' });
    const paid = await OM.db.get('records', rec.id);
    assert(paid.status === 'paid', 'paid: ' + paid.status);
    // ödeme günü ve sonrası: bu kayıt için yeni bildirim üretilmemeli
    assert(await firesOnRec(rec.id, '2027-01-10') === 0, 'ödendi — ödeme günü bildirimi gelmemeli');
    assert(await firesOnRec(rec.id, '2027-01-11') === 0, 'ödendi — gecikme bildirimi gelmemeli');
  });

  /* 13. Ödeme geçmişine kayıt eklenmesi */
  await t('13. Ödeme geçmişine kayıt ekleme + silmede bakiye geri hesabı', async () => {
    const rec = await OM.logic.saveRecord({ kind: 'routine', category: 'Spor Salonu', name: 'Spor Salonu', amount: 150000, dueDate: '2026-12-01' }, '2026-11-27');
    const pay = await OM.logic.addPayment({ type: 'record', id: rec.id }, { amountKurus: 50000, date: '2026-11-28', method: 'cash', note: 'peşin' });
    let pays = await OM.logic.paymentsFor('record', rec.id);
    assert(pays.length === 1 && pays[0].note === 'peşin', 'geçmiş kaydı');
    await OM.logic.deletePayment(pay.id);
    pays = await OM.logic.paymentsFor('record', rec.id);
    assert(pays.length === 0, 'silindi');
    const r = await OM.db.get('records', rec.id);
    eqKurus(r.paidAmount, 0, 'bakiye geri alınmalı:');
    assert(r.status === 'open', 'durum open dönmeli');
  });

  /* 14. Aylık/yıllık rapor toplamları */
  await t('14. Aylık ve yıllık rapor hesapları', async () => {
    const stats = await OM.logic.dashboardStats('2026-11-27');
    // bu ay ödenen: test ödemelerinden 2026-11 tarihli olanlar
    const pays = await OM.db.all('payments');
    let novPaid = 0;
    pays.forEach(p => { if (p.date.slice(0, 7) === '2026-11') novPaid += p.amount; });
    eqKurus(stats.monthPaid, novPaid, 'bu ay ödenen:');
    const rep = await OM.logic.reportData(2026, '2026-11-27');
    assert(rep.monthlyPaid['2026-11'] === novPaid, 'rapor aylık toplamı');
    assert(rep.cardDebts.length >= 1, 'kart borçları raporda');
    const card1Debt = rep.cardDebts.find(d => d.name === 'Test Kart');
    eqKurus(card1Debt.debt, 0, 'test kart kapandı:');
  });

  /* 15. JSON yedekleme doğrulaması */
  let backupData;
  await t('15. JSON yedekleme (exportAll + doğrulama)', async () => {
    backupData = await OM.db.exportAll();
    assert(backupData.__app === 'ODEME_MERKEZI', 'başlık');
    assert(Array.isArray(backupData.records) && backupData.records.length > 0, 'kayıtlar dolu');
    const err = OM.backup.validateBackup(JSON.parse(JSON.stringify(backupData)));
    assert(err === null, 'doğrulama hatası: ' + err);
  });

  /* 16. Bozuk dosya reddi + id çoğaltma koruması */
  await t('16. Bozuk/yanlış dosya reddi ve kayıt çoğaltmama', async () => {
    assert(OM.backup.validateBackup({ foo: 1 }) !== null, 'yanlış başlık reddedilmeli');
    assert(OM.backup.validateBackup({ __app: 'ODEME_MERKEZI', records: [{ tut: 'idsiz' }] }) !== null, 'idsiz kayıt reddedilmeli');
    assert(OM.backup.validateBackup({ __app: 'ODEME_MERKEZI', records: 'bozuk' }) !== null, 'tip hatası reddedilmeli');
    // çift id'li dosya → tekilleşir
    const dupe = JSON.parse(JSON.stringify(backupData));
    const first = dupe.cards[0];
    if (first) {
      dupe.cards.push(JSON.parse(JSON.stringify(first)));
      await OM.backup.restoreFromData(dupe);
      const cards = await OM.db.all('cards');
      const ids = cards.map(c => c.id);
      assert(new Set(ids).size === ids.length, 'kart id çoğaltması engellenemedi');
    }
  });

  /* 17. JSON geri yükleme + veri bütünlüğü */
  await t('17. JSON geri yükleme (kayıp/bozulma yok)', async () => {
    const snapshot = JSON.parse(JSON.stringify(backupData));
    const recCount = snapshot.records.length, payCount = snapshot.payments.length;
    // bir kayıt bozalım, sonra geri yükleyelim
    const some = snapshot.records.find(r => r.status === 'open');
    await OM.db.remove('records', some.id);
    let check = await OM.db.get('records', some.id);
    assert(check === null, 'silinebildi mi kontrol');
    await OM.backup.restoreFromData(snapshot);
    check = await OM.db.get('records', some.id);
    assert(check && check.id === some.id, 'geri yüklenemedi');
    const recs2 = await OM.db.all('records');
    const pays2 = await OM.db.all('payments');
    assert(recs2.length === recCount, 'kayıt sayısı: ' + recs2.length + ' vs ' + recCount);
    assert(pays2.length === payCount, 'ödeme sayısı: ' + pays2.length + ' vs ' + payCount);
  });

  /* 18. Uygulama kapanıp açılınca veri korunması (simülasyon) */
  await t('18. Kapanma/açılma simülasyonunda verilerin korunması', async () => {
    const snapshot = JSON.parse(JSON.stringify(await OM.db.exportAll()));
    // "kapandı": bellek sıfırlanıp snapshot geri yükleniyor (IndexedDB davranışı simülasyonu)
    await OM.db.replaceAll({});
    let n = (await OM.db.all('records')).length;
    assert(n === 0, 'sıfırlandı');
    await OM.db.replaceAll(snapshot);
    const recs = await OM.db.all('records');
    const pays = await OM.db.all('payments');
    const cards = await OM.db.all('cards');
    assert(recs.length === snapshot.records.length && pays.length === snapshot.payments.length && cards.length > 0,
      'veri aynı boyutta dönmeli');
    await OM.logic.generateAll('2026-11-27'); // açılış üretimi: çoğaltma yapmamalı
    const recs2 = await OM.db.all('records');
    const kidsAfter = recs2.filter(r => r.parentId).length;
    const kidsBefore = recs.filter(r => r.parentId).length;
    assert(kidsAfter === kidsBefore, 'açılış üretimi örnek çoğalttı: ' + kidsBefore + '→' + kidsAfter);
  });

  /* 19. Tarih ve artık yıl / kuruş hassasiyeti */
  await t('19. Ay sonu, artık yıl ve kuruş hassasiyeti', async () => {
    assert(OM.isLeapYear(2028) && !OM.isLeapYear(2100) && OM.isLeapYear(2000), 'artık yıl kuralları');
    assert(OM.daysInMonth(2026, 1) === 28 && OM.daysInMonth(2028, 1) === 29, 'şubat gün sayıları');
    assert(OM.addMonths('2026-01-31', 1, true) === '2026-02-28', '31 ocak +1ay: ' + OM.addMonths('2026-01-31', 1, true));
    assert(OM.addMonths('2026-03-31', -1, true) === '2026-02-28', '31 mart -1ay');
    assert(OM.addDays('2026-12-31', 1) === '2027-01-01', 'yıl değişimi');
    assert(OM.diffDays('2026-12-31', '2027-01-01') === 1, 'gün farkı');
    assert(OM.diffDays('2026-03-01', '2026-02-28') === -1, 'negatif gün farkı');
    // kuruş ayrıştırma
    eqKurus(OM.parseAmountToKurus('1.250,50'), 125050, '1.250,50:');
    eqKurus(OM.parseAmountToKurus('4.875,25'), 487525, '4.875,25:');
    eqKurus(OM.parseAmountToKurus('10.000,00'), 1000000, '10.000,00:');
    eqKurus(OM.parseAmountToKurus('1250.5'), 125050, '1250.5:');
    eqKurus(OM.parseAmountToKurus('1,250.50 TL'), 125050, '1,250.50 TL:');
    eqKurus(OM.parseAmountToKurus('1.250'), 125000, '1.250 binlik:');
    assert(OM.parseAmountToKurus('abc') === null, 'çöp girdi null');
    // TL biçimlendirme
    assert(OM.formatKurus(125050) === '1.250,50 ₺', 'biçim: ' + OM.formatKurus(125050));
    // float tuzağı: 0.1+0.2 yerine kuruş toplamı
    eqKurus(10 + 20, 30, 'kuruş toplama tam sayı');
  });

  /* 20. Bütçe durumu ve tahminler */
  await t('20. Bütçe limiti, aşım uyarısı ve 30/60/90 gün tahminleri', async () => {
    await OM.logic.saveBudgets({ monthly: 5000000, categories: { Elektrik: 150000 } });
    const bs = await OM.logic.budgetStatus('2026-11-27');
    assert(bs.budgets.monthly === 5000000, 'bütçe kaydı');
    assert(bs.remaining === bs.budgets.monthly - bs.actual, 'kalan = bütçe - gerçekleşen');
    assert(bs.f30 >= 0 && bs.f60 >= bs.f30 && bs.f90 >= bs.f60, 'f30<=f60<=f90');
  });

  /* 21. Ödeme kaydının tarihi/tutarı değiştirilebilir (bakiye yeniden hesap) */
  await t('21. Ödeme kaydı düzenleme: tarih/tutar değişikliği + bakiye yeniden hesabı', async () => {
    const rec = await OM.logic.saveRecord({ kind: 'bill', category: 'Telefon', name: 'Cep Telefonu', amount: 100000, dueDate: '2026-12-10' }, '2026-11-27');
    const pay = await OM.logic.addPayment({ type: 'record', id: rec.id }, { amountKurus: 40000, date: '2026-11-27', method: 'cash' });
    await OM.logic.updatePayment(pay.id, { amountKurus: 65000, date: '2026-11-26' });
    let r = await OM.db.get('records', rec.id);
    eqKurus(r.paidAmount, 65000, 'güncel ödenen:');
    eqKurus(OM.logic.payableOf(r), 35000, 'yeni kalan:');
    assert(r.status === 'partial', 'partial kalmalı');
    await OM.logic.updatePayment(pay.id, { amountKurus: 100000 });
    r = await OM.db.get('records', rec.id);
    assert(r.status === 'paid', 'tutar tamamlanınca paid olmalı');
    const pays = await OM.logic.paymentsFor('record', rec.id);
    assert(pays[0].date === '2026-11-26', 'tarih güncellenmeli');
    let hata = null;
    try { await OM.logic.updatePayment(pay.id, { amountKurus: 0 }); } catch (e) { hata = e; }
    assert(hata, 'sıfır tutar reddedilmeli');
  });

  /* 22. Sıfır TL kart dönemi gecikmiş sayılmaz; borç girilince görünür olur */
  let sifirKartPer2;
  await t('22. Sıfır TL kart dönemi: gecikmiş uyarısı YOK; borç girilince yüke dönüşür', async () => {
    const c = await OM.logic.saveCard({ name: 'Sifir Kart', bank: 'X', statementDay: 1, dueDay: 10 }, '2026-11-28');
    const pers = (await OM.db.all('card_periods')).filter(p => p.cardId === c.id)
      .sort((a, b) => a.statementDate < b.statementDate ? -1 : 1);
    const eskiDonem = pers.find(p => p.statementDate === '2026-11-01');
    sifirKartPer2 = pers.find(p => p.statementDate === '2026-12-01');
    assert(eskiDonem && eskiDonem.dueDate === '2026-11-10', 'dönem tarihi: ' + (eskiDonem && eskiDonem.dueDate));
    // 28.11'de bu dönemin ödemesi GEÇMİŞ — ama 0 TL olduğu için hiçbir yerde çıkmamalı
    let obs = await OM.logic.allObligations('2026-11-28');
    assert(!obs.some(o => o.id === eskiDonem.id), '0 TL dönem yükümlülüklerde olmamalı');
    let stats = await OM.logic.dashboardStats('2026-11-28');
    assert(!stats.overdueList.some(o => o.id === eskiDonem.id), '0 TL dönem gecikmiş listesinde olmamalı');
    assert(stats.overdueAmount >= 0, 'toplam negatif olamaz');
    // Borç girilince anında görünür olmalı
    await OM.db.put('card_periods', Object.assign({}, eskiDonem, { statementAmount: 200000 }));
    obs = await OM.logic.allObligations('2026-11-28');
    const yuk = obs.find(o => o.id === eskiDonem.id);
    assert(yuk && yuk.status === 'overdue' && yuk.payable === 200000, 'borç girilince gecikmiş yüke dönüşmeli');
    stats = await OM.logic.dashboardStats('2026-11-28');
    assert(stats.overdueList.some(o => o.id === eskiDonem.id), 'pano gecikmiş listesinde olmalı');
  });

  /* 23. Ekstre borcu girilmemiş dönem: zamanı gelince UYGULAMA SORAR (haftada 1) */
  await t('23. "Ekstre borcunu gir" sorusu + borç girilince normal hatırlatma kuralları', async () => {
    async function asks(pid, today) {
      const b = (await OM.db.all('notifyLog')).filter(l => l.targetId === pid).length;
      await OM.notify.check(today);
      return (await OM.db.all('notifyLog')).filter(l => l.targetId === pid).length - b;
    }
    // 12-01 ekstreli, 12-10 ödemeli SIFIR dönem: ekstre kesiminden sonra sorulmalı
    assert(await asks(sifirKartPer2.id, '2026-11-28') === 0, 'ekstre daha kesilmedi — suskun kalmalı');
    assert(await asks(sifirKartPer2.id, '2026-12-03') === 1, 'ekstre kesildi — borcu sormalı');
    assert(await asks(sifirKartPer2.id, '2026-12-04') === 0, 'aynı hafta içinde tekrar sormamalı');
    // Borç girilince: sorma biter, normal kural (1 gün kala) devreye girer
    await OM.db.put('card_periods', Object.assign({}, sifirKartPer2, { statementAmount: 50000 }));
    assert(await asks(sifirKartPer2.id, '2026-12-08') === 0, 'borç girildi — artık "gir" sorusu gelmemeli');
    assert(await asks(sifirKartPer2.id, '2026-12-09') === 1, '1 gün kala standart uyarı gelmeli');
    const logs = (await OM.db.all('notifyLog')).filter(l => l.targetId === sifirKartPer2.id);
    assert(logs.some(l => l.rule === 'stOpen') && logs.some(l => l.rule === 'd1'), 'her iki kural da kaydedilmeli');
    assert(logs.filter(l => l.rule === 'stOpen').length === 1, 'stOpen haftada birden fazla üretilmemeli');
  });

  /* 24. Google Takvim .ics üretimi */
  await t('24. Google Takvim .ics: doğru VEVENT, kaçış, UID, hatırlatıcı ve filtreler', async () => {
    // borçlu kart dönemi + gecikmiş fatura + ödenmiş kayıt + 0 TL dönem hazırla
    const kart = (await OM.db.all('cards')).find(c => c.name === 'Sifir Kart');
    const per = (await OM.db.all('card_periods')).find(p => p.cardId === kart.id && p.statementDate === '2026-12-01');
    assert(per && (per.statementAmount || 0) > 0, 'test kartı borçlu olmalı');
    const odemismi = await OM.logic.saveRecord({ kind: 'bill', category: 'Su', name: 'ICS Odenmis', amount: 10000, dueDate: '2026-12-20' }, '2026-11-28');
    await OM.logic.addPayment({ type: 'record', id: odemismi.id }, { amountKurus: 10000, date: '2026-11-28', method: 'cash' });
    const gecikmis = await OM.logic.saveRecord({ kind: 'tax', category: 'Emlak Vergisi', name: 'Emlak, gecikmiş "test"', amount: 333350, dueDate: '2026-11-20' }, '2026-11-28');
    const ufak = await OM.logic.saveRecord({ kind: 'bill', category: 'Diğer Fatura', name: 'Uzak tarih', amount: 5000, dueDate: '2027-06-01' }, '2026-11-28');

    const opts = { horizonDays: 90, kinds: { card_period: true, bill: true, tax: true, routine: false }, allDay: false, alarms: [7, 1, 0] };
    const ev = await OM.gcal.collect(opts, '2026-11-28');
    assert(ev.some(e => e.id === per.id), 'borçlu kart dönemi takvime girmeli');
    assert(ev.some(e => e.id === gecikmis.id), 'gecikmiş kayıt da girmeli');
    assert(!ev.some(e => e.id === odemismi.id), 'ödenmiş kayıt GİRMEMELİ');
    assert(!ev.some(e => e.id === ufak.id), '90 gün dışındaki kayıt girmemeli');
    const sifirPerler = (await OM.db.all('card_periods')).filter(p => (p.statementAmount || 0) === 0 && p.status !== 'closed');
    assert(!sifirPerler.some(sp => ev.some(e => e.id === sp.id)), '0 TL dönem takvime GİRMEMELİ');

    const ics = OM.gcal.buildIcs(ev, opts);
    assert(ics.startsWith('BEGIN:VCALENDAR'), 'ICS başlığı');
    assert(ics.includes('END:VCALENDAR'), 'ICS sonu');
    assert(ics.includes('UID:OM-' + per.id + '@odeme-merkezi'), 'UID satırı');
    assert(ics.includes('DTSTART;TZID=Europe/Istanbul:20261210T090000'), 'başlangıç zamanı: ' + (ics.match(/DTSTART[^\r\n]*/) || [])[0]);
    assert(ics.includes('525\\,00') || /SUMMARY[^\r]*\\,/.test(ics), 'virgül kaçışı (\\,) olmalı');
    assert(/TRIGGER:-P7DT0H0M/.test(ics), '7 gün önce hatırlatıcı');
    assert(/TRIGGER;RELATED=START:PT0M/.test(ics), 'ödeme günü hatırlatıcı');
    const valarmSay = (ics.match(/BEGIN:VALARM/g) || []).length;
    assert(valarmSay === ev.length * 3, 'her etkinlik 3 hatırlatıcı taşımalı: ' + valarmSay);
    // satır uzunlukları (RFC 75 oktet sınırı — 4 katı karakter toleransıyla karakter bazında)
    const uzun = ics.split('\r\n').filter(l => Buffer.byteLength(l, 'utf8') > 75);
    assert(!uzun.length, '75 oktet aşan satır var: ' + (uzun[0] || '').slice(0, 40));
    // tüm gün modu
    const ics2 = OM.gcal.buildIcs(ev.slice(0, 1), { allDay: true, alarms: [] });
    assert(ics2.includes('DTSTART;VALUE=DATE:'), 'tüm gün biçimi');
    assert(!ics2.includes('VALARM'), 'alarm seçilmezse VALARM olmamalı');
    // kaçış fonksiyonu
    assert(OM.gcal.esc('a,b;c\nd\\e') === 'a\\,b\\;c\\nd\\\\e', 'escape hatalı');
  });

  /* ---------- Özet ---------- */
  console.log('\n===== ÖDEME MERKEZİ TEST SONUÇLARI =====');
  results.forEach(r => console.log(r));
  console.log('---------------------------------------');
  console.log('TOPLAM: ' + (pass + fail) + '  |  GEÇEN: ' + pass + '  |  KALAN: ' + fail);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error('TEST ÇÖKTÜ:', e); process.exitCode = 2; });
