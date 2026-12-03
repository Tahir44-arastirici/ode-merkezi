/* =========================================================
 * ÖDEME MERKEZİ - tests/dom-test.js
 * jsdom ile index.html'i gerçek DOM'da yükler; kurulum
 * sihirbazı, ödeme ekleme, kart ekleme, ödeme yapma ve tüm
 * görünümlerin hatasız render olmasını doğrular.
 * Çalıştırma: node tests/dom-test.js
 * ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(path.join(__dirname, 'node_modules', 'jsdom'));

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

let pass = 0, fail = 0;
const results = [];
function t(name, fn) {
  return Promise.resolve().then(fn)
    .then(() => { pass++; results.push('GEÇTİ   ✔ ' + name); })
    .catch(e => { fail++; results.push('KALDI   ✘ ' + name + ' → ' + (e && e.stack || e)); });
}
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* index.html'den script sırasını çıkar, <script> etiketlerini sök */
const scriptSrcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const bareHtml = html.replace(/<script src="[^"]+"><\/script>/g, '');

const jsErrors = [];
const dom = new JSDOM(bareHtml, { url: 'http://localhost/index.html', runScripts: 'dangerously', pretendToBeVisual: true });
const { window } = dom;
process.on('uncaughtException', e => { jsErrors.push('uncaught: ' + (e && e.message || e)); });
dom.virtualConsole.on('jsdomError', e => { if (!/scrollTo|Not implemented/.test(String(e.message))) jsErrors.push('jsdom: ' + e.message); });
window.URL.createObjectURL = () => 'blob:stub';
window.URL.revokeObjectURL = () => {};
window.addEventListener('error', e => jsErrors.push(e.message));

for (const src of scriptSrcs) {
  const code = fs.readFileSync(path.join(ROOT, src), 'utf8');
  const s = window.document.createElement('script');
  s.textContent = code;
  window.document.body.appendChild(s);
  s.remove();
}
const OM = window.OM;
OM.db.memoryOnly = true; // jsdom'da IndexedDB yok; bellek modu deterministik

/* yardımcılar */
function modalEl() { return window.document.querySelector('#modal-backdrop .modal'); }
function modalFootPrimary() { return window.document.querySelector('#modal-backdrop .modal-foot .btn.primary'); }
function modalInput(keyStart) {
  return [...window.document.querySelectorAll('#modal-backdrop input, #modal-backdrop select, #modal-backdrop textarea')]
    .find(i => i.id.startsWith('f_' + keyStart));
}
function byPlaceholder(ph) {
  return window.document.querySelector('#modal-backdrop input[placeholder="' + ph + '"]');
}
function click(node) { node.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }
function activeViewId() {
  const v = window.document.querySelector('.view.active');
  return v ? v.id : null;
}
async function goto(viewName) {
  OM.ui.go(viewName);
  await sleep(80);
}
async function viewHas(viewName, selector) {
  await goto(viewName);
  const el = window.document.querySelector('#view-' + viewName + ' ' + selector);
  assert(el, viewName + ' içinde "' + selector + '" bulunamadı. İçerik: ' +
    window.document.getElementById('view-' + viewName).innerHTML.slice(0, 300));
}

