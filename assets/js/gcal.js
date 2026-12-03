/* =========================================================
 * ÖDEME MERKEZİ - gcal.js
 * Google Takvim uyumlu .ics (iCalendar) üretimi.
 * Tamamen çevrimdışı: dosya burada üretilir, kullanıcı
 * Google Takvim'in "İçe aktar" ekranından yükler.
 * UID'ler sabit olduğu için aynı dosyayı tekrar içe
 * aktarmak yinelenen etkinlik oluşturmaz (Google aynı UID'li
 * etkinliği günceller).
 * ========================================================= */
'use strict';
OM.gcal = (function () {

  var KIND_ICON = { card_period: '💳', bill: '🧾', tax: '🏛️', routine: '🔄' };

  /* ---------- ICS yardımcıları ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;')
      .replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function fold(line) {
    // RFC 5545: satırlar en fazla 75 OKTET; devam satırı boşlukla başlar.
    var out = [], cur = '', b = 0;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      var cb = c.charCodeAt(0) < 128 ? 1 : 3; // Türkçe harfler UTF-8'te 2-3 oktet
      if (b + cb > 72) { out.push(cur); cur = ' '; b = 1; }
      cur += c; b += cb;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  function d8(dateStr) { return String(dateStr).replace(/-/g, ''); }
  function nextDay(dateStr) { return OM.addDays(dateStr, 1).replace(/-/g, ''); }
  function nowStamp() {
    var d = new Date();
    return d.getUTCFullYear() + OM.pad2(d.getUTCMonth() + 1) + OM.pad2(d.getUTCDate()) +
      'T' + OM.pad2(d.getUTCHours()) + OM.pad2(d.getUTCMinutes()) + OM.pad2(d.getUTCSeconds()) + 'Z';
  }

  /* ---------- Ödenecek yükümlülükleri topla ---------- */
  // opts: {horizonDays, kinds:{card_period,bill,tax,routine}}
  function collect(opts, today) {
    today = today || OM.todayStr();
    return OM.logic.allObligations(today).then(function (obs) {
      var limit = OM.addDays(today, opts.horizonDays || 60);
      return obs.filter(function (o) {
        if (o.status === 'paid' || o.status === 'cancelled') return false;
        if (!o.payable || o.payable <= 0) return false;         // borç girilmemiş/ödenmiş → takvime girmez
        if (!opts.kinds[o.type]) return false;
        if (o.dueDate < today) return true;                      // gecikmişler de eklensin (kırmızı uyarı Google'da)
        return o.dueDate <= limit;
      }).sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : 1; });
    });
  }

  /* ---------- ICS metni üret ---------- */
  // events: collect() çıktısı; opts: {allDay, alarms:[7,3,1,0], title}
  function buildIcs(events, opts) {
    opts = opts || {};
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Odeme Merkezi//ODEME_MERKEZI TR//',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc(opts.title || 'Ödeme Merkezi'),
      'X-WR-CALDESC:' + esc('Kişisel ödeme merkezi — son ödeme tarihleri'),
      'X-WR-TIMEZONE:Europe/Istanbul'
    ];
    var stamp = nowStamp();
    events.forEach(function (o) {
      var icon = KIND_ICON[o.type] || '💰';
      var summary = icon + ' Ödeme: ' + o.name + ' — ' + OM.formatKurus(o.payable);
      var desc = [
        'Kaynak: Ödeme Merkezi',
        'Tür: ' + ((OM.KIND_META[o.type] || {}).label || o.type) + (o.category ? ' / ' + o.category : ''),
        o.institution ? 'Kurum/Banka: ' + o.institution : '',
        'Son ödeme tarihi: ' + OM.formatDateLong(o.dueDate),
        'Tutar (kalan): ' + OM.formatKurus(o.payable),
        o.amount > o.payable ? 'Toplam kayıt tutarı: ' + OM.formatKurus(o.amount) + ' (kısmi ödeme var)' : '',
        o.raw && o.raw.minimumAmount ? 'Asgari ödeme: ' + OM.formatKurus(o.raw.minimumAmount) : '',
        o.raw && o.raw.periodLabel ? 'Dönem: ' + o.raw.periodLabel : '',
        o.raw && o.raw.accountNo ? 'Abone/Referans No: ' + o.raw.accountNo : '',
        o.raw && o.raw.note ? 'Not: ' + o.raw.note : ''
      ].filter(Boolean).join('\n');

      lines.push('BEGIN:VEVENT');
      lines.push('UID:OM-' + o.id + '@odeme-merkezi');
      lines.push('DTSTAMP:' + stamp);
      if (opts.allDay) {
        lines.push('DTSTART;VALUE=DATE:' + d8(o.dueDate));
        lines.push('DTEND;VALUE=DATE:' + nextDay(o.dueDate));
      } else {
        lines.push('DTSTART;TZID=Europe/Istanbul:' + d8(o.dueDate) + 'T090000');
        lines.push('DTEND;TZID=Europe/Istanbul:' + d8(o.dueDate) + 'T093000');
      }
      lines.push('SUMMARY:' + esc(summary));
      lines.push('DESCRIPTION:' + esc(desc));
      lines.push('CATEGORIES:' + esc(((OM.KIND_META[o.type] || {}).label || 'Ödeme')));
      lines.push('STATUS:CONFIRMED');
      (opts.alarms || []).forEach(function (d) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + esc(summary));
        lines.push(d === 0 ? 'TRIGGER;RELATED=START:PT0M' : 'TRIGGER:-P' + d + 'DT0H0M');
        lines.push('END:VALARM');
      });
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  function downloadIcs(text) {
    var name = 'odeme-merkezi-takvim_' + stampName() + '.ics';
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return name;
  }
  function stampName() {
    var d = new Date();
    return d.getFullYear() + OM.pad2(d.getMonth() + 1) + OM.pad2(d.getDate());
  }

  /* ---------- Kullanıcı diyaloğu ---------- */
  function exportDialog() {
    var body = OM.el('div');
    body.appendChild(OM.el('p', { class: 'muted small', style: 'margin-top:0' },
      'Aşağıdaki seçeneklerle bir takvim dosyası (.ics) oluşturulur. Google Takvim → ' +
      'Ayarlar → "Diğer takvimler → İçe aktarma" ile dosyayı yükleyin. Dosya tamamen bu ' +
      'bilgisayarda üretilir; internet yalnızca Google\'a yüklerken gerekir.'));

    var fKapsam = OM.ui.field({
      key: 'kapsam', label: 'Hangi tarih aralığı?', type: 'select', value: '90',
      options: [{ value: '30', label: 'Önümüzdeki 30 gün' }, { value: '60', label: 'Önümüzdeki 60 gün' },
        { value: '90', label: 'Önümüzdeki 90 gün (önerilen)' }, { value: '365', label: 'Önümüzdeki 12 ay' }]
    });
    var fKart = OM.ui.field({ key: 'k_kart', label: '💳 Kredi kartı ekstreleri (borçlu dönemler)', type: 'checkbox' });
    fKart.input.checked = true;
    var fFatura = OM.ui.field({ key: 'k_fatura', label: '🧾 Faturalar', type: 'checkbox' });
    fFatura.input.checked = true;
    var fVergi = OM.ui.field({ key: 'k_vergi', label: '🏛️ Vergi / resmi ödemeler', type: 'checkbox' });
    fVergi.input.checked = true;
    var fRutin = OM.ui.field({ key: 'k_rutin', label: '🔄 Rutin ödemeler', type: 'checkbox' });
    fRutin.input.checked = true;
    var fAllDay = OM.ui.field({ key: 'allday', label: 'Tüm gün etkinliği olarak ekle (kapalıysa 09:00)', type: 'checkbox' });
    fAllDay.input.checked = false;

    var remWrap = OM.el('fieldset', { class: 'fset', style: 'margin-top:10px' });
    remWrap.appendChild(OM.el('legend', {}, 'Google Takvim hatırlatıcıları'));
    var alarms = [];
    [[7, '7 gün önce'], [3, '3 gün önce'], [1, '1 gün önce'], [0, 'Ödeme günü (sabah 09:00 / gün başı)']]
      .forEach(function (a) {
        var f = OM.ui.field({ key: 'al' + a[0], label: a[1], type: 'checkbox' });
        f.input.checked = a[0] === 1 || a[0] === 0;
        alarms.push({ d: a[0], f: f });
        remWrap.appendChild(f.wrap);
      });
    remWrap.appendChild(OM.el('div', { class: 'hint' }, 'Gecikmiş ödemeler de takvime eklenir; Google üzerinde kırmızı geçmiş etkinlik olarak görünür.'));

    var g = OM.el('div', { class: 'form-grid' });
    [fKapsam, fAllDay].forEach(function (f) { g.appendChild(f.wrap); });
    body.appendChild(g);
    var kg = OM.el('div', { class: 'form-grid' });
    [fKart, fFatura, fVergi, fRutin].forEach(function (f) { kg.appendChild(f.wrap); });
    body.appendChild(kg);
    body.appendChild(remWrap);
    var preview = OM.el('div', { class: 'hint', style: 'margin-top:8px' });
    body.appendChild(preview);

    var foot = OM.el('div');
    var cancel = OM.el('button', { class: 'btn' }, 'Vazgeç');
    cancel.onclick = function () { OM.ui.closeModal(); };
    var ok = OM.el('button', { class: 'btn primary' }, '⬇ .ics Dosyasını Oluştur');
    ok.onclick = function () {
      var horizon = parseInt(fKapsam.getValue(), 10) || 90;
      var opts = {
        horizonDays: horizon,
        kinds: {
          card_period: fKart.getValue(), bill: fFatura.getValue(),
          tax: fVergi.getValue(), routine: fRutin.getValue()
        },
        allDay: fAllDay.getValue(),
        alarms: alarms.filter(function (a) { return a.f.getValue(); }).map(function (a) { return a.d; })
      };
      collect(opts).then(function (events) {
        if (!events.length) { OM.toast('Seçilen aralıkta ödenecek kayıt yok.', 'warn'); return; }
        var ics = buildIcs(events, opts);
        var name = downloadIcs(ics);
        OM.ui.closeModal();
        showImportHelp(name, events.length);
        OM.toast('Takvim dosyası oluşturuldu: ' + name, 'ok', 6000);
      });
    };
    foot.appendChild(cancel); foot.appendChild(ok);
    OM.ui.openModal({ title: '📅 Google Takvime Aktar (.ics)', body: body, foot: foot });
  }

  function showImportHelp(name, count) {
    var body = OM.el('div');
    body.innerHTML =
      '<p><b>' + count + ' ödeme</b> için <b>' + OM.esc(name) + '</b> dosyası indirildi. Google Takvim\'e eklemek için:</p>' +
      '<ol style="line-height:1.9">' +
      '<li><b>calendar.google.com</b> adresini açın.</li>' +
      '<li>Sol tarafta <b>Diğer takvimler</b> yanındaki <b>＋ → İçe aktarma</b> yolunu izleyin.</li>' +
      '<li>İndirilen <b>' + OM.esc(name) + '</b> dosyasını sürükleyip seçin.</li>' +
      '<li>Hedef takvim seçin (öneri: "Ödeme Merkezi" adında yeni takvim oluşturun — ' +
      'renk atayınca ödemeleriniz takvimde renkli görünür).</li>' +
      '<li><b>İçe aktar</b> butonuna basın. Bitti!</li>' +
      '</ol>' +
      '<p class="small muted">💡 Veriler değiştiğinde (yeni kayıt/ödeme) bu işlemi tekrarlayın: ' +
      'aynı etkinlik kimlikleri (UID) sayesinde Google Takvim yinelenen oluşturmaz, mevcutları günceller. ' +
      'Android telefonlarda Google Takvim uygulaması aynı hatırlatıcıları bildirim olarak gösterir.</p>';
    var foot = OM.el('div');
    var b = OM.el('button', { class: 'btn primary' }, 'Anladım');
    b.onclick = function () { OM.ui.closeModal(); };
    foot.appendChild(b);
    OM.ui.openModal({ title: '📲 Google Takvim\'e Yükleme', body: body, foot: foot });
  }

  return { collect: collect, buildIcs: buildIcs, exportDialog: exportDialog, esc: esc };
})();
