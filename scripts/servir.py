# -*- coding: utf-8 -*-
"""Servidor local con las mismas rutas que Vercel (vercel.json):
  /data/...  -> data/      (datos generados)
  /...       -> app/       (la aplicación)
Uso:  python scripts/servir.py [puerto]      (por defecto 8080, en todas las interfaces para probar en el móvil)"""
import functools, http.server, os, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Manejador(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        ruta = path.split("?", 1)[0].split("#", 1)[0]
        base = os.path.join(RAIZ, "data") if ruta.startswith("/data/") else os.path.join(RAIZ, "app")
        if ruta.startswith("/data/"):
            ruta = ruta[len("/data"):]
        self.directory = base
        return super().translate_path(ruta)

    def end_headers(self):
        # Como en Vercel: el navegador revalida siempre (el service worker decide el uso sin conexión)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    servidor = http.server.ThreadingHTTPServer(("0.0.0.0", puerto), functools.partial(Manejador, directory=os.path.join(RAIZ, "app")))
    print(f"Atlas en http://localhost:{puerto}/  (Ctrl+C para parar)")
    servidor.serve_forever()
