# libraries/

Bu uygulamada **harici JavaScript kütüphanesi kullanılmamıştır** (CDN yasağına
uygun olarak). Grafik motoru (çubuk / halka grafikler) tamamen yerel ve
bağımsız olarak `assets/js/charts.js` içinde SVG ile yazılmıştır; internet
olmadan çalışır.

Gelecekte bir kütüphane eklerseniz (ör. Chart.js) dosyayı buraya koyup
`index.html`'den yerel yolla (<script src="libraries/...">) dahil edin.
