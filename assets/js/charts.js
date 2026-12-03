/* =========================================================
 * ÖDEME MERKEZİ - charts.js
 * Bağımsız SVG grafik motoru (çubuk, çizgi, halka).
 * Harici kütüphane gerektirmez, çevrimdışı çalışır.
 * ========================================================= */
'use strict';
OM.charts = (function () {
  var SVGNS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function txt(x, y, str, size, anchor, fill) {
    var t = svgEl('text', { x: x, y: y, 'font-size': size || 11, 'text-anchor': anchor || 'middle', fill: fill || 'var(--text-dim)', 'font-family': 'inherit' });
    t.textContent = str;
    return t;
  }
  function tip(el, str) {
    var title = svgEl('title', {});
    title.textContent = str;
    el.appendChild(title);
  }

  /**
   * Dikey çubuk grafik. items: [{label, value, value2, color, future}]
   * value2 verilirse çift çubuk (ödenen/planlanan) çizilir.
   */
  function bars(container, items, opts) {
    opts = opts || {};
    container.innerHTML = '';
    var W = Math.max(320, container.clientWidth || 600), H = opts.height || 220;
    var padL = 64, padR = 12, padT = 14, padB = 34;
    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', height: H, class: 'chart-svg' });
    var has2 = items.some(function (i) { return i.value2 !== undefined; });
    var max = 1;
    items.forEach(function (i) {
      max = Math.max(max, i.value || 0, i.value2 || 0);
    });
    // y ekseni ızgarası
    for (var g = 0; g <= 4; g++) {
      var yy = padT + (H - padT - padB) * g / 4;
      svg.appendChild(svgEl('line', { x1: padL, y1: yy, x2: W - padR, y2: yy, class: 'chart-grid' }));
      var val = max * (4 - g) / 4;
      svg.appendChild(txt(padL - 6, yy + 4, shortMoney(val), 10, 'end'));
    }
    var innerW = W - padL - padR;
    var slot = innerW / Math.max(1, items.length);
    items.forEach(function (it, idx) {
      var x0 = padL + slot * idx;
      function bar(x, w, v, fill, name) {
        if (!v) return;
        var h = Math.max(2, (H - padT - padB) * (v / max));
        var r = svgEl('rect', {
          x: x, y: H - padB - h, width: w, height: h, rx: 3,
          fill: fill, opacity: it.future ? 0.45 : 1
        });
        tip(r, it.label + ' — ' + name + ': ' + OM.formatKurus(v));
        svg.appendChild(r);
      }
      if (has2) {
        var bw = Math.min(18, slot / 2.6);
        bar(x0 + slot / 2 - bw - 2, bw, it.value, it.color || 'var(--ok)', 'Ödenen');
        bar(x0 + slot / 2 + 2, bw, it.value2, 'var(--accent)', 'Planlanan');
      } else {
        var bw2 = Math.min(34, slot * 0.55);
        bar(x0 + (slot - bw2) / 2, bw2, it.value, it.color || 'var(--accent)', opts.name || 'Tutar');
      }
      svg.appendChild(txt(x0 + slot / 2, H - padB + 16, it.label, 11, 'middle', it.future ? 'var(--text-dim)' : 'var(--text)'));
    });
    if (has2) {
      var lg = svgEl('g', {});
      lg.appendChild(svgEl('rect', { x: W - 200, y: 2, width: 10, height: 10, fill: 'var(--ok)', rx: 2 }));
      lg.appendChild(txt(W - 186, 11, 'Ödenen', 10, 'start'));
      lg.appendChild(svgEl('rect', { x: W - 130, y: 2, width: 10, height: 10, fill: 'var(--accent)', rx: 2 }));
      lg.appendChild(txt(W - 116, 11, 'Planlanan', 10, 'start'));
      svg.appendChild(lg);
    }
    container.appendChild(svg);
  }

  // Halka (pasta) grafik. items: [{label, value, color}]
  var DONUT_COLORS = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444',
    '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#e11d48', '#06b6d4'];
  function donut(container, items, opts) {
    opts = opts || {};
    container.innerHTML = '';
    var H = opts.height || 220;
    var total = 0;
    items.forEach(function (i) { total += i.value; });
    var wrap = OM.el('div', { class: 'donut-wrap' });
    var size = H - 10, R = size / 2 - 6, r = R * 0.62, cx = size / 2, cy = size / 2;
    var svg = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size, width: size, height: size, class: 'chart-svg' });
    if (total <= 0) {
      svg.appendChild(txt(cx, cy, 'Veri yok', 13));
    } else {
      var angle = -Math.PI / 2;
      items.forEach(function (it, i) {
        if (!it.value) return;
        var frac = it.value / total;
        var a2 = angle + frac * Math.PI * 2;
        var large = frac > 0.5 ? 1 : 0;
        var color = it.color || DONUT_COLORS[i % DONUT_COLORS.length];
        var x1 = cx + R * Math.cos(angle), y1 = cy + R * Math.sin(angle);
        var x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
        var xi2 = cx + r * Math.cos(a2), yi2 = cy + r * Math.sin(a2);
        var xi1 = cx + r * Math.cos(angle), yi1 = cy + r * Math.sin(angle);
        var d;
        if (frac >= 0.9999) {
          d = 'M ' + (cx - R) + ' ' + cy + ' A ' + R + ' ' + R + ' 0 1 1 ' + (cx + R) + ' ' + cy +
              ' A ' + R + ' ' + R + ' 0 1 1 ' + (cx - R) + ' ' + cy + ' Z M ' + (cx - r) + ' ' + cy +
              ' A ' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 1 0 ' + (cx - r) + ' ' + cy + ' Z';
        } else {
          d = 'M ' + x1 + ' ' + y1 + ' A ' + R + ' ' + R + ' 0 ' + large + ' 1 ' + x2 + ' ' + y2 +
              ' L ' + xi2 + ' ' + yi2 + ' A ' + r + ' ' + r + ' 0 ' + large + ' 0 ' + xi1 + ' ' + yi1 + ' Z';
        }
        var path = svgEl('path', { d: d, fill: color, opacity: 0.92 });
        tip(path, it.label + ': ' + OM.formatKurus(it.value) + ' (%' + (frac * 100).toFixed(1).replace('.', ',') + ')');
        svg.appendChild(path);
        angle = a2;
      });
      var tt = txt(cx, cy - 2, 'Toplam', 11);
      var tv = txt(cx, cy + 15, shortMoney(total), 14, 'middle', 'var(--text)');
      tv.setAttribute('font-weight', '700');
      svg.appendChild(tt); svg.appendChild(tv);
    }
    wrap.appendChild(svg);
    var legend = OM.el('div', { class: 'donut-legend' });
    items.slice(0, 10).forEach(function (it, i) {
      var color = it.color || DONUT_COLORS[i % DONUT_COLORS.length];
      legend.appendChild(OM.el('div', { class: 'legend-item' },
        '<span class="legend-dot" style="background:' + color + '"></span>' +
        '<span class="legend-label">' + OM.esc(it.label) + '</span>' +
        '<span class="legend-val">' + OM.formatKurus(it.value) + '</span>'));
    });
    wrap.appendChild(legend);
    container.appendChild(wrap);
  }

  function shortMoney(kurus) {
    var v = kurus / 100;
    if (Math.abs(v) >= 1000000) return (v / 1000000).toFixed(1).replace('.', ',') + ' M';
    if (Math.abs(v) >= 1000) return Math.round(v / 1000) + ' b';
    return Math.round(v).toString();
  }

  return { bars: bars, donut: donut, shortMoney: shortMoney, DONUT_COLORS: DONUT_COLORS };
})();
