tests/ — Otomatik testler
=========================

1) run-tests.js : İşlev testleri (21 adet). Uygulamanın gerçek js dosyalarını
   Node içinde yükler; tarih/kuruş/dönem/hatırlatma/yedek senaryolarını
   doğrular. Bağımlılık YOKTUR:  node tests/run-tests.js
2) dom-test.js  : DOM entegrasyon testleri (17 adet). index.html'i jsdom ile
   yükleyip arayüz akışlarını tıklayarak test eder.
   jsdom bu klasördeki node_modules içindedir (internet bağlantısı olan bir
   ortamda bir kez kuruldu):  node tests/dom-test.js

Bilgisayar Node.js yoksa bile UYGULAMA sorunsuz çalışır; testler yalnızca
geliştirici doğrulaması içindir.

Son çalıştırma: 28.11.2026 — 21/21 ve 17/17 GEÇTİ (TEST_REPORT.md).