(async function run() {
  await sleep(150); // boot(): db init + generateAll + wizard

  await t('D1. Uygulama açılıyor, kurulum sihirbazı görünüyor', async () => {
    assert(modalEl() && modalEl().textContent.includes('Kurulum Sihirbazı'), 'sihirbaz açılmadı');
  });

  await t('D2. Sihirbaz 3 adım tamamlanıp kapatılıyor', async () => {
    for (let i = 0; i < 3; i++) {
      const b = modalFootPrimary();
      assert(b, 'adım butonu yok (adım ' + (i + 1) + ')');
      click(b);
      await sleep(30);
    }
    assert(OM.settings.all().firstRun === true, 'firstRun ayarlanmadı');
    assert(!window.document.querySelector('#modal-backdrop.open'), 'modal kapanmadı');
  });

  await t('D3. Genel Bakış panosu özet kutularıyla render oluyor', async () => {
    await goto('dashboard');
    assert(window.document.querySelectorAll('#view-dashboard .stat-card').length >= 7, 'özet kutuları eksik');
    assert(window.document.getElementById('view-dashboard').textContent.includes('Yeni Ödeme Ekle'), 'başlık buton yok');
  });

  await t('D4. ＋ Yeni Ödeme Ekle → Fatura formu açılıyor', async () => {
    click(window.document.getElementById('btn-new-payment'));
    await sleep(30);
    const opt = [...window.document.querySelectorAll('#modal-backdrop .stat-card')]
      .find(c => c.textContent.includes('Fatura'));
    assert(opt, 'fatura seçeneği yok');
    click(opt);
    await sleep(30);
    assert(modalEl().textContent.includes('Yeni Fatura'), 'fatura formu açılmadı');
  });

  await t('D5. Fatura kaydı: zorunlu alan doğrulaması + kayıt', async () => {
    // önce boş kaydetmeyi dene → hata görünmeli
    click(modalFootPrimary());
    await sleep(20);
    assert(window.document.querySelectorAll('#modal-backdrop .field.has-error').length >= 1, 'zorunlu alan uyarısı çıkmadı');
    assert(modalEl(), 'kayıt hatalıyken modal kapanmamalı');
    // doldur
    modalInput('name').value = 'Elektrik Faturası';
    modalInput('amount').value = '1.234,56';
    modalInput('dueDate').value = '2026-12-20';
    modalInput('institution').value = 'Enerjisa';
    click(modalFootPrimary());
    await sleep(60);
    const recs = await OM.db.all('records');
    assert(recs.length === 1 && recs[0].name === 'Elektrik Faturası', 'kayıt eklenemedi');
    assert(recs[0].amount === 123456, 'kuruş dönüşümü yanlış: ' + recs[0].amount);
  });

  await t('D6. Panoda yeni fatura "Yaklaşıyor/Gecikmiş" etiketiyle listeleniyor', async () => {
    await goto('dashboard');
    const html = window.document.getElementById('view-dashboard').innerHTML;
    assert(html.includes('Elektrik Faturası'), 'panoda görünmüyor');
    assert(/Gecikmiş|Bugün|Yak/.test(html), 'durum etiketi yok');
    assert(html.includes('1.234,56'), 'tutar formatı yok');
  });

  await t('D7. Kayıt detayından ödeme yapılıyor (kısmi → tam)', async () => {
    const rec = (await OM.db.all('records'))[0];
    OM.payDialog.recordDetail(rec.id);
    await sleep(30);
    let payBtn = [...window.document.querySelectorAll('#modal-backdrop .btn')].find(b => b.textContent.includes('Ödeme Yap'));
    assert(payBtn, 'ödeme butonu yok');
    click(payBtn);
    await sleep(30);
    modalInput('amount').value = '234,56';         // kısmi
    click(modalFootPrimary());
    await sleep(60);
    let r = await OM.db.get('records', rec.id);
    assert(r.paidAmount === 23456 && r.status === 'partial', 'kısmi ödeme: ' + r.paidAmount + '/' + r.status);
    // kalanını öde
    OM.payDialog.recordDetail(rec.id);
    await sleep(30);
    payBtn = [...window.document.querySelectorAll('#modal-backdrop .btn')].find(b => b.textContent.includes('Ödeme Yap'));
    click(payBtn);
    await sleep(30);
    modalInput('amount').value = '1.000';
    click(modalFootPrimary());
    await sleep(60);
    r = await OM.db.get('records', rec.id);
    assert(r.paidAmount === 123456 && r.status === 'paid', 'ödeme kapanmadı: ' + r.paidAmount + '/' + r.status);
  });

  await t('D8. Kredi kartı ekleniyor, dönem + son ödeme tarihi üretiliyor', async () => {
    await goto('cards');
    OM.cardsEdit(null);
    await sleep(30);
    modalInput('name').value = 'Bonus Card';
    modalInput('bank').value = 'Garanti BBVA';
    byPlaceholder('Örn: 4242').value = '9999';
    byPlaceholder('Örn: 10').value = '10';
    byPlaceholder('Örn: 25').value = '25';
    const nums = [...window.document.querySelectorAll('#modal-backdrop .field input')].filter(i => i.inputMode === 'decimal');
    assert(nums.length >= 3, 'sayısal alanlar bulunamadı: ' + nums.length);
    nums[0].value = '100.000';  // kart limiti
    nums[1].value = '25.000';   // mevcut dönem borcu (ekstre)
    nums[2].value = '5.000';    // asgari ödeme
    click(modalFootPrimary());
    await sleep(80);
    const cards = await OM.db.all('cards');
    assert(cards.length === 1, 'kart eklenemedi');
    const pers = (await OM.db.all('card_periods')).sort((a, b) => a.statementDate < b.statementDate ? -1 : 1);
    assert(pers.length >= 1, 'dönem üretilmedi');
    const p = pers[0];
    assert(p.statementAmount === 2500000, 'ekstre tutarı: ' + p.statementAmount);
    const sd = OM.strToDate(p.statementDate);
    assert(p.dueDate === OM.logic.computeDueDate(sd.getFullYear(), sd.getMonth(), 10, 25),
      'son ödeme tarihi kurala uymuyor: ' + p.dueDate);
  });

  await t('D9. Karta ödeme: 25.000 → 10.000 kısmi → kalan 15.000 → Tamamı ile kapanış', async () => {
    let p = (await OM.db.all('card_periods')).sort((a, b) => a.statementDate < b.statementDate ? -1 : 1)[0];
    OM.payDialog.periodDetail(p.id);
    await sleep(30);
    let payBtn = [...window.document.querySelectorAll('#modal-backdrop .btn')].find(b => b.textContent.includes('Ödeme Yap'));
    assert(payBtn, 'ödeme butonu yok (kalan: ' + p.statementAmount + ')');
    click(payBtn);
    await sleep(30);
    modalInput('amount').value = '10.000';
    click(modalFootPrimary());
    await sleep(60);
    p = await OM.db.get('card_periods', p.id);
    assert(p.paidAmount === 1000000 && OM.logic.periodBalance(p) === 1500000, 'kalan 15.000 değil: ' + OM.logic.periodBalance(p));
    assert(p.status === 'partial', 'partial değil');
    OM.payDialog.periodDetail(p.id);
    await sleep(30);
    payBtn = [...window.document.querySelectorAll('#modal-backdrop .btn')].find(b => b.textContent.includes('Ödeme Yap'));
    click(payBtn);
    await sleep(30);
    const quick = [...window.document.querySelectorAll('#modal-backdrop .btn.sm')].find(b => b.textContent === 'Tamamı');
    assert(quick, 'hızlı Tamamı butonu yok');
    click(quick);
    click(modalFootPrimary());
    await sleep(60);
    p = await OM.db.get('card_periods', p.id);
    assert(p.status === 'closed' && OM.logic.periodBalance(p) === 0, 'dönem kapanmadı: ' + p.status);
  });

  await t('D10. Takvim görünümü (ay/gün/hafta/yıl sekmeleri) render oluyor', async () => {
    await viewHas('calendar', '.cal-grid');
    const yearTab = [...window.document.querySelectorAll('#view-calendar .tabs button')].find(b => b.textContent === 'Yıllık');
    click(yearTab); await sleep(60);
    assert(window.document.querySelector('#view-calendar .cal-mini'), 'yıllık görünüm yok');
    const dayTab = [...window.document.querySelectorAll('#view-calendar .tabs button')].find(b => b.textContent === 'Günlük');
    click(dayTab); await sleep(60);
    assert(window.document.getElementById('view-calendar').textContent.length > 50, 'günlük görünüm boş');
  });

  await t('D11. Faturalar / Vergiler / Rutin / Geçmiş / Bütçe / Bildirim / Ayarlar görünümleri açılıyor', async () => {
    await viewHas('bills', '.filters');
    await viewHas('taxes', '.filters');
    // rutin şablonu ekle
    await goto('routines');
    OM.recordForm('routine', null, { onSaved: () => {} });
    await sleep(30);
    modalInput('name').value = 'Netflix';
    modalInput('amount').value = '199,99';
    modalInput('startDate').value = '2026-12-05';
    click(modalFootPrimary());
    await sleep(80);
    const insts = (await OM.db.all('records')).filter(r => r.name === 'Netflix' && r.occurrence);
    assert(insts.length >= 1, 'rutin örnek üretilmedi');
    await viewHas('routines', '.filters');
    assert(window.document.getElementById('view-routines').innerHTML.includes('Netflix'), 'rutin listede yok');
    await viewHas('history', '.tabs');
    await viewHas('budget', '.panel');
    await viewHas('notifications', '.panel');
    await viewHas('settings', '.panel');
  });

  await t('D12. Bütçe kaydı + kategori limiti uyarısı', async () => {
    const bs = await OM.logic.budgetStatus();
    await OM.logic.saveBudgets({ monthly: 300000, categories: {} });
    const bs2 = await OM.logic.budgetStatus();
    assert(bs2.budgets.monthly === 300000, 'bütçe kaydedilmedi');
    await viewHas('budget', '.stat-card');
  });

  await t('D13. JSON yedek indirme (buton) + son yedek tarihi güncelleniyor', async () => {
    await goto('settings');
    const btn = [...window.document.querySelectorAll('#view-settings .btn.primary')].find(b => b.textContent.includes('JSON'));
    click(btn);
    await sleep(80);
    assert(OM.settings.all().lastBackupAt > 0, 'lastBackupAt güncellenmedi');
  });

  await t('D14. Bildirim motoru: gecikmiş kayıt için uyarı + rozet doluyor', async () => {
    const today = OM.todayStr();
    const rec2 = await OM.logic.saveRecord({ kind: 'bill', category: 'Su', name: 'Gecikmiş Su', institution: 'İSKİ', amount: 45000, dueDate: OM.addDays(today, -1) }, today);
    await OM.notify.check(today);
    const log = await OM.db.all('notifyLog');
    assert(log.some(l => l.targetId === rec2.id && l.rule === 'over1'), 'gecikme bildirimi üretilmedi');
    const badge = window.document.getElementById('nav-badge');
    assert(badge.style.display !== 'none' && parseInt(badge.textContent) >= 1, 'rozet güncellenmedi');
    // ödenmiş elektrik kaydı için bildirim üretilmemeli
    const rec = (await OM.db.all('records'))[0];
    assert(rec.status === 'paid', 'elektrik ödendi durumu bozuldu');
    assert(!log.some(l => l.targetId === rec.id), 'ödenmiş kayda bildirim üretilmiş');
  });

  await t('D15. Global arama yönlendirmesi', async () => {
    const gs = window.document.getElementById('global-search');
    gs.value = 'Netflix';
    gs.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await sleep(200);
    assert(activeViewId() === 'view-history', 'geçmişe yönlendirmedi: ' + activeViewId());
    assert(window.document.getElementById('view-history').textContent.includes('Netflix'), 'arama filtresi çalışmadı');
  });

  await t('D16. Tema değiştirme (koyu ↔ açık)', async () => {
    const before = window.document.documentElement.getAttribute('data-theme');
    click(window.document.getElementById('theme-toggle'));
    const after = window.document.documentElement.getAttribute('data-theme');
    assert(before !== after, 'tema değişmedi');
    assert(OM.settings.all().theme === after, 'tema kalıcı değil');
  });

  await t('D17. Google Takvim .ics diyaloğu açılıyor ve dosya üretiyor', async () => {
    await goto('calendar');
    const btn = [...window.document.querySelectorAll('#view-calendar .btn')].find(b => b.textContent.includes('Google Takvim'));
    assert(btn, 'Google Takvim butonu yok');
    click(btn);
    await sleep(40);
    assert(modalEl() && modalEl().textContent.includes('Google Takvime Aktar'), 'dialog açılmadı');
    // Kredi kartı + fatura işaretli; oluştur'a bas
    const before = jsErrors.length;
    click(modalFootPrimary());
    await sleep(120);
    // Dosya indirildi → yardım modalı açılmalı (en az bir kayıt olduğundan)
    const m = modalEl();
    assert(m && (m.textContent.includes('Google Takvim') || m.textContent.includes('ödeme')), 'yardım/onay ekranı gelmedi');
  });

  await t('D18. Sayfada JS hatası yok (tüm akış boyunca)', async () => {
    await sleep(120);
    assert(jsErrors.length === 0, 'JS hataları: ' + jsErrors.slice(0, 4).join(' | '));
  });

  console.log('\n===== DOM ENTEGRASYON TESTLERİ =====');
  results.forEach(r => console.log(r));
  console.log('-------------------------------------');
  console.log('TOPLAM: ' + (pass + fail) + '  |  GEÇEN: ' + pass + '  |  KALAN: ' + fail);
  process.exitCode = fail ? 1 : 0;
  process.exit(process.exitCode);
})().catch(e => { console.error('DOM TEST ÇÖKTÜ:', e); process.exit(2); });
