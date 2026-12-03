# 💰 ÖDEME MERKEZİ
### Kişisel Finans ve Hatırlatma Sistemi

Kendi bilgisayarınızda, **internet bağlantısı olmadan** çalışan; kredi kartları, faturalar, vergiler ve rutin ödemelerinizi tek merkezden takip eden, yaklaşan ödemeleri hatırlatan, verilerinizi yalnızca sizin bilgisayarınızda saklayan tamamen çevrimdışı bir uygulamadır.

- **Teknoloji:** HTML5 + CSS3 + Vanilla JavaScript (harici kütüphane YOKTUR, CDN kullanılmaz)
- **Veri:** Tarayıcının IndexedDB veritabanı (ayarlar LocalStorage'da)
- **Platform:** Windows 10/11, Chrome/Edge/Firefox (güncel sürüm)
- **Güvenlik:** Tek yönetici girişi (config.js ile şifre hash'i yerel kalır)

---

## 🔐 Giriş Sistemi

Uygulama **tek yönetici** için tasarlanmıştır. İlk açılışta giriş ekranı gelir:

| Bilgi | Değer |
|-------|-------|
| Kullanıcı adı | `admin` |
| Şifre | `config.js` içinde hash olarak saklanır |

**Şifre değiştirmek için:**
```bash
# Tarayıcı konsolunda (F12):
hashPassword('YeniGüçlüŞifre123!')
# Çıktıyı assets/js/config.js dosyasının adminPasswordHash alanına yazın
```

> `config.js` ve `Bilgi.txt` `.gitignore` ile gizlidir — **GitHub'a yüklenmez**.

---

## 1. Nasıl Açılır?

### Yerel Bilgisayarda (3 Yöntem)

| Yöntem | Komut | Avantaj |
|--------|-------|---------|
| **Çift tık** | `index.html` / `start.bat → [1]` | En basit, file:// modu |
| **Yerel Sunucu (Önerilen)** | `start.bat → [2]` | `http://localhost:8765`, otomatik yedek, tam bildirim |
| **Node.js sunucu** | `npx serve` / `python -m http.server 8765` | Hafif alternatif |

**Yerel sunucu modu önerilir:** Her değişiklikte `exports/otomatik-yedek.json` güncellenir, Windows bildirimleri tam çalışır.

---

## 2. Online Yayınlama (GitHub Pages / Vercel / Netlify)

Repo public olduğu için her yerden erişilebilir hale getirebilirsiniz:

### GitHub Pages (Ücretsiz, Kalıcı)
1. Settings → Pages → Source: **Deploy from branch** → **main** / **/(root)** → Save
2. 2-5 dk sonra: `https://kullanici.github.io/ode-merkezi/`
3. **Önemli:** `config.js` **yüklenmez** — yeni cihazda `config.example.js` → `config.js` kopyalayıp kendi hash'inizi yazın

### Vercel (30 saniye, Önerilen)
```bash
cd ode-merkezi
npx vercel
# 3x Enter → https://xxx.vercel.app (anında çalışır, .gitignore sayar)
```

### Netlify Drop (Kayıt yok, Sürükle-bırak)
1. https://app.netlify.com/drop
2. `ode-merkezi` klasörünü sürükle → anında URL
3. ⚠️ **Önce** `config.js` ve `Bilgi.txt`yi klasörden çıkarın, sonra sürükleyin

---

## 3. İlk Açılış — Kurulum Sihirbazı

Giriş yaptıktan sonra 3 adımlı sihirbaz: para birimi (₺), tarih biçimi, tema, hatırlatma tercihleri. Ayarlar **Bildirimler** ve **Yedekleme ve Ayarlar** sayfalarından değiştirilebilir.

---

## 4. Ödeme Modülleri

| Modül | Açıklama |
|-------|----------|
| 💳 **Kredi Kartlarım** | Kart, banka, limit, ekstre/son ödeme günü, dönem borcu, asgari ödeme. Dönem mantığı otomatik (ay kırpma dahil). Kısmi ödeme, dekont ekleme, geçmiş. |
| 🧾 **Faturalarım** | Elektrik, su, internet, kira, aidat... Hazır kategoriler. "Her ay tekrarlasın" → gelecek aylar otomatik üretilir. |
| 🏛️ **Vergi ve Resmi** | Gelir vergisi, KDV, MTV, emlak, cezalar. **Taksit Asistanı** ile taksitleri (Ocak/Temmuz) tek adımda böler. |
| 🔄 **Rutin Ödemeler** | Abonelikler, sigorta, aidat... Gün/hafta/ay/yıl/özel aralık. Başlangıç-bitiş tarihi, dilediğinizde kapatma. |

Her kayıtta: **Ödeme Yap / Kısmi Ödeme**, tarih + yöntem + açıklama, dekont ekleme, geçmiş, düzenleme/iptal (onay ister).

---

## 5. Hatırlatma Sistemi

Varsayılan: 7/3/1 gün önce + ödeme günü + gecikme (1/3 gün). Kayıt bazında veya global değiştirilebilir. Ödenen kayıtlar için hatırlatma üretilmez. Tüm bildirimler **Bildirimler** sayfasında arşivlenir.

**Tarayıcı kapalıyken bildirim:** Windows Görev Zamanlayıcı (`start.bat → [4]`) ile her oturum açılışında/sabah 09:00 `gunluk-hatirlatim.py` çalışır → Windows bildirim balonu.

---

## 6. Veri Saklama ve Yedek

| Konum | İçerik |
|-------|--------|
| **IndexedDB** (`odeme_merkezi_db`) | Asıl veriler (tarayıcıya özel, kalıcı) |
| **LocalStorage** | Ayarlar, oturum, şifre hash'i |
| **exports/backups/** | Manuel/otomatik JSON yedekler |
| **exports/otomatik-yedek.json** | Sunucu modunda anlık ayna yedek |

**Korunma:** Tarayıcı "site verisi temizle" IndexedDB siler — **düzenli JSON yedeği alın** (uygulama hatırlatır), `backups/` klasörünü USB'ye kopyalayın.

### Yedek Alma / Geri Yükleme
- **JSON:** Tüm veriler tek dosyada (`Yedekleme ve Ayarlar → ⬇ JSON`)
- **CSV:** Kayıtlar/ödeme geçmişi (Excel uyumlu)
- **Geri yükleme:** Dosya doğrulanır → onay → mevcut veri yedeklenip değiştirilir (ID bazlı birleştirme, çoğaltma yok)

---

## 7. Google Takvim Entegrasyonu

**Ödeme Takvimi → 📅 Google Takvim** butonu:
1. Aralık/tür seç (30/60/90 gün / 12 ay) → **⬇ .ics Oluştur**
2. `calendar.google.com → Diğer takvimler → İçe aktarma` → "Ödeme Merkezi" takvimi
3. Her etkinlikte: tür, kurum, kalan tutar, asgari ödeme, dönem. Hatırlatıcılar (7/3/1 gün + gün) gömülür.
4. Veri değişince .ics yeniden üretilip aynı takvime aktarılır → **UID sabit = güncelleme, yinelenme yok**.

---

## 8. Taşınabilirlik (Flash Bellek / Başka Bilgisayar)

**Kendi PC:** `start.bat → [2]` (sunucu modu) → `exports/otomatik-yedek.json` anlık + günde 1 `backups/` yedeği → Klasörü flash'a kopyala.

**Başka PC:** Flash'taki `start.bat → [2]` → Boş veritabanıysa "klasördeki yedek geri yüklensin mi?" sorar → Onay → Tüm kayıtlar gelir.

> **Online (GitHub Pages/Vercel):** Veriler **her cihazda ayrı** IndexedDB'de saklanır. Senkronizasyon yok — yedek alıp yeni cihazda yükleyin.

---

## 9. Diğer Özellikler

- **Ödeme Takvimi:** Günlük/Haftalık/Aylık/Yıllık, renkli türler, duruma göre işaretler
- **Bütçe:** Aylık + kategori limitleri, %80/%100 uyarı, 30/60/90 gün tahmini yük
- **Raporlar:** Aylık/yıllık, kategori halka grafiği, kart bazlı borçlar, 6 ay tahmin
- **Arama:** Global (Enter) + filtreler (ad, kurum, banka, kategori, tarih, durum)
- **Tema:** Koyu/Açık, mobil uyumlu, kuruş hassasiyetli (₺ biçimi: 1.250,50)

---

## 10. Testler

```bash
node tests/run-tests.js   # 24 işlev testi (tarih, kuruş, dönem, yedek, hatırlatma…)
node tests/dom-test.js    # 18 DOM entegrasyon testi
```
Sonuç: **24/24 + 18/18 GEÇTİ** (detay: `TEST_REPORT.md`)

---

## 11. Klasör Yapısı

```
ODEME_MERKEZI/
├─ index.html            Uygulama girişi
├─ start.bat             Başlatıcı menü
├─ README.md             Bu dosya
├─ TEST_REPORT.md        Test sonuç raporu
├─ .gitignore            config.js, Bilgi.txt gizli
├─ assets/
│  ├─ css/style.css      Tema ve tasarım
│  ├─ js/
│  │  ├─ config.js       🔒 GİZLİ - şifre hash'i (gitignore)
│  │  ├─ config.example.js  Şablon (public)
│  │  ├─ utils.js        Tarih, para, yardımcı fonksiyonlar
│  │  ├─ db.js           IndexedDB katmanı
│  │  ├─ ui.js           Navigasyon, modal, form, sihirbaz
│  │  ├─ logic.js        İş mantığı, dönemler, istatistikler
│  │  ├─ notify.js       Hatırlatma motoru
│  │  ├─ pay-dialog.js   Ödeme diyaloğu
│  │  ├─ backup.js       Yedek alma/yükleme
│  │  ├─ gcal.js         Google Takvim .ics üretimi
│  │  ├─ app.js          Başlatma, auth kontrolü
│  │  └─ views/          login, dashboard, cards, bills, taxes, routines, calendar, history, budget, notifications, settings
│  └─ icons/app.svg      Uygulama simgesi
├─ backups/              JSON yedekleriniz (yerel)
├─ exports/              Dışa aktarmalar + otomatik-yedek.json
├─ documents/            Belgeleriniz için önerilen klasör
├─ helper/               Yerel sunucu + Windows hatırlatma görevi
└─ tests/                Node testleri
```

---

## 12. Sık Sorulanlar

**Başka bilgisayara taşırsam veriler gelir mi?**  
Hayır — eski bilgisayardan JSON yedeği alıp yenisinde geri yükleyin.

**Tarayıcı geçmişi temizlenirse?**  
Site verisi temizlenirse IndexedDB silinebilir. Yedekten dakikalar içinde dönebilirsiniz.

**Online (GitHub Pages/Vercel) kullanırsam veriler senkronize olur mu?**  
Hayır — her cihazda **ayrı** IndexedDB. Yedek alıp yeni cihazda yükleyin.

**Neden yerel sunucu öneriliyor?**  
Otomatik ayna yedekleme + güvenilir bildirim izni + dosya davranışı tarayıcılar arasında birebir aynı.

**Şifremi unuttum / değiştirmek istiyorum:**  
Tarayıcı konsolunda `hashPassword('YeniŞifre')` → çıktıyı `assets/js/config.js` → `adminPasswordHash` yazın → sayfayı yenileyin.

---

## 13. Lisans ve Güvenlik

- **Kod:** MIT Lisansı — serbest kullanım/dağıtım
- **Veri:** Sizin bilgisayarınızda, sizin kontrolünüzde
- **Şifre:** Hash olarak `config.js` (yerel) — **asla repo/export/yedekte düz metin yok**
- **Harici bağlantı:** Yok (CDN, API, analytics, tracking yok)

---

İyi kullanmalar. 🎯