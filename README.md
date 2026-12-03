# 💰 ÖDEME MERKEZİ
### Kişisel Finans ve Hatırlatma Sistemi

Kendi bilgisayarınızda, **internet bağlantısı olmadan** çalışan; kredi kartları,
faturalar, vergiler ve rutin ödemelerinizi tek merkezden takip eden, yaklaşan
ödemeleri hatırlatan, verilerinizi yalnızca sizin bilgisayarınızda saklayan
tamamen çevrimdışı bir uygulamadır.

- Teknoloji: HTML5 + CSS3 + Vanilla JavaScript (harici kütüphane YOKTUR, CDN kullanılmaz)
- Veri: tarayıcının IndexedDB veritabanı (ayarlar LocalStorage'da)
- Platform: Windows 10/11, Chrome veya Edge (güncel sürüm önerilir)

---

## 1. Nasıl Açılır?

**Yöntem A — Çift tıkla (en basit):**
`index.html` dosyasına çift tıklayın veya `start.bat` dosyasını çalıştırıp
`[1] Uygulamayı aç` seçin. Sayfa varsayılan tarayıcınızda açılır.

**Yöntem B — Yerel sunucu modu (önerilir):**
`start.bat` → `[2] Yerel sunucu modunda aç`.
`http://localhost:8765` adresinde açılır; ayrıca:
- Her değişiklikten sonra `exports/otomatik-yedek.json` dosyasına **otomatik ayna yedek** yazılır.
- Uygulamayı kapatırken tarayıcı sekmeyi kapatsanız bile son durum diske yazılır.

> Uygulama her iki yöntemde de tam işlevseldir. Yalnızca `file://` modunda
> tarayıcı bazı gelişmiş bildirim türlerini kısıtlayabilir; uygulama içi
> uyarılar her iki modda da çalışır.

## 2. İlk Açılış — Kurulum Sihirbazı

İlk açılışta 3 adımlı sihirbaz gelir: para birimi (₺), tarih biçimi, tema,
hatırlatma tercihleri ("kaç gün önce" gün sayıları) ve yedekleme bilgisi.
Bu ayarlar daha sonra **Bildirimler** ve **Yedekleme ve Ayarlar** sayfalarından
değiştirilebilir. Uygulama örnek veriyle dolu DEĞİLDİR; tüm kayıtları siz
oluşturursunuz.

## 3. Nasıl Ödeme Eklenir?

Üstteki büyük **＋ Yeni Ödeme Ekle** butonu veya sol menüden:

| Modül | İçerik |
|---|---|
| 💳 Kredi Kartlarım | Kart adı, banka, son 4 hane (isteğe bağlı), limit, ekstre kesim günü, son ödeme günü, dönem borcu, asgari ödeme. Kart detayında tüm ekstre dönemleri, ödenen/kalan, kısmi ödeme. |
| 🧾 Faturalarım | Elektrik, su, doğalgaz, internet, telefon, kira, aidat, dijital platform… Hazır kategoriler. Tutar sabit olmak zorunda değildir; her ay güncellenebilir. "Her ay tekrarlasın" işaretlenirse gelecek ayların örnekleri otomatik üretilir. |
| 🏛️ Vergi ve Resmi | Gelir vergisi, KDV, MTV, emlak, çevre temizlik, damga, trafik cezası. **Taksit Asistanı** ile MTV gibi taksitler (örn. Ocak/Temmuz) tek adımda, kuruş farkı son taksite eklenecek şekilde bağımsız kayıtlara bölünür. Tarih/tutarları resmi takvimden değil, SİZ girersiniz. |
| 🔄 Rutin Ödemeler | Netflix, Spotify, aidat, sigorta… Her gün / hafta / 15 gün / ay / 2-3-6 ay / yıl / özel n-günde-bir. Başlangıç ve bitiş tarihi; tekrar istediğiniz an kapatılabilir. |

Her kayıtta: **Ödeme Yap / Kısmi Ödeme**, ödeme tarihi + yöntemi (banka kartı,
kredi kartı, havale, nakit, otomatik) + açıklama, **dekont/belge iliştirme**,
ödeme geçmişi (tarih/tutar düzeltme dahil), kaydı düzenleme ve iptal.
Silme ve geri yükleme işlemleri **her zaman onay ister**.

### Kredi kartı dönem mantığı
- Ekstre kesim gününe göre dönemler otomatik oluşturulur (ayın 29-30-31'i ve
  Şubat kırpılması dahil doğru hesaplanır).
- Örneğin ekstre 25.000 ₺, asgari 5.000 ₺: 10.000 ₺ öderseniz kalan 15.000 ₺
  doğru hesaplanır; dönem "Kısmi Ödeme" görünür, tam kapanınca "Ödendi".
- Yeni dönem açılırken önceki dönemin borcu ve ödeme geçmişi **asla silinmez**;
  önceki dönem açık kaldıkça borcu "Toplam Borç" içinde görünmeye devam eder.
- Kalan borçtan büyük ödeme yaparsanız tutar kalan kadar işlenir (para batmaz).

## 4. Hatırlatmalar Nasıl Çalışır?

Son ödeme tarihi 15 Aralık olan bir ödeme için varsayılan ayarla:
**8 Aralık** "7 gün kaldı" · **12 Aralık** "3 gün kaldı" · **14 Aralık**
"yarın son gün" · **15 Aralık** "BUGÜN son ödeme günü" · ödenmezse
**16 ve 18 Aralık**'ta gecikme uyarısı. Gün sayıları kayıt bazında veya
global olarak değiştirilebilir. Ödenen kayıtlar için hatırlatma üretilmez;
aynı uyarı aynı gün iki kez gelmez; tüm bildirimler **Bildirimler**
sayfasında arşivlenir.

Uygulama açıkken her 60 saniyede bir otomatik kontrol yapılır; uyarılar köşede
belirir, isterseniz tarayıcı bildirimi izni verebilirsiniz.

**Önemli (dürüst sınırlama):** Sıradan bir HTML/JS sayfası, tarayıcı KAPALIYKEN
bildirim gönderemez. Bu proje bu sorunu Windows tarafında çözer:
1. `exports/otomatik-yedek.json` (sunucu modu) veya aldığınız JSON yedekleri
   veri kaynağıdır.
2. `start.bat → [4]` (veya `helper\kayitli-gorev-kur.ps1`) ile Windows'a
   **"OdemeMerkezi-Hatirlatma"** görevini kurun: her oturum açılışında ve her
   sabah 09:00'da `helper\gunluk-hatirlatim.py` çalışır; gecikmiş + bugünkü +
   7 gün içindeki ödemelerinizi **Windows bildirim balonu** olarak gösterir ve
   `helper\hatirlatim-log.txt` dosyasına yazar. Kaldırmak için
   `helper\kayitli-gorev-kaldir.ps1`.

## 5. Veriler Nerede Saklanır?

- Asıl veriler: tarayıcınızın **IndexedDB** veritabanında
  (`odeme_merkezi_db`), yani bu bilgisayarda, Windows kullanıcınıza özel.
  İnternet gerektirmez, uygulama kapanıp açılınca kaybolmaz.
- Ayarlar: LocalStorage.
- **Verilerinizi korumak için:** tarayıcı "geçmiş/site verisi temizleme"
  işlemleri IndexedDB'yi silebilir — bu yüzden düzenli JSON yedeği alın
  (uygulama hatırlatır) ve `exports/backups` klasörünü USB'ye kopyalayın.
- Uygulama dosyaları güncellense bile veriler silinmez (şema sürümü korunur).
- Kart numarası, CVV, internet bankacılığı şifresi **asla istenmez ve
  saklanmaz**; formda tam kart numarası benzeri girişler uyarılır.

## 6. Yedek Alma / Geri Yükleme

**Yedekleme** (Yedekleme ve Ayarlar sayfası):
- ⬇ **JSON**: tüm veriler tek dosyada → `odeme-merkezi-yedek_TARİH.json`
  (bunu `backups\` klasörüne saklayın; 7 günde bir hatırlatma gelir).
- ⬇ **CSV**: kayıtlar veya ödeme geçmişi (Excel'de açılır, Türkçe uyumlu).
- Sunucu modunda `exports\otomatik-yedek.json` arka planda hep güncel tutulur.

**Geri yükleme:** dosyayı seçin → uygulama dosyayı doğrular (başlık, yapı, id
tutarlılığı; bozuk dosya **reddedilir ve mevcut verinize dokunulmaz**) → onay
sorar → mevcut verilerinizin yedeği `geri-yukleme-oncesi_*.json` olarak
otomatik indirilir → veri değiştirilir. Aynı id'li kayıtlar birleştirilir;
içe aktarma kayıtları **çoğaltmaz**.

## 7. Takvimi Google Takvim'e Aktarma (yeni)

**Ödeme Takvimi** sayfasındaki **📅 Google Takvim** butonu (veya **Ayarlar →
Google Takvim**) ile:

1. Açılan pencerede aralığı (30/60/90 gün / 12 ay) ve türleri seçin
   (💳 kart ekstreleri, 🧾 fatura, 🏛️ vergi, 🔄 rutin). Sadece **borçlu**
   kayıtlar eklenir; 0 TL ve ödenmiş kayıtlar girmez.
2. **⬇ .ics Dosyasını Oluştur** → dosya bu bilgisayarda üretilir (internet
   sadece Google'a yüklerken gerekir).
3. **calendar.google.com → Diğer takvimler → ＋ → İçe aktarma** ile dosyayı
   seçin, hedef takvim olarak "Ödeme Merkezi" adlı yeni bir takvim seçin
   (renk verince takviminiz renkli görünür).
4. Her etkinlikte ödeme türü, kurum/banka, kalan tutar, (kart ise) asgari
   ödeme ve dönem bilgisi yazar. İsterseniz **7/3/1 gün önce + ödeme günü**
   hatırlatıcıları etkinliğe gömülür; Android'de bildirim olarak gelir.

> Verileriniz değiştiğinde (yeni kayıt/ödeme) dosyayı yeniden üretip aynı
> takvime tekrar içe aktarın: etkinlik kimlikleri (UID) sabit olduğu için
> Google Takvim **yinelenen oluşturmaz, mevcutları günceller.**

## 8. Flash Bellek / Başka Bilgisayar (taşınabilirlik)

Uygulama zaten tek klasörde yaşar; veriler ise **tarayıcının IndexedDB
alanında**, yani bilgisayara bağlıdır. Flash bellekle güvenli taşıma şöyle:

**Yanınıza alırken (kendi PC):**
1. `start.bat → [2]` (sunucu modu) ile açın — bu modda:
   - Her değişiklik `exports\otomatik-yedek.json` dosyasına anlık yazılır.
   - **Günde bir kez** `backups\odeme-merkezi-yedek_TARİH.json` otomatik
     oluşur (boş veri asla yedeklenmez — eski iyi yedekler korunur).
2. **Ayarlar → 💾 Yedeği proje backups klasörüne yaz** ile son hâli elle de
   yazdırabilirsiniz.
3. Proje klasörünün tamamını (`ODEME_MERKEZI`) flash belleğe kopyalayın.

**Başka PC'de:** flash'taki `ODEME_MERKEZI\start.bat → [2]` çalıştırın.
O bilgisayarın veritabanı boşsa uygulama açılışta
**"klasördeki en son geçerli yedek geri yüklensin mi?"** diye sorar; Onay
deyin — tüm kayıtlar gelir (boş/bozuk dosyalar otomatik atlanır, en yeni
*geçerli* yedek seçilir). `file://` modunda açarsanız, Ayarlar'daki geri
yükleme ekranından yedek dosyasını kendiniz seçebilirsiniz.

## 9. Diğer Özellikler

- **Ödeme Takvimi**: Günlük / Haftalık / Aylık / Yıllık. Türlere göre renkler,
  duruma göre işaretler; güne tıkla → o günün listesi; ödemeye tıkla → detay.
- **Bütçe**: aylık bütçe + kategori limitleri; %80'de "aşılıyor", %100'de
  "aşıldı" uyarısı. İlk 30/60/90 günün beklenen yükü **tahmini** olarak açıkça
  etiketlenir.
- **Raporlar**: aylık/yıllık geçişli; kategori halka grafiği, kart bazında
  borçlar, ödenen/ödenmeyen/gecikmiş toplamları, gelecek 6 ay tahmini.
- **Arama ve filtreler**: ad, kurum, banka, kategori, tarih aralığı, durum
  (üstteki global arama Enter ile çalışır).
- Koyu/açık tema, Türkçe arayüz, mobil uyumlu düzen, kuruş hassasiyetli
  hesaplar (₺ biçimi: 1.250,50).

## 10. Testler

`start.bat → [3]` ya da proje klasöründe:
```
node tests/run-tests.js   # 24 işlev testi (tarih, kuruş, dönem, yedek, hatırlatma…)
node tests/dom-test.js    # 18 DOM entegrasyon testi (gerçek arayüz akışları)
```
Güncel sonuç: **24/24 + 18/18 GEÇTİ** (ayrıntı: `TEST_REPORT.md`).

## 11. Klasör Yapısı

```
ODEME_MERKEZI/
├─ index.html            Uygulama girişi
├─ start.bat             Başlatıcı menü
├─ README.md             Bu dosya
├─ TEST_REPORT.md        Test sonuç raporu
├─ assets/
│  ├─ css/style.css      Tema ve tasarım
│  ├─ js/                Çekirdek modüller + views/ alt görünümleri
│  └─ icons/app.svg      Uygulama simgesi
├─ libraries/            (Harici kütüphane yok — grafik motoru yerleşiktir)
├─ database/             Açıklama (veriler tarayıcının IndexedDB alanında)
├─ backups/              JSON yedeklerinizin duracağı klasör
├─ exports/              Dışa aktarmalar + otomatik-yedek.json
├─ documents/            Büyük belgeleriniz için önerilen klasör
├─ helper/               Yerel sunucu + Windows hatırlatma görevi
└─ tests/                Node testleri (jsdom bağımlılığı tests/ içindedir)
```

## 12. Sık Sorulanlar

**Uygulamayı başka bilgisayara taşırsam verilerim gelir mi?** Program evet,
veri hayır: eski bilgisayardan JSON yedeği alıp yeni bilgisayarda geri yükleyin.

**Tarayıcı geçmişi temizlenirse ne olur?** Site verisi temizlenirse IndexedDB
silinebilir. Yedekten dakikalar içinde dönebilirsiniz — yedek alışkanlığı şarttır.

**Neden sunucu modu öneriliyor?** Otomatik ayna yedekleme + daha güvenilir
bildirim izni + dosya indirme/okuma davranışının tarayıcılar arasında
birebir aynı olması için.

İyi kullanmalar. 🎯
