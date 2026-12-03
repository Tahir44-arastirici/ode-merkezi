exports/ — Dışa aktarma dosyaları
=================================

- otomatik-yedek.json : Yerel sunucu modunda (start.bat -> 2) uygulamanın
  her değişiklikten sonra yazdığı GÜNCEL ayna yedek. Günluk hatırlatma
  betiği (helper/gunluk-hatirlatim.py) bildirimleri bu dosyadan hesaplar.
- odeme-merkezi-yedek_*.json : Manuel JSON yedekleri (buraya iner,
  backups/ klasörüne taşıyın).
- tum-kayitlar_*.csv / odeme-gecmisi_*.csv : Excel'de açılabilir raporlar
  (noktalı virgül ayraçlı, Türkçe karakter uyumlu).
