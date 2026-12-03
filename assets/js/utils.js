/* =========================================================
 * ÖDEME MERKEZİ - utils.js
 * Tarih, para birimi, doğrulama ve yardımcı fonksiyonlar.
 * Tüm parasal değerler TAM SAYI KURUŞ olarak saklanır.
 * ========================================================= */
'use strict';

var OM = (typeof OM !== 'undefined') ? OM : {};

/* ---------- Kimlik üretici ---------- */
OM.uid = function (prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + '_' +
    Math.random().toString(36).slice(2, 10);
};

/* ---------- Para birimi (kuruş <-> TL) ---------- */
// "1.250,50" / "1250.50" / "1.250" / "1250,5 TL" gibi girdileri kuruşa çevirir.
OM.parseAmountToKurus = function (input) {
  if (input === null || input === undefined) return null;
  var s = String(input).trim();
  if (!s) return null;
  s = s.replace(/[^\d.,-]/g, '');           // TL, boşluk vb. temizle
  if (!s || s === '-') return null;
  var lastComma = s.lastIndexOf(',');
  var lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {              // 1.250,50 -> binlik nokta
      s = s.replace(/\./g, '').replace(',', '.');
    } else {                                 // 1,250.50 -> binlik virgül
      s = s.replace(/,/g, '');
    }
  } else if (lastComma > -1) {               // sadece virgül
    var parts = s.split(',');
    if (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0])) {
      s = s.replace(',', '');                // 1,250 => binlik
    } else {
      s = s.replace(',', '.');
    }
  } else if (lastDot > -1) {                 // sadece nokta
    var p2 = s.split('.');
    if (p2.length === 2 && p2[1].length === 3) {
      // Türkçe gösterimde nokta binlik ayıracıdır: "1.250" => 1250 TL
      s = s.replace(/\./g, '');
    } else if (p2.length > 2) {
      s = s.replace(/\./g, '');
    }
  }
  var v = parseFloat(s);
  if (isNaN(v)) return null;
  return Math.round(v * 100);                // kuruş
};

var TL_FORMAT = (typeof Intl !== 'undefined' && Intl.NumberFormat)
  ? new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  : null;

// kuruş -> "1.250,50"
OM.formatKurus = function (kurus) {
  var v = (typeof kurus === 'number' && isFinite(kurus) ? kurus : 0) / 100;
  var neg = v < 0;
  v = Math.abs(v);
  var str = TL_FORMAT ? TL_FORMAT.format(v) : v.toFixed(2).replace('.', ',');
  return (neg ? '-' : '') + str + ' ₺';
};

// giriş kutusu için ondalıklı sayı (TL) metne çevirme
OM.kurusToInput = function (kurus) {
  if (kurus === null || kurus === undefined || kurus === '') return '';
  var v = Number(kurus) / 100;
  return String(Math.round(v * 100) / 100).replace('.', ',');
};

/* ---------- Tarih yardımcıları (YEREL saat dilimi, yyyy-mm-dd string) ---------- */
OM.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

OM.dateToStr = function (d) {
  return d.getFullYear() + '-' + OM.pad2(d.getMonth() + 1) + '-' + OM.pad2(d.getDate());
};

// "yyyy-mm-dd" -> yeni Date (yerel öğle vakti: gün kayması yaşamaz)
OM.strToDate = function (s) {
  if (!s) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0, 0);
};

OM.todayStr = function () {
  var d = new Date();
  return OM.dateToStr(d);
};

OM.isValidDateStr = function (s) {
  var d = OM.strToDate(s);
  if (!d) return false;
  return OM.dateToStr(d) === s;
};

OM.daysInMonth = function (year, monthIdx) { // monthIdx: 0-11
  return new Date(year, monthIdx + 1, 0).getDate();
};

OM.isLeapYear = function (y) {
  return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
};

// aya gün eklerken ay sonunu kırpması: 31 Ocak +1 ay -> 28/29 Şubat
OM.addMonthsClamped = function (year, monthIdx, day) {
  var max = OM.daysInMonth(year, monthIdx);
  var d = new Date(year, monthIdx, Math.min(day, max), 12, 0, 0, 0);
  return d;
};

