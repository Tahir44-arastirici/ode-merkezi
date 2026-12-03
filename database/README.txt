database/ klasörü AÇIKLAMASI
============================

Uygulamanın asıl verileri BU KLASÖRDE DEĞİL, tarayıcının kendi güvenli
depolama alanında (IndexedDB, "odeme_merkezi_db" veritabanı) saklanır.
Bu alan Windows'ta mevcut kullanıcı hesabınıza özeldir ve bilgisayardan
başka bir yere GİTMEZ (internet kullanılmaz).

Neden buraya yazmıyoruz?
- Bir HTML sayfasının keyfi dosya yazma hakkı tarayıcı güvenlik kuralları
  gereği yoktur. Kalıcı veri IndexedDB'de tutulur.

Verinizi yine de fiziksel dosya olarak istiyorsanız:
- "Yedekleme ve Ayarlar" sayfasından JSON yedeği alın (exports/ klasörüne
  iner), sonra bu klasöre veya backups/ klasörüne kopyalayın.
- Yerel sunucu modu (start.bat -> 2) her değişiklikten sonra
  exports/otomatik-yedek.json dosyasını güncel tutar.

Teknik özet (IndexedDB store'ları):
  cards         Kredi kartları
  card_periods  Ekstre dönemleri (borç, asgari, ödenen, kalan)
  records       Fatura / vergi / rutin ödemeler (şablon ve örnekler)
  payments      Ödeme işlemleri (tarih, tutar, yöntem, açıklama)
  notifyLog     Gönderilen hatırlatma geçmişi
  docs          İliştirilen dekontlar (base64, küçük boyut)
  meta          Bütçe ayarları ve uygulama meta verisi
