# 🧪 ÖDEME MERKEZİ — TEST VE KALİTE KONTROL RAPORU

Tarih: 28.11.2026 (güncellendi) · Ortam: Windows, Node.js v24 (mantık + DOM testleri), Python 3.12 (yerel sunucu + hatırlatma yardımcısı)

> **28.11 güncellemesi (kullanıcı geri bildirimi):** Gerçek verideki 0 TL'lik
> (borcu henüz girilmemiş) kredi kartı dönemleri yanlışlıkla "gecikmiş"
> görünüyordu. Düzeltildi: 0 TL dönem artık hiçbir yerde gecikmiş/load
> sayılmaz ve bildirim üretmez; bunun yerine ekstre kesim tarihi gelince
> uygulama **"ekstre borcunu gir" sorusu** sorar (haftada en fazla 1).
> Yeni işlev testleri 22-23 eklendi ve gerçek yedek dosyası üzerinde
> uçtan uca simülasyon doğrulandı (bkz. D bölümü).
> ## F. Sonraki güncellemelerin ek testleri

### Google Takvim (.ics) + boş-veri koruması
| Test | Sonuç |
|---|---|
| İŞLEV 24 — .ics VEVENT/UID/DTSTART(TZID)/virgül kaçışı/VALARM sayıları; ödenmiş·0 TL·aralık dışı kayıtların elenmesi; RFC 75-oktet satır sınırı; escape fonksiyonu | ✔ GEÇTİ |
| DOM D17 — Takvim ekranındaki "Google Takvim" butonu → diyalog → .ics üretimi + içe aktarma yardımı | ✔ GEÇTİ |
| Sunucu — `GET /api/backups` (yedek listesi), `POST /api/backup` (backups/ klasörüne yazar; bozuk/yanlış veri 400 RED) | ✔ DOĞRULANDI |
| Güvenlik — boş veritabanı artık yedek olarak YAZILMIYOR; "klasörden geri yükle" en yeni GEÇERLİ (boş olmayan) yedeği seçiyor (testte üreyen boş dosya bu düzeltmeyi tetikledi) | ✔ DÜZELTİLDİ |
| Gerçek yedekle ICS — 6 ödeme (4 emlak vergisi + kart ekstresi 4.267 ₺ + su 525 ₺); 202 satır, 75-oktet ihlali 0, BEGIN/END dengesi 31=31, 6 benzersiz UID, CRLF doğru | ✔ DOĞRULANDI |

Sonuç: **24/24 işlev + 18/18 DOM GEÇTİ.**


Testler iki katmanda çalıştırıldı:

1. **İşlev testleri** (`node tests/run-tests.js`) — uygulamanın GERÇEK
   `utils/db/logic/notify/backup` dosyaları Node içinde yüklenip veri
   katmanı senaryoları doğrulanır.
2. **DOM entegrasyon testleri** (`node tests/dom-test.js`) — `index.html`
   jsdom ile gerçek arayüz gibi yüklenir; sihirbaz, formlar, butonlar,
   modallar ve tüm sayfalar tıklayarak test edilir.

## A. Kullanıcı istek listesindeki 20 senaryo ve sonuçları

