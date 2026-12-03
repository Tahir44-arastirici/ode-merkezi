# -*- coding: utf-8 -*-
r"""
ODEME MERKEZI - Gunluk Windows Hatirlatmasi
Tarayici KAPALIYKEN calisir. Windows Gorev Zamanlayici tarafindan
oturum acilisinda ve her sabah calistirilir ("Kayitli gorev kur" secenegi).

Veri kaynagi (oncelik sirasi):
  1) exports/otomatik-yedek.json      (sunucu modunda otomatik guncellenir)
  2) exports veya backups icindeki en son odeme-merkezi-yedek_*.json

YAPACAK: Gecikmis + bugun + 7 gun icindeki odemeleri hesaplar,
Windows bildirim balonu (toast) gosterir ve helper\hatirlatim-log.txt
dosyasina yazar. Bu betik yalniz OKUR; verileri degistirmez.
"""
import glob
import json
import os
import sys
from datetime import date, datetime, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG = os.path.join(ROOT, "helper", "hatirlatim-log.txt")


def bul_yedek():
    aday = os.path.join(ROOT, "exports", "otomatik-yedek.json")
    if os.path.isfile(aday):
        return aday
    dosyalar = []
    for klasor in ("exports", "backups"):
        dosyalar += glob.glob(os.path.join(ROOT, klasor, "odeme-merkezi-yedek_*.json"))
        dosyalar += glob.glob(os.path.join(ROOT, klasor, "geri-yukleme-oncesi_*.json"))
    if not dosyalar:
        return None
    return max(dosyalar, key=os.path.getmtime)


def tl(kurus):
    v = max(0, int(kurus)) / 100.0
    s = ("{:,.2f}".format(v)).replace(",", "X").replace(".", ",").replace("X", ".")
    return s + " TL"


def gun_farki(iso, bugun):
    try:
        d = datetime.strptime(iso, "%Y-%m-%d").date()
    except Exception:
        return None
    return (d - bugun).days


def hesapla(veri, bugun):
    kalemler = []
    icin7 = bugun + timedelta(days=7)
    for r in veri.get("records", []):
        if r.get("recurrence") and not r.get("parentId"):
            continue  # sablon
        if r.get("status") in ("paid", "cancelled"):
            continue
        kalan = max(0, int(r.get("amount") or 0) - int(r.get("paidAmount") or 0))
        if kalan <= 0:
            continue
        n = gun_farki(r.get("dueDate", ""), bugun)
        if n is None:
            continue
        if -90 <= n <= 7:
            kalemler.append((n, r.get("name", "?"), kalan))
    for p in veri.get("card_periods", []):
        if p.get("status") == "closed":
            continue
        kalan = max(0, int(p.get("statementAmount") or 0) - int(p.get("paidAmount") or 0))
        if kalan <= 0:
            continue
        n = gun_farki(p.get("dueDate", ""), bugun)
        if n is None:
            continue
        if -90 <= n <= 7:
            kart = "?"
            for c in veri.get("cards", []):
                if c.get("id") == p.get("cardId"):
                    kart = c.get("name", "?")
            kalemler.append((n, kart + " ekstresi", kalan))
    return kalemler


def bildirim_goster(baslik, metin):
    """Windows toast gosterir; basarisiz olursa konsola yazar."""
    if os.environ.get("OM_BAS"):  # bas-kipsel mod (test)
        print("[BILDIRIM] %s\n%s" % (baslik, metin))
        return True
    try:
        xml_ns = "http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        toast_xml = (
            '<toast><visual><binding template="ToastGeneric">'
            "<text>%s</text><text>%s</text></binding></visual></toast>"
            % (_x(baslik), _x(metin))
        )
        script = r'''
$ErrorActionPreference = "Stop"
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml($args[0])
$tn = New-Object Windows.UI.Notifications.ToastNotification $xml
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Odeme Merkezi").Show($tn)
'''
        import subprocess
        subprocess.run(
            ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", script, toast_xml],
            timeout=30, check=True)
        return True
    except Exception:
        print("[BIlDIRIM KANALI YOK] %s — %s" % (baslik, metin))
        return False


def _x(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def main():
    yol = bul_yedek()
    simdi = datetime.now()
    bugun = simdi.date()
    satirlar = []
    if not yol:
        mesaj = "Yedek dosyasi bulunamadi. Uygulamayi en az bir kez acip ayarlardan yedek alin."
        log_yaz("UYARI: " + mesaj)
        bildirim_goster("Odeme Merkezi", mesaj)
        return
    try:
        with open(yol, "r", encoding="utf-8") as fh:
            veri = json.load(fh)
        if veri.get("__app") != "ODEME_MERKEZI":
            raise ValueError("Gecersiz yedek dosyasi")
    except Exception as exc:
        log_yaz("HATA: %s (%s)" % (exc, yol))
        return

    kalemler = hesapla(veri, bugun)
    geciken = [k for k in kalemler if k[0] < 0]
    bugun_k = [k for k in kalemler if k[0] == 0]
    yakin = [k for k in kalemler if 0 < k[0] <= 7]
    toplam = sum(k[2] for k in kalemler)

    if not kalemler:
        ozet = "Gecikmis ya da 7 gun icinde odemeniz yok. Rahat olun."
        baslik = "Odeme Merkezi"
    else:
        baslik = "Odeme Merkezi: %d odeme gerekiyor" % len(kalemler)
        parcalar = []
        if geciken:
            parcalar.append("GECIKMIS (%d): %s" % (
                len(geciken), ", ".join("%s (%d gun)" % (k[1], k[0]) for k in geciken[:3])))
        if bugun_k:
            parcalar.append("BUGUN: " + ", ".join(k[1] for k in bugun_k[:3]))
        if yakin:
            parcalar.append("YAKINDA: " + ", ".join("%s (%d gun)" % (k[1], k[0]) for k in yakin[:3]))
        parcalar.append("Toplam kalan: " + tl(toplam))
        ozet = "\n".join(parcalar)
        satirlar = [("%2d gun fark | %-38s | %s" % (k[0], k[1], tl(k[2]))) for k in sorted(kalemler)]

    log_yaz("%s | kaynak: %s | %s" % (simdi.strftime("%d.%m.%Y %H:%M"), os.path.basename(yol),
                                      ozet.replace("\n", " · ")), satirlar)
    bildirim_goster(baslik, ozet)


def log_yaz(metin, detaylar=None):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as fh:
        fh.write(metin + "\n")
        for d in (detaylar or []):
            fh.write("    " + d + "\n")
    print(metin)
    for d in (detaylar or []):
        print("    " + d)


if __name__ == "__main__":
    main()