OM.addDays = function (dateStr, n) {
  var d = OM.strToDate(dateStr);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return OM.dateToStr(d);
};

OM.addMonths = function (dateStr, n, clamp) {
  var d = OM.strToDate(dateStr);
  if (!d) return null;
  var day = d.getDate();
  var total = d.getMonth() + n;
  var y = d.getFullYear() + Math.floor(total / 12);
  var m = ((total % 12) + 12) % 12;
  if (clamp === false) {
    var r = new Date(d.getFullYear(), d.getMonth() + n, day, 12, 0, 0, 0);
    return OM.dateToStr(r);
  }
  return OM.dateToStr(OM.addMonthsClamped(y, m, day));
};

// iki tarih günü farkı (to - from), yerel
OM.diffDays = function (fromStr, toStr) {
  var a = OM.strToDate(fromStr), b = OM.strToDate(toStr);
  if (!a || !b) return null;
  var ms = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
           Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  return Math.round(ms / 86400000);
};

var GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
OM.GUNLER = GUNLER;
OM.AYLAR = AYLAR;

// "15.12.2026 Pazartesi"
OM.formatDateLong = function (s) {
  var d = OM.strToDate(s);
  if (!d) return '—';
  return OM.pad2(d.getDate()) + '.' + OM.pad2(d.getMonth() + 1) + '.' + d.getFullYear() +
    ' ' + GUNLER[d.getDay()];
};

// "15.12.2026"
OM.formatDateShort = function (s) {
  var d = OM.strToDate(s);
  if (!d) return '—';
  return OM.pad2(d.getDate()) + '.' + OM.pad2(d.getMonth() + 1) + '.' + d.getFullYear();
};

// "Aralık 2026"
OM.formatMonthYear = function (year, monthIdx) {
  return AYLAR[monthIdx] + ' ' + year;
};

// "14.03.2026 09:41"
OM.formatDateTime = function (ts) {
  var d = new Date(ts);
  return OM.pad2(d.getDate()) + '.' + OM.pad2(d.getMonth() + 1) + '.' + d.getFullYear() +
    ' ' + OM.pad2(d.getHours()) + ':' + OM.pad2(d.getMinutes());
};

// "bugün / yarın / dün / n gün kaldı / n gün gecikti"
OM.relativeDueText = function (dueStr, today) {
  var n = OM.diffDays(today || OM.todayStr(), dueStr);
  if (n === null) return '';
  if (n === 0) return 'bugün';
  if (n === 1) return 'yarın';
  if (n === -1) return 'dün';
  if (n > 1) return n + ' gün kaldı';
  return Math.abs(n) + ' gün gecikti';
};

/* ---------- Durum hesabı ---------- */
// Dönüş: 'paid' | 'cancelled' | 'overdue' | 'today' | 'soon' (<=3g) | 'upcoming' (<=7g) | 'future'
OM.dueStatus = function (rec, today) {
  today = today || OM.todayStr();
  if (rec.status === 'cancelled') return 'cancelled';
  if (rec.status === 'paid') return 'paid';
  var n = OM.diffDays(today, rec.dueDate);
  if (n === null) return 'future';
  if (n < 0) return 'overdue';
  if (n === 0) return 'today';
  if (n <= 3) return 'soon';
  if (n <= 7) return 'upcoming';
  return 'future';
};

OM.STATUS_META = {
  paid:      { label: 'Ödendi',        cls: 'st-paid' },
  cancelled: { label: 'İptal',         cls: 'st-cancelled' },
  overdue:   { label: 'Gecikmiş',      cls: 'st-overdue' },
  today:     { label: 'Bugün Ödenmeli',cls: 'st-today' },
  soon:      { label: 'Çok Yakında',   cls: 'st-soon' },
  upcoming:  { label: 'Yaklaşıyor',    cls: 'st-upcoming' },
  future:    { label: 'Zamanı Gelmedi',cls: 'st-future' },
  open:      { label: 'Açık',          cls: 'st-future' }
};

