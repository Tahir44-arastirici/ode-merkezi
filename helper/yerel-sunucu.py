# -*- coding: utf-8 -*-
r"""
ODEME MERKEZI - yerel sunucu (istemeye bagli)
- Uygulamayi http://localhost:8765 adresinde servis eder.
- GET  api/ping      : canlilik kontrolu
- POST api/autosave  : gelen JSON yedegini exports/otomatik-yedek.json
                       dosyasina yazar (uygulama degisikliklerinde otomatik).
Tamamen cevrimdisi calisir; disariya hicbir istek atmaz.
Calistirma:  python helper\yerel-sunucu.py
"""
import json
import os
import re
import sys
import threading
import time
import webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPORTS = os.path.join(ROOT, "exports")
BACKUPS = os.path.join(ROOT, "backups")
PORT = 8765


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):
        pass  # gunluk kirliligi yok

    def _send_json(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.rstrip("/") == "/api/ping":
            self._send_json({"ok": True, "app": "ODEME_MERKEZI"})
            return
        if self.path.rstrip("/") == "/api/backups":
            # klasordeki JSON yedeklerini tarih sirali listeler
            import glob as _glob
            import re as _re
            files = []
            for klasor, onecik in (("backups", "backups/"), ("exports", "exports/")):
                for yol in _glob.glob(os.path.join(ROOT, klasor, "*.json")):
                    if yol.endswith(".tmp"):
                        continue
                    try:
                        with open(yol, "r", encoding="utf-8") as fh:
                            bas = fh.read(4096)
                        mt = _re.search(r'"__exportedAt"\s*:\s*"([^"]+)"', bas)
                        files.append({
                            "url": onecik + os.path.basename(yol),
                            "name": os.path.basename(yol),
                            "exportedAt": mt.group(1) if mt else "",
                            "mtime": os.path.getmtime(yol),
                        })
                    except OSError:
                        pass
            files.sort(key=lambda f: f["mtime"], reverse=True)
            self._send_json({"ok": True, "files": files[:12]})
            return
        super().do_GET()

    def do_POST(self):
        if self.path.rstrip("/") in ("/api/autosave", "/api/backup"):
            length = int(self.headers.get("Content-Length", 0))
            if length > 12 * 1024 * 1024:  # 12 MB ust sinir
                self._send_json({"ok": False, "error": "cok buyuk"}, 413)
                return
            data = self.rfile.read(length)
            try:
                parsed = json.loads(data.decode("utf-8"))
                if parsed.get("__app") != "ODEME_MERKEZI":
                    raise ValueError("baslik gecersiz")
            except Exception as exc:  # bozuk veri -> mevcut yedege dokunulmaz
                self._send_json({"ok": False, "error": str(exc)}, 400)
                return
            if self.path.rstrip("/") == "/api/autosave":
                os.makedirs(EXPORTS, exist_ok=True)
                tmp = os.path.join(EXPORTS, "otomatik-yedek.json.tmp")
                dst = os.path.join(EXPORTS, "otomatik-yedek.json")
                with open(tmp, "wb") as fh:
                    fh.write(data)
                os.replace(tmp, dst)  # atomik yazim
                self._send_json({"ok": True})
                return
            # /api/backup -> backups/ klasorune tarih damgali kalici yedek
            os.makedirs(BACKUPS, exist_ok=True)
            damga = re.sub(r"[^0-9]", "", str(parsed.get("__exportedAt", "")))
            if len(damga) < 12:
                damga = time.strftime("%Y%m%d%H%M") + "00"
            ad = "odeme-merkezi-yedek_" + damga[:8] + "_" + damga[8:12] + ".json"
            dst = os.path.join(BACKUPS, ad)
            n = 2
            while os.path.exists(dst):
                dst = os.path.join(BACKUPS, ad.replace(".json", "_" + str(n) + ".json"))
                n += 1
            tmp = dst + ".tmp"
            with open(tmp, "wb") as fh:
                fh.write(data)
            os.replace(tmp, dst)
            self._send_json({"ok": True, "file": os.path.basename(dst)})
            return
        self._send_json({"ok": False, "error": "bilinmeyen yol"}, 404)


def main():
    url = "http://localhost:%d" % PORT
    print("=" * 52)
    print(" Odeme Merkezi yerel sunucusu")
    print(" Adres : %s" % url)
    print(" Klasor: %s" % ROOT)
    print(" Kapatmak icin: Ctrl+C veya bu pencereyi kapatmak")
    print("=" * 52)
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatildi.")


if __name__ == "__main__":
    main()
