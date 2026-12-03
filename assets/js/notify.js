/* =========================================================
 * ÖDEME MERKEZİ - notify.js
 * Akıllı hatırlatma motoru:
 *  - Uygulama açıkken periyodik kontrol (60 sn)
 *  - Kural başına günde en fazla 1 bildirim (dedupe notifyLog)
 *  - Tarayıcı bildirimi + uygulama içi zil + bildirim geçmişi
 *  - Ödenmiş kayıtlar için hatırlatma üretilmez
 * ========================================================= */
'use strict';
OM.notify = (function () {
  var timer = null;
  var unread = 0;
  var onBadge = [];

  var RULE_LABELS = {
    d7: '7 gün kaldı', d3: '3 gün kaldı', d1: 'Yarın son gün',
    dayOf: 'BUGÜN son ödeme günü', over1: '1 gün gecikti!', over3: '3 gün gecikti!',
    stOpen: 'Ekstre borcu girilmedi'
  };

  function rulesFor(rec, today) {
    // rec: {dueDate, name, kindLabel, paid:boolean, reminderCfg?}
    var cfg = (rec.reminderCfg) || OM.settings.all().reminders;
    if (cfg.enabled === false) return [];
    var out = [];
    var n = OM.diffDays(today, rec.dueDate); // pozitif: gün kaldı
    if (n === null || rec.paid) return out;
    (cfg.daysBefore || []).forEach(function (d) {
      if (n === d && d > 1) out.push({ rule: 'd' + d, msg: RULE_LABELS['d' + d] || (d + ' gün kaldı') });
    });
    if (n === 1 && (cfg.daysBefore || []).indexOf(1) > -1) out.push({ rule: 'd1', msg: RULE_LABELS.d1 });
    if (n === 0 && cfg.dayOf) out.push({ rule: 'dayOf', msg: RULE_LABELS.dayOf });
    if (n < 0) {
      (cfg.afterOverdue || []).forEach(function (d) {
        if (-n === d) out.push({ rule: 'over' + d, msg: RULE_LABELS['over' + d] || (d + ' gün gecikti') });
      });
    }
    return out;
  }

  async function collectCandidates(today) {
    var obs = await OM.logic.allObligations(today);
    var out = [];
    obs.forEach(function (o) {
      if (o.status === 'paid' || o.status === 'cancelled') return;
      var cfg = o.raw.reminders || null;
      var hits = rulesFor({
        dueDate: o.dueDate, name: o.name, paid: false, reminderCfg: cfg
      }, today);
      hits.forEach(function (h) {
        out.push({
          targetType: o.type === 'card_period' ? 'card_period' : 'record',
          targetId: o.id, rule: h.rule, msg: h.msg,
          title: o.name + (o.institution ? ' — ' + o.institution : ''),
          dueDate: o.dueDate, amount: o.payable
        });
      });
    });

    // Kredi kartı: ekstre borcu henüz GİRİLMEDİYSE zamanı gelince KULLANICAYA SOR.
    // (0 TL dönem gecikmiş uyarısı ASLA üretmez — yalnızca "tutarı gir" sorusu.)
    var st = OM.settings.all().reminders;
    if (st.enabled !== false) {
      var cards = await OM.db.all('cards');
      var periods = await OM.db.all('card_periods');
      var cardById = {};
      cards.forEach(function (c) { cardById[c.id] = c; });
      periods.forEach(function (p) {
        if (p.status === 'closed' || (p.statementAmount || 0) > 0 || (p.paidAmount || 0) > 0) return;
        var n = OM.diffDays(today, p.dueDate);          // ödemeye kalan gün
        var sinceSt = OM.diffDays(p.statementDate, today); // ekstre kesileli kaç gün oldu
        if (n === null || n < 0) return;                // geçmiş: soruna
        if (!(((sinceSt >= 0 && sinceSt <= 30) || n <= 10))) return; // çok eski/yeni değilse sus
        var c = cardById[p.cardId] || { name: 'Kart' };
        out.push({
          targetType: 'card_period', targetId: p.id, rule: 'stOpen',
          msg: 'ekstre borcu henüz girilmedi. Detayı açıp güncel tutarı girin.',
          title: c.name + (c.bank ? ' — ' + c.bank : ''),
          dueDate: p.dueDate, amount: 0, weekly: true
        });
      });
    }
    return out;
  }

  async function check(today) {
    today = today || OM.todayStr();
    var candidates = await collectCandidates(today);
    var log = await OM.db.all('notifyLog');
    var seen = {};
    log.forEach(function (l) { seen[l.key] = true; });

    var fresh = [];
    candidates.forEach(function (c) {
      // "Ekstre borcu girilmedi" sorusu haftada en fazla bir kez sorulur;
      // diğer kurallar günde en fazla bir kez.
      var scope = c.weekly
        ? 'hafta' + Math.floor(OM.diffDays('2020-01-06', today) / 7)
        : today;
      c.key = c.targetType + ':' + c.targetId + ':' + c.rule + ':' + c.dueDate + ':' + scope;
      if (!seen[c.key]) fresh.push(c);
    });
    if (!fresh.length) { updateBadge(log); return 0; }

    var settings = OM.settings.all();
    for (var i = 0; i < fresh.length; i++) {
      var c = fresh[i];
      var entry = {
        id: OM.uid('ntf'), key: c.key, targetType: c.targetType, targetId: c.targetId,
        rule: c.rule, title: c.title, message: c.msg + ' — son ödeme: ' + OM.formatDateShort(c.dueDate) +
          (c.amount ? ' (' + OM.formatKurus(c.amount) + ')' : ''),
        at: Date.now(), read: false
      };
      await OM.db.put('notifyLog', entry);
      log.push(entry);
      show(entry, settings);
    }
    updateBadge(log);
    OM.events.emit('notifications-changed');
    return fresh.length;
  }

  function show(entry, settings) {
    // Uygulama içi toast
    if (typeof OM.toast === 'function') {
      OM.toast('🔔 ' + entry.title + ' — ' + entry.message, 'warn', 8000);
    }
    // Tarayıcı bildirimi
    if (settings.browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification('Ödeme Merkezi: ' + entry.title, { body: entry.message }); }
      catch (e) { /* mobil/dosya kısıtı */ }
    }
  }

  function updateBadge(log) {
    unread = (log || []).filter(function (l) { return !l.read; }).length;
    onBadge.forEach(function (fn) { fn(unread); });
  }

  function onUnreadChange(fn) { onBadge.push(fn); }
  function getUnread() { return unread; }

  async function listAll() {
    var log = await OM.db.all('notifyLog');
    return log.sort(function (a, b) { return b.at - a.at; }).slice(0, 300);
  }

  async function markRead(id) {
    var e = await OM.db.get('notifyLog', id);
    if (!e) return;
    e.read = true;
    await OM.db.put('notifyLog', e);
    var log = await OM.db.all('notifyLog');
    updateBadge(log);
    OM.events.emit('notifications-changed');
  }

  async function markAllRead() {
    var log = await OM.db.all('notifyLog');
    for (var i = 0; i < log.length; i++) {
      if (!log[i].read) { log[i].read = true; await OM.db.put('notifyLog', log[i]); }
    }
    updateBadge(await OM.db.all('notifyLog'));
    OM.events.emit('notifications-changed');
  }

  async function clearLog() {
    var log = await OM.db.all('notifyLog');
    for (var i = 0; i < log.length; i++) await OM.db.remove('notifyLog', log[i].id);
    updateBadge([]);
    OM.events.emit('notifications-changed');
  }

  function requestBrowserPermission(cb) {
    if (typeof Notification === 'undefined') {
      cb('unsupported'); return;
    }
    Notification.requestPermission().then(function (p) {
      OM.settings.set({ browserNotifications: p === 'granted' });
      cb(p);
    }).catch(function () { cb('denied'); });
  }

  function start() {
    check();
    if (timer) clearInterval(timer);
    timer = setInterval(function () { check(); }, 60 * 1000);
  }
  function stop() { if (timer) clearInterval(timer); }

  return {
    check: check, start: start, stop: stop, listAll: listAll, markRead: markRead,
    markAllRead: markAllRead, clearLog: clearLog, getUnread: getUnread,
    onUnreadChange: onUnreadChange, requestBrowserPermission: requestBrowserPermission,
    RULE_LABELS: RULE_LABELS
  };
})();