OM.KIND_META = {
  card_period: { label: 'Kredi Kartı', color: '#8b5cf6' },
  bill:        { label: 'Fatura',      color: '#0ea5e9' },
  tax:         { label: 'Vergi / Resmi', color: '#f59e0b' },
  routine:     { label: 'Rutin Ödeme', color: '#10b981' }
};

/* ---------- Doğrulama ---------- */
OM.esc = function (s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

OM.isBankCardNumber = function (s) {
  var digits = String(s || '').replace(/\D/g, '');
  return digits.length >= 13 && digits.length <= 19; // kart numarası girmeye çalışıyor mu
};

/* ---------- Ayarlar (LocalStorage) ---------- */
OM.settings = {
  _key: 'om_settings_v1',
  _defaults: {
    firstRun: false,
    theme: 'dark',
    dateFormat: 'DD.MM.YYYY',
    reminders: { enabled: true, daysBefore: [7, 3, 1], dayOf: true, afterOverdue: [1, 3] },
    browserNotifications: false,
    backupReminderDays: 7,
    lastBackupAt: null,
    autoMirror: true
  },
  all: function () {
    var out = {};
    var raw = null;
    try { raw = localStorage.getItem(this._key); } catch (e) { raw = null; }
    var saved = {};
    try { saved = raw ? JSON.parse(raw) : {}; } catch (e) { saved = {}; }
    for (var k in this._defaults) out[k] = this._defaults[k];
    for (var k2 in saved) out[k2] = saved[k2];
    // derin birleşim: reminders
    out.reminders = Object.assign({}, this._defaults.reminders, saved.reminders || {});
    return out;
  },
  set: function (patch) {
    var cur = this.all();
    var next = Object.assign(cur, patch);
    try { localStorage.setItem(this._key, JSON.stringify(next)); } catch (e) { /* sessiz */ }
    return next;
  }
};

/* ---------- Basit olay yayıncısı ---------- */
OM.events = {
  _m: {},
  on: function (name, fn) { (this._m[name] = this._m[name] || []).push(fn); },
  emit: function (name, data) {
    (this._m[name] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } });
  }
};

/* ---------- Base64 encoding (fallback) ---------- */
OM.base64Encode = function (str) {
  // Simple base64 encoding without btoa
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var result = '';
  var i = 0;
  var c1, c2, c3;
  str = unescape(encodeURIComponent(str)); // UTF-8 to bytes
  while (i < str.length) {
    c1 = str.charCodeAt(i++) & 0xff;
    if (i === str.length) {
      result += chars.charAt(c1 >> 2);
      result += chars.charAt((c1 & 0x3) << 4);
      result += '==';
      break;
    }
    c2 = str.charCodeAt(i++);
    if (i === str.length) {
      result += chars.charAt(c1 >> 2);
      result += chars.charAt(((c1 & 0x3) << 4) | ((c2 & 0xf0) >> 4));
      result += chars.charAt((c2 & 0xf) << 2);
      result += '=';
      break;
    }
    c3 = str.charCodeAt(i++);
    result += chars.charAt(c1 >> 2);
    result += chars.charAt(((c1 & 0x3) << 4) | ((c2 & 0xf0) >> 4));
    result += chars.charAt(((c2 & 0xf) << 2) | ((c3 & 0xc0) >> 6));
    result += chars.charAt(c3 & 0x3f);
  }
  return result;
};

/* ---------- DOM yardımcısı ---------- */
OM.el = function (tag, attrs, html) {
  var e = document.createElement(tag);
  if (attrs) for (var k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k.indexOf('data-') === 0 || k === 'id' || k === 'type' || k === 'value' || k === 'href' || k === 'colspan') e.setAttribute(k, attrs[k]);
    else e[k] = attrs[k];
  }
  if (html !== undefined) e.innerHTML = html;
  return e;
};
OM.qs = function (sel, root) { return (root || document).querySelector(sel); };
OM.qsa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