| # | Senaryo (talep maddesi 18) | Test | Sonuç |
|---|---|---|---|
| 1 | Yeni kredi kartı ekleme | İŞLEV 1 + DOM 8 | ✔ GEÇTİ |
| 2 | Kredi kartı ekstre tarihi belirleme | İŞLEV 2 (29-31 dahil) | ✔ GEÇTİ |
| 3 | Ekstre/son ödeme hatırlatması | İŞLEV 9 (8-12-14-15.12 + gecikme) | ✔ GEÇTİ |
| 4 | Kredi kartına kısmi ödeme | İŞLEV 3 + DOM 9 (10.000 → kalan 15.000) | ✔ GEÇTİ |
| 5 | Kart borcunun doğru hesaplanması | İŞLEV 3 (25.000 − 17.500,50 = 7.499,50; kapanış) + DOM 9 | ✔ GEÇTİ |
| 6 | Elektrik faturası ekleme | İŞLEV 5 (1.200 → 1.450 değişken tutar) + DOM 5-6 | ✔ GEÇTİ |
| 7 | Aylık tekrarlayan fatura oluşturma | İŞLEV 6 (üretim + çift kayıt koruması) | ✔ GEÇTİ |
| 8 | MTV taksitleri ekleme | İŞLEV 7 (eşit bölme, kuruş farkı son taksite, bağımsız takip) | ✔ GEÇTİ |
| 9 | Yıllık abonelik oluşturma | İŞLEV 8 + DOM 11 (Netflix aylık rutin) | ✔ GEÇTİ |
| 10 | Ödeme hatırlatması oluşturma | İŞLEV 9, DOM 14 (rozet + gecikme bildirimi) | ✔ GEÇTİ |
| 11 | Geciken ödemeyi tespit etme | İŞLEV 11 (durum + pano toplamları) | ✔ GEÇTİ |
| 12 | Ödeme yapılınca hatırlatmanın kapanması | İŞLEV 12 (ödeme günü ve gecikme bildirimi gelmez) | ✔ GEÇTİ |
| 13 | Ödeme geçmişine kayıt ekleme | İŞLEV 13 (+ silmede bakiye geri hesabı) | ✔ GEÇTİ |
| 14 | Aylık rapor oluşturma | İŞLEV 14 (aylık/yıllık toplamlar, kart borçları) | ✔ GEÇTİ |
| 15 | JSON yedekleme | İŞLEV 15 + DOM 13 (butonla indirme + tarih güncelleme) | ✔ GEÇTİ |
| 16 | JSON geri yükleme | İŞLEV 17 (+ İŞLEV 16 bozuk dosya reddi, id tekilleştirme) | ✔ GEÇTİ |
| 17 | Kapatıp açınca verilerin korunması | İŞLEV 18 (snapshot → sıfırla → geri yükle → açılış üretimi çoğaltma yapmaz) | ✔ GEÇTİ |
| 18 | Aynı bildirimin tekrar gönderilmemesi | İŞLEV 10 (3 ardışık kontrol → 0 yeni bildirim) | ✔ GEÇTİ |
| 19 | Ay sonu ve artık yıl tarih hesapları | İŞLEV 19 + İŞLEV 2 (31.01→28/29.02, 2100 kuralı, yıl sınırı) | ✔ GEÇTİ |
| 20 | Kısmi ödemelerde kalan borcun doğruluğu | İŞLEV 3-4 + DOM 7-9 + İŞLEV 21 | ✔ GEÇTİ |

**Ek işlev testleri:** İŞLEV 4 (kalanın üstünde ödeme → kalan kadar işlenir),
İŞLEV 21 (ödeme kaydı düzenleme: tarih/tutar değişimi + bakiye yeniden hesabı),
İŞLEV 19 (Türkçe sayı ayrıştırma: 1.250,50 / 10.000,00 / 1,250.50 TL / bozuk girdi).

## B. DOM entegrasyon testleri (gerçek arayüz akışları)

| Test | Sonuç |
|---|---|
| D1 Kurulum sihirbazı açılıyor | ✔ |
| D2 Sihirbaz 3 adımda tamamlanıyor, ayarlar kalıcı | ✔ |
| D3 Pano 7 özet kutusuyla render oluyor | ✔ |
| D4 ＋ Yeni Ödeme Ekle → tür seçimi → fatura formu | ✔ |
| D5 Zorunlu alan doğrulaması + hatalı kayıt engeli + kayıt | ✔ |
| D6 Kaydın panoda tutar ve durum etiketiyle listelenmesi | ✔ |
| D7 Detaydan kısmi (234,56) → tam ödeme → "Ödendi" | ✔ |
| D8 Kart formu; limit/ekstre/asgari; dönem + son ödeme kuralı | ✔ |
| D9 25.000 ekstre → 10.000 kısmi → kalan 15.000 → Tamamı → kapanış | ✔ |
| D10 Takvim: aylık/yıllık/günlük görünümler | ✔ |
| D11 Tüm menü görünümleri; rutin şablon + örnek üretimi | ✔ |
| D12 Bütçe kaydı | ✔ |
| D13 JSON yedek butonu + son yedek tarihi | ✔ |
| D14 Gecikmiş bildirim + rozet; ödenmiş kayda bildirim yok | ✔ |
| D15 Global arama → geçmiş sekmesine yönlendirme/filtre | ✔ |
| D16 Tema değişimi + kalıcılık | ✔ |
| D17 Tüm akış boyunca sıfır JS hatası | ✔ |

