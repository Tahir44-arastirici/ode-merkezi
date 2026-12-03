/* =========================================================
 * ÖDEME MERKEZİ - logic.js
 * İş kuralları: kayıt CRUD, tekrar üretimi, kredi kartı
 * dönemleri, ödemeler (kısmi dahil), pano ve rapor toplamları.
 * Para: HER YERDE kuruş (tam sayı).
 * ========================================================= */
'use strict';
OM.logic = (function () {

  /* ================= KAYITLAR (fatura / vergi / rutin) ================= */

  // Tekrarlama sıklıkları
  var FREQS = {
    daily:   { label: 'Her gün',          step: function (d) { return OM.addDays(d, 1); } },
    weekly:  { label: 'Her hafta',        step: function (d) { return OM.addDays(d, 7); } },
    biweekly:{ label: 'Her 15 günde bir', step: function (d) { return OM.addDays(d, 15); } },
    monthly: { label: 'Her ay',           step: function (d) { return OM.addMonths(d, 1, true); } },
    every2m: { label: 'Her 2 ayda bir',   step: function (d) { return OM.addMonths(d, 2, true); } },
    every3m: { label: 'Her 3 ayda bir',   step: function (d) { return OM.addMonths(d, 3, true); } },
    every6m: { label: 'Her 6 ayda bir',   step: function (d) { return OM.addMonths(d, 6, true); } },
    yearly:  { label: 'Her yıl',          step: function (d) { return OM.addMonths(d, 12, true); } }
  };
  // custom: kullanıcı kendi başlangıç/bitiş aralığını kurallarla verir; ayrıca
  // intervalDays ile "n günde bir" desteklenir.
  function freqStep(rec) {
    if (rec.recurrence && rec.recurrence.freq === 'custom' && rec.recurrence.intervalDays > 0) {
      return function (d) { return OM.addDays(d, rec.recurrence.intervalDays); };
    }
    var f = FREQS[rec.recurrence ? rec.recurrence.freq : 'monthly'];
    return f ? f.step : FREQS.monthly.step;
  }

  function nextAfter(fromDateStr, rec) {
    return freqStep(rec)(fromDateStr);
  }

  function inRange(rec, dateStr) {
    var r = rec.recurrence || {};
    if (r.startDate && OM.diffDays(r.startDate, dateStr) < 0) return false;
    if (r.endDate && OM.diffDays(dateStr, r.endDate) < 0) return false;
    return true;
  }

  async function saveRecord(rec, today) {
    today = today || OM.todayStr();
    if (!rec.id) rec.id = OM.uid('rec');
    rec.createdAt = rec.createdAt || Date.now();
    rec.updatedAt = Date.now();
    if (rec.amount === undefined) rec.amount = null;
    if (!rec.status) rec.status = 'open';
    if (!rec.dueDate && rec.recurrence && rec.recurrence.startDate) rec.dueDate = rec.recurrence.startDate;
    if (rec.paidAmount === undefined) rec.paidAmount = 0;
    await OM.db.put('records', rec);
    // Şablon düzenlemesi: henüz ödenmemiş GELECEK örnekler silinir;
    // şablon aktifse yenileriyle değiştirilir, iptal edildiyse geri gelir.
    // (Geçmiş ve ÖDENMİŞ örnekler her koşulda korunur.)
    if (!rec.parentId) {
      var kids = await OM.db.all('records');
      var dirty = false;
      for (var ki = 0; ki < kids.length; ki++) {
        var k = kids[ki];
        if (k.parentId === rec.id && k.status === 'open' && OM.diffDays(today, k.dueDate) > 0) {
          await OM.db.remove('records', k.id);
          dirty = true;
        }
      }
      if (rec.recurrence && rec.recurrence.enabled !== false) {
        await generateOccurrences(rec, today);
      } else if (dirty) {
        rec._childrenCleaned = true; // şablon kapatıldı: gelecek örnekler temizlendi
      }
    }
    OM.events.emit('data-changed');
    return rec;
  }

  // Bir rutin/tekrarlayan şablondan bugünden ileri ~60 günlük örnekler üretir.
  // Aynı (parentId + dueDate) için tekrar üretmez; ödenmiş örnekler korunur.
  async function generateOccurrences(template, today) {
    today = today || OM.todayStr();
    var horizon = OM.addDays(today, 60);
    if (!template.recurrence || template.recurrence.enabled === false) return 0;
    var instances = await OM.db.all('records');
    var mine = instances.filter(function (r) { return r.parentId === template.id; });
    var byDate = {};
    mine.forEach(function (r) { byDate[r.dueDate] = true; });

    // Üretime nereden başlanacak?
    var start = template.recurrence.startDate || template.dueDate;
    if (!start) return 0;
    // geçmişte üretilmiş son tarihi bul
    var lastGen = null;
    mine.forEach(function (r) { if (!lastGen || r.dueDate > lastGen) lastGen = r.dueDate; });
    var cursor = start;
    if (lastGen && lastGen >= cursor) cursor = lastGen;

    var created = 0, guard = 0;
    // cursor çok eskiyse hızlıca ileri al (geçmişe en fazla 90 gün örnek üretilir)
    var floor = OM.addDays(today, -90);
    while (OM.diffDays(cursor, floor) > 0 && guard++ < 30000) {
      cursor = nextAfter(cursor, template);
    }
    guard = 0;
    while (guard++ < 500 && OM.diffDays(cursor, horizon) >= 0) {
      if (!byDate[cursor] && inRange(template, cursor)) {
        var inst = {
          id: OM.uid('rec'),
          kind: template.kind,
          category: template.category,
          name: template.name,
          institution: template.institution,
          accountNo: template.accountNo || '',
          amount: template.amount,           // değişken tutarlı faturalarda null kalabilir
          dueDate: cursor,
          periodLabel: '',
          parentId: template.id,
          occurrence: true,
          status: 'open',
          paidAmount: 0,
          note: template.note || '',
          reminders: template.reminders || null,
          createdAt: Date.now(), updatedAt: Date.now()
        };
        await OM.db.put('records', inst);
        byDate[cursor] = true;
        created++;
      }
      cursor = nextAfter(cursor, template);
    }
    return created;
  }

  // Uygulama açılınca tüm aktif şablonlar için üretim
  async function generateAll(today) {
    today = today || OM.todayStr();
    var recs = await OM.db.all('records');
    var n = 0;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.recurrence && r.recurrence.enabled !== false && !r.parentId) {
        n += await generateOccurrences(r, today);
      }
    }
    var cards = await OM.db.all('cards');
    for (var c = 0; c < cards.length; c++) {
      n += await generateCardPeriods(cards[c], today);
    }
    return n;
  }

  async function deleteRecord(id) {
    var rec = await OM.db.get('records', id);
    if (!rec) return;
    // şablon siliniyorsa üretilmiş AÇIK örnekleri de sil (ödenenler kalsın)
    if (!rec.parentId && rec.recurrence) {
      var all = await OM.db.all('records');
      for (var i = 0; i < all.length; i++) {
        if (all[i].parentId === id && all[i].status === 'open') await OM.db.remove('records', all[i].id);
      }
    }
    var pays = await OM.db.all('payments');
    for (var p = 0; p < pays.length; p++) {
      if (pays[p].targetType === 'record' && pays[p].targetId === id) await OM.db.remove('payments', pays[p].id);
    }
    await OM.db.remove('records', id);
    OM.events.emit('data-changed');
  }

  /* ================= KREDİ KARTLARI VE DÖNEMLER ================= */

  // Son ödeme günü: ekstre kesim gününden sonraki uygun dueDay.
  // dueDay > statementDay ise aynı ay, değilse bir sonraki ay (gün kırpmalı).
  function computeDueDate(year, monthIdx, statementDay, dueDay) {
    var st = OM.addMonthsClamped(year, monthIdx, statementDay);
    // Aynı ay geçerliyse ve son ödeme günü ekstreden SONRAYA düşüyorsa aynı ay.
    var sameMonthValid = dueDay <= OM.daysInMonth(year, monthIdx);
    var sameMonth = OM.addMonthsClamped(year, monthIdx, dueDay);
    if (sameMonthValid && OM.dateToStr(sameMonth) > OM.dateToStr(st)) return OM.dateToStr(sameMonth);
    var t = monthIdx === 11 ? { y: year + 1, m: 0 } : { y: year, m: monthIdx + 1 };
    return OM.dateToStr(OM.addMonthsClamped(t.y, t.m, dueDay));
  }

  async function saveCard(card, today) {
    today = today || OM.todayStr();
    if (!card.id) card.id = OM.uid('card');
    card.statementDay = Math.min(Math.max(1, parseInt(card.statementDay, 10) || 1), 31);
    card.dueDay = Math.min(Math.max(1, parseInt(card.dueDay, 10) || 1), 31);
    card.createdAt = card.createdAt || Date.now();
    card.updatedAt = Date.now();
    await OM.db.put('cards', card);
    await generateCardPeriods(card, today);
    OM.events.emit('data-changed');
    return card;
  }

  // Bugünü kapsayan + bir sonraki ekstre dönemini üretir.
  // Yeni dönem açılırken önceki dönemin KALAN borcu yeni döneme "devir" olarak yazılır;
  // eski dönem ve ödeme geçmişi ASLA silinmez.
  async function generateCardPeriods(card, today) {
    today = today || OM.todayStr();
    var periods = await OM.db.all('card_periods');
    var mine = periods.filter(function (p) { return p.cardId === card.id; })
      .sort(function (a, b) { return a.statementDate < b.statementDate ? -1 : 1; });

    var created = 0;
    var horizon = OM.addDays(today, 40);

    // İlk dönem: bugünden önceki en yakın ekstre tarihi
    var now = OM.strToDate(today);
    var y = now.getFullYear(), m = now.getMonth();
    var stDate = OM.dateToStr(OM.addMonthsClamped(y, m, card.statementDay));
    if (stDate > today) { // bu ayki ekstre henüz kesilmedi -> geçen ay
      if (m === 0) { y--; m = 11; } else { m--; }
      stDate = OM.dateToStr(OM.addMonthsClamped(y, m, card.statementDay));
    }
    // geçmişten başlayıp ufka kadar üret
    var guard = 0;
    while (guard++ < 48 && OM.diffDays(stDate, horizon) >= 0) {
      var exists = mine.some(function (p) { return p.statementDate === stDate; });
      if (!exists) {
        var sd = OM.strToDate(stDate);
        var prev = mine.length ? mine[mine.length - 1] : null;
        // Devir BASMAK kaydedilmez: önceki dönemin kalanı zaten "açık dönemler
        // toplamı" içinde görünür ve ödenene kadar varlığını korur. Yeni dönem
        // 0 başlar; kullanıcı yeni ekstresini kendisi girer (güncelleyebilir).
        var first = !prev;
        var period = {
          id: OM.uid('per'),
          cardId: card.id,
          statementDate: stDate,
          dueDate: computeDueDate(sd.getFullYear(), sd.getMonth(), card.statementDay, card.dueDay),
          statementAmount: first ? (card.initialStatementAmount || 0) : 0,
          carriedFrom: prev ? prev.statementDate : null,
          minimumAmount: first ? (card.initialMinimumAmount || 0) : 0,
          paidAmount: 0,
          status: 'open',
          note: '',
          createdAt: Date.now(), updatedAt: Date.now()
        };
        await OM.db.put('card_periods', period);
        mine.push(period);
        mine.sort(function (a, b) { return a.statementDate < b.statementDate ? -1 : 1; });
        created++;
      }
      // bir sonraki ekstre
      var d = OM.strToDate(stDate);
      var ny = d.getFullYear(), nm = d.getMonth() + 1;
      if (nm > 11) { ny++; nm = 0; }
      stDate = OM.dateToStr(OM.addMonthsClamped(ny, nm, card.statementDay));
    }
    return created;
  }

  function periodBalance(p) {
    return Math.max(0, (p.statementAmount || 0) - (p.paidAmount || 0));
  }

  async function refreshPeriodStatus(periodId) {
    var p = await OM.db.get('card_periods', periodId);
    if (!p) return null;
    var pays = await OM.db.all('payments');
    var total = 0;
    pays.forEach(function (pay) {
      if (pay.targetType === 'card_period' && pay.targetId === periodId) total += pay.amount;
    });
    p.paidAmount = total;
    if (total >= (p.statementAmount || 0) && (p.statementAmount || 0) > 0) p.status = 'closed';
    else if (total > 0) p.status = 'partial';
    else p.status = 'open';
    p.updatedAt = Date.now();
    await OM.db.put('card_periods', p);
    return p;
  }

  async function cardSummary(cardId, today) {
    today = today || OM.todayStr();
    var periods = await OM.db.all('card_periods');
    var mine = periods.filter(function (p) { return p.cardId === cardId; });
    var open = mine.filter(function (p) { return p.status !== 'closed'; });
    var totalDebt = 0;
    open.forEach(function (p) { totalDebt += periodBalance(p); });
    var current = mine.filter(function (p) { return p.status !== 'closed'; })
      .sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; })[0] || null;
    return { periods: mine, openPeriods: open, totalDebt: totalDebt, current: current };
  }

  /* ================= ÖDEMELER ================= */

  /**
   * Ödeme kaydet (kısmi destekli).
   * target: {type:'record'|'card_period', id}
   * opts: {amountKurus, date, method, note, skipCap}
   */
  async function addPayment(target, opts) {
    var amount = opts.amountKurus;
    if (!(amount > 0)) throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır.');
    var date = opts.date || OM.todayStr();
    if (!OM.isValidDateStr(date)) throw new Error('Geçersiz ödeme tarihi.');

    var remaining, targetObj;
    if (target.type === 'record') {
      targetObj = await OM.db.get('records', target.id);
      if (!targetObj) throw new Error('Kayıt bulunamadı.');
      remaining = Math.max(0, (targetObj.amount || 0) - (targetObj.paidAmount || 0));
    } else {
      targetObj = await OM.db.get('card_periods', target.id);
      if (!targetObj) throw new Error('Kart dönemi bulunamadı.');
      remaining = periodBalance(targetObj);
    }

    if (remaining === 0 && !opts.allowZero) {
      var err = new Error('Bu kaydın borcu zaten kapalı görünüyor.');
      err.code = 'ZERO';
      throw err;
    }
    var effective = amount;
    if (!opts.skipCap && amount > remaining && remaining > 0) effective = remaining;

    var pay = {
      id: OM.uid('pay'),
      targetType: target.type,
      targetId: target.id,
      amount: effective,
      requestedAmount: amount,
      date: date,
      method: opts.method || 'other',
      note: opts.note || '',
      createdAt: Date.now()
    };
    await OM.db.put('payments', pay);
    await applyPaymentToTarget(target.type, target.id, date);
    OM.events.emit('data-changed');
    return pay;
  }

  async function applyPaymentToTarget(type, id, latestDate) {
    var pays = await OM.db.all('payments');
    var total = 0, maxDate = null;
    pays.forEach(function (p) {
      if (p.targetType === type && p.targetId === id) {
        total += p.amount;
        if (!maxDate || p.date > maxDate) maxDate = p.date;
      }
    });
    if (type === 'record') {
      var rec = await OM.db.get('records', id);
      if (!rec) return;
      rec.paidAmount = total;
      if (total >= (rec.amount || 0) && (rec.amount || 0) > 0) {
        rec.status = 'paid';
        rec.paidDate = maxDate || OM.todayStr();
      } else if (total > 0) {
        rec.status = 'partial';
      } else {
        rec.status = 'open';
        rec.paidDate = null;
      }
      rec.updatedAt = Date.now();
      await OM.db.put('records', rec);
    } else {
      await refreshPeriodStatus(id);
    }
  }

  async function deletePayment(payId) {
    var pay = await OM.db.get('payments', payId);
    if (!pay) return;
    await OM.db.remove('payments', payId);
    await applyPaymentToTarget(pay.targetType, pay.targetId);
    OM.events.emit('data-changed');
  }

  // Ödeme kaydının tarih/tutar/yöntem/açıklama düzeltilmesi (bakiye yeniden hesaplanır)
  async function updatePayment(payId, patch) {
    var pay = await OM.db.get('payments', payId);
    if (!pay) throw new Error('Ödeme kaydı bulunamadı.');
    if (patch.date !== undefined) {
      if (!OM.isValidDateStr(patch.date)) throw new Error('Geçersiz tarih.');
      pay.date = patch.date;
    }
    if (patch.amountKurus !== undefined) {
      if (!(patch.amountKurus > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      pay.amount = patch.amountKurus;
    }
    if (patch.method !== undefined) pay.method = patch.method;
    if (patch.note !== undefined) pay.note = patch.note;
    pay.updatedAt = Date.now();
    await OM.db.put('payments', pay);
    await applyPaymentToTarget(pay.targetType, pay.targetId);
    OM.events.emit('data-changed');
    return pay;
  }

  async function paymentsFor(type, id) {
    var pays = await OM.db.all('payments');
    return pays.filter(function (p) { return p.targetType === type && p.targetId === id; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }

  /* ================= ÖDEME KATEGORİLERİ ================= */

  var BILL_CATEGORIES = ['Elektrik', 'Su', 'Doğalgaz', 'İnternet', 'Cep Telefonu',
    'Ev Telefonu', 'Kira', 'Aidat', 'TV / Dijital Platform', 'Diğer Fatura'];
  var TAX_CATEGORIES = ['Gelir Vergisi', 'KDV', 'Motorlu Taşıtlar Vergisi (MTV)',
    'Emlak Vergisi', 'Çevre Temizlik Vergisi', 'Damga Vergisi', 'Trafik Cezası', 'Diğer Resmi Ödeme'];
  var ROUTINE_CATEGORIES = ['Dijital Abonelik', 'Kira', 'Site Aidatı', 'Sigorta',
    'Araç Bakım', 'İnternet', 'Telefon', 'Özel Ders', 'Spor Salonu', 'Diğer Düzenli'];
  var PAY_METHODS = {
    debit: 'Banka Kartı', credit: 'Kredi Kartı', eft: 'Havale / EFT',
    cash: 'Nakit', auto: 'Otomatik Ödeme', other: 'Diğer'
  };

  /* ================= PANOLAR VE TOPLAMLAR ================= */

  function payableOf(rec) {   // ödenecek tutar (kalan)
    if (rec.status === 'paid' || rec.status === 'cancelled') return 0;
    return Math.max(0, (rec.amount || 0) - (rec.paidAmount || 0));
  }

  // Kart dönemlerini de ortak "ödeme akışı" görünümüne çevirir
  async function allObligations(today) {
    today = today || OM.todayStr();
    var recs = await OM.db.all('records');
    var periods = await OM.db.all('card_periods');
    var cards = await OM.db.all('cards');
    var cardById = {};
    cards.forEach(function (c) { cardById[c.id] = c; });

    var out = [];
    recs.forEach(function (r) {
      if (r.recurrence && !r.parentId) return; // şablon yük sayılmaz, örnekler sayılır
      out.push({
        type: r.kind, id: r.id, name: r.name, institution: r.institution || '',
        category: r.category || '', amount: r.amount || 0,
        payable: payableOf(r), paidAmount: r.paidAmount || 0,
        dueDate: r.dueDate, status: OM.dueStatus(r, today), raw: r
      });
    });
    periods.forEach(function (p) {
      // Borç HENÜZ GİRİLMEMİŞ açık dönem yükümlülük sayılmaz:
      // 0 TL'lik döneme "gecikmiş" uyarısı asla gösterilmez.
      if (p.status !== 'closed' && (p.statementAmount || 0) === 0) return;
      var c = cardById[p.cardId] || { name: 'Kart', bank: '' };
      var status;
      if (p.status === 'closed') status = 'paid';
      else status = OM.dueStatus({ status: 'open', dueDate: p.dueDate }, today);
      out.push({
        type: 'card_period', id: p.id, name: c.name + ' Ekstre',
        institution: c.bank || '', category: 'Kredi Kartı',
        amount: p.statementAmount || 0, payable: periodBalance(p), paidAmount: p.paidAmount || 0,
        dueDate: p.dueDate, status: status, raw: p
      });
    });
    return out;
  }

  async function dashboardStats(today) {
    today = today || OM.todayStr();
    var obs = await allObligations(today);
    var t = OM.strToDate(today);
    var monthKey = today.slice(0, 7);
    var nextMonthD = new Date(t.getFullYear(), t.getMonth() + 1, 1);
    var nextMonthKey = nextMonthD.getFullYear() + '-' + OM.pad2(nextMonthD.getMonth() + 1);

    var s = {
      monthDue: 0, monthPaid: 0, upcomingAmount: 0, overdueAmount: 0,
      todayAmount: 0, in7: 0, in30: 0,
      overdueList: [], soonList: [], todayList: [], recentPaid: []
    };

    obs.forEach(function (o) {
      var oKey = (o.dueDate || '').slice(0, 7);
      if (o.status === 'cancelled') return;
      if (oKey === monthKey) s.monthDue += (o.status === 'paid' ? o.amount : o.payable);
      if (o.status === 'overdue') { s.overdueAmount += o.payable; s.overdueList.push(o); }
      if (o.status === 'today') { s.todayAmount += o.payable; s.todayList.push(o); }
      if (o.status === 'soon' || o.status === 'upcoming') s.upcomingAmount += o.payable;
      var d = OM.diffDays(today, o.dueDate);
      if (o.status !== 'paid' && d !== null && d >= 0 && d <= 7) s.in7 += o.payable;
      if (o.status !== 'paid' && d !== null && d >= 0 && d <= 30) s.in30 += o.payable;
    });

    // ödenenler (bu ay içinde ödeme tarihi olan)
    var pays = await OM.db.all('payments');
    pays.forEach(function (p) {
      if (p.date.slice(0, 7) === monthKey) s.monthPaid += p.amount;
    });

    s.soonList = obs.filter(function (o) {
      return ['today', 'soon', 'upcoming'].indexOf(o.status) > -1;
    }).sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });

    s.recentPaid = obs.filter(function (o) { return o.status === 'paid'; })
      .sort(function (a, b) {
        var da = (a.raw.paidDate || a.raw.dueDate || ''), db = (b.raw.paidDate || b.raw.dueDate || '');
        return da < db ? 1 : -1;
      }).slice(0, 6);

    var next = obs.filter(function (o) { return o.status !== 'paid' && o.status !== 'cancelled'; })
      .sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; })[0] || null;
    s.nextImportant = next;

    // Aylık ödeme grafiği: son 6 ay (ödenen) + gelecek 3 ay (planlanan)
    var monthly = [];
    for (var i = -5; i <= 3; i++) {
      var d = new Date(t.getFullYear(), t.getMonth() + i, 1);
      var key = d.getFullYear() + '-' + OM.pad2(d.getMonth() + 1);
      var paidSum = 0, planSum = 0;
      pays.forEach(function (p) { if (p.date.slice(0, 7) === key) paidSum += p.amount; });
      obs.forEach(function (o) {
        if ((o.dueDate || '').slice(0, 7) === key && o.status !== 'cancelled') planSum += (o.amount || 0);
      });
      monthly.push({ key: key, label: OM.AYLAR[d.getMonth()].slice(0, 3), paid: paidSum, planned: planSum, future: i > 0 });
    }
    s.monthly = monthly;

    // kategori bazlı (bu ay planlı)
    var byCat = {};
    obs.forEach(function (o) {
      if ((o.dueDate || '').slice(0, 7) !== monthKey || o.status === 'cancelled') return;
      var c = o.category || 'Diğer';
      byCat[c] = (byCat[c] || 0) + (o.amount || 0);
    });
    s.byCategory = Object.keys(byCat).map(function (k) { return { label: k, value: byCat[k] }; })
      .sort(function (a, b) { return b.value - a.value; });

    s.nextMonthKey = nextMonthKey;
    return s;
  }

  /* ================= BÜTÇE ================= */
  // bütçeler store'u records değil: settings içinde değil, meta'da
  async function getBudgets(monthKey) {
    var meta = await OM.db.get('meta', 'budgets');
    return (meta && meta.data) || { monthly: 0, categories: {} };
  }
  async function saveBudgets(data) {
    await OM.db.put('meta', { id: 'budgets', data: data });
    OM.events.emit('data-changed');
  }
  async function budgetStatus(today) {
    today = today || OM.todayStr();
    var budgets = await getBudgets();
    var obs = await allObligations(today);
    var monthKey = today.slice(0, 7);
    var planned = 0, actual = 0, byCatActual = {}, byCatPlanned = {};
    obs.forEach(function (o) {
      if ((o.dueDate || '').slice(0, 7) !== monthKey || o.status === 'cancelled') return;
      if (o.status === 'paid') { actual += o.amount; }
      else planned += o.payable;
      var c = o.category || 'Diğer';
      byCatPlanned[c] = (byCatPlanned[c] || 0) + (o.amount || 0);
    });
    var pays = await OM.db.all('payments');
    pays.forEach(function (p) { if (p.date.slice(0, 7) === monthKey) byCatActual._all = (byCatActual._all || 0) + p.amount; });

    function forecast(days) {
      var sum = 0;
      obs.forEach(function (o) {
        if (o.status === 'paid' || o.status === 'cancelled') return;
        var d = OM.diffDays(today, o.dueDate);
        if (d !== null && d >= 0 && d <= days) sum += o.payable;
      });
      return sum;
    }
    return {
      budgets: budgets, planned: planned, actual: actual,
      remaining: (budgets.monthly || 0) - actual,
      byCatActual: byCatActual, byCatPlanned: byCatPlanned,
      f30: forecast(30), f60: forecast(60), f90: forecast(90)
    };
  }

  /* ================= RAPORLAR ================= */
  async function reportData(year, today) {
    today = today || OM.todayStr();
    var obs = await allObligations(today);
    var pays = await OM.db.all('payments');
    var cards = await OM.db.all('cards');

    var monthlyPaid = {}; // yyyy-mm -> toplam
    pays.forEach(function (p) {
      var k = p.date.slice(0, 7);
      monthlyPaid[k] = (monthlyPaid[k] || 0) + p.amount;
    });
    var yearTotal = 0;
    Object.keys(monthlyPaid).forEach(function (k) {
      if (k.slice(0, 4) === String(year)) yearTotal += monthlyPaid[k];
    });
    var byCatYear = {};
    obs.forEach(function (o) {
      if ((o.dueDate || '').slice(0, 4) !== String(year) || o.status === 'cancelled') return;
      var c = o.category || 'Diğer';
      byCatYear[c] = (byCatYear[c] || 0) + (o.amount || 0);
    });
    var cardDebts = [];
    for (var i = 0; i < cards.length; i++) {
      var sm = await cardSummary(cards[i].id, today);
      cardDebts.push({ name: cards[i].name, bank: cards[i].bank, debt: sm.totalDebt });
    }
    var unpaid = 0, paidTotal = 0, overdue = 0;
    obs.forEach(function (o) {
      if (o.status === 'cancelled') return;
      if (o.status === 'paid') paidTotal += o.amount;
      else { unpaid += o.payable; if (o.status === 'overdue') overdue += o.payable; }
    });
    // gelecek 6 ay tahmini yük
    var upcomingMonths = [];
    var t = OM.strToDate(today);
    for (var j = 1; j <= 6; j++) {
      var d = new Date(t.getFullYear(), t.getMonth() + j, 1);
      var key = d.getFullYear() + '-' + OM.pad2(d.getMonth() + 1);
      var sum = 0;
      obs.forEach(function (o) {
        if ((o.dueDate || '').slice(0, 7) === key && o.status !== 'paid' && o.status !== 'cancelled') sum += o.payable;
      });
      upcomingMonths.push({ key: key, label: OM.AYLAR[d.getMonth()].slice(0, 3), value: sum });
    }
    return {
      monthlyPaid: monthlyPaid, yearTotal: yearTotal,
      byCatYear: Object.keys(byCatYear).map(function (k) { return { label: k, value: byCatYear[k] }; })
        .sort(function (a, b) { return b.value - a.value; }),
      cardDebts: cardDebts, unpaid: unpaid, paidTotal: paidTotal, overdue: overdue,
      upcomingMonths: upcomingMonths
    };
  }

  return {
    FREQS: FREQS, BILL_CATEGORIES: BILL_CATEGORIES, TAX_CATEGORIES: TAX_CATEGORIES,
    ROUTINE_CATEGORIES: ROUTINE_CATEGORIES, PAY_METHODS: PAY_METHODS,
    saveRecord: saveRecord, deleteRecord: deleteRecord, generateOccurrences: generateOccurrences,
    generateAll: generateAll, nextAfter: nextAfter,
    saveCard: saveCard, generateCardPeriods: generateCardPeriods, computeDueDate: computeDueDate,
    periodBalance: periodBalance, refreshPeriodStatus: refreshPeriodStatus, cardSummary: cardSummary,
    addPayment: addPayment, deletePayment: deletePayment, updatePayment: updatePayment,
    paymentsFor: paymentsFor,
    payableOf: payableOf, allObligations: allObligations, dashboardStats: dashboardStats,
    getBudgets: getBudgets, saveBudgets: saveBudgets, budgetStatus: budgetStatus,
    reportData: reportData
  };
})();