## C. Yardımcı bileşen testleri (elle doğrulandı)

| Bileşen | Kontrol | Sonuç |
|---|---|---|
| `helper/yerel-sunucu.py` | 20 statik dosyanın tümü HTTP 200; `api/ping` | ✔ |
| `api/autosave` | Geçerli JSON → `exports/otomatik-yedek.json` atomik yazım | ✔ |
| `api/autosave` | Bozuk/yabancı JSON → 400 RED, mevcut dosyaya dokunulmadı | ✔ |
| `helper/gunluk-hatirlatim.py` | Örnek yedekten "2 ödeme, gecikmiş Su + kart ekstresi, toplam 15.450,00 TL" hesabı ve bildirim/log çıktısı | ✔ |
| JS dosyaları | 15 dosyanın tamamı `node --check` sözdizimi temiz | ✔ |

## D. Testler sırasında bulunup DÜZELTİLEN hatalar

1. Dönem/örnek üretim döngülerinde tarih karşılaştırma yönü ters (dönem ve tekrar kayıtları hiç üretilmiyordu).
2. `computeDueDate`: ekstre ile aynı güne denk gelen/29-31 kırpma vakalarında son ödeme günü yanlış ayda kalıyordu.
3. "1.250" (Türkçe binlik) ayrıştırması 1,25 TL'ye çeviriyordu.
4. Tekrarlayan fatura ŞABLONLARI panoda örneklerle birlikte iki kez sayılıyordu.
5. Yeni kart dönemine "devir borcu" düz değer yazılıp eski dönem ödendikten sonra bayat kalıyordu → devir artık dinamik gösteriliyor, toplam borç her zaman doğru.
6. Filtre motorunda şablon paneli referansı eksikti (DOM testinde yakalandı).
7. Sunucu yokluğunda `fetch` koruması eksikti.
8. `file://` ve kısıtlı ortamlarda IndexedDB açılmazsa uygulama artık bellek moduna geçip **ekranda uyarıyor** (verinin uçucu olduğu açıkça belirtiliyor).
9. (28.11) Borcu henüz girilmemiş (0 TL) otomatik kart dönemleri "gecikmiş" görünüyordu ve pano toplamlarına karışıyordu → artık yükümlülük sayılmıyor; yerine ekstre zamanı gelince "tutarı gir" hatırlatması soruluyor.

## E. Bilinen dürüst sınırlar

- Tarayıcı kapalıyken bildirim: yalnızca Windows görev zamanlayıcı yardımcısı
  ile (README §4). Bu, web teknolojilerinin fiziksel sınırıdır; uygulama bunu
  gizlemez, çözümünü sunar.
- `file://` modunda IndexedDB tarayıcı politikalarına bağlıdır; Chrome/Edge
  izin verir, yine de önerilen mod yerel sunucudur (start.bat → 2).
- Resmi vergi takvimleri/tutarları internetten ÇEKİLMEZ; kullanıcı girdisi esastır (talep maddesi 6'ya uygun).

**SONUÇ: 23/23 işlev + 17/17 DOM testi GEÇTİ. Uygulama kullanıma hazırdır.**

## F. 28.11 güncellemesinin ek testleri (kullanıcı geri bildirimi)

| Test | Sonuç |
|---|---|
| İŞLEV 22 — 0 TL kart dönemi gecikmiş listesinde/tutarında YOK; borç girilince anında "gecikmiş yük" oluyor | ✔ GEÇTİ |
| İŞLEV 23 — ekstre kesilince "borcunu gir" sorusu (haftada 1, tekrar etmez); borç girilince soru biter, standart 1-gün-kala uyarısı devreye girer | ✔ GEÇTİ |
| Gerçek yedek simülasyonu — 28.11'de gecikmiş listesi 0 kayıt / 0,00 ₺; 8 Aralık'ta ekstre sorusu; tutar girilince 16.12'de uyarı; ödeme sonrası sessizlik | ✔ DOĞRULANDI |
