# -*- coding: utf-8 -*-
"""Comprueba instalación del service worker y arranque del Atlas sin conexión."""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"
FOTO = sys.argv[2] if len(sys.argv) > 2 else ""


def comprobar(condicion, mensaje):
    print(("OK   " if condicion else "FALLO ") + mensaje, flush=True)
    if not condicion:
        raise AssertionError(mensaje)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(service_workers="allow", locale="es-ES")
    page = ctx.new_page()
    page.goto(URL, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_selector("#cargando", state="detached", timeout=60000)
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=60000)

    estado = page.evaluate("""async () => {
      const registro = await navigator.serviceWorker.ready;
      const nombres = await caches.keys();
      const shell = nombres.find(n => n.startsWith("atlas-shell-"));
      if (!shell || !registro.active) return {activo: !!registro.active, shell: !!shell};
      const cache = await caches.open(shell);
      const base = location.href;
      return {
        activo: !!registro.active,
        shell: true,
        inicio: !!(await cache.match(new URL("index.html", base).href)),
        modulo: !!(await cache.match(new URL("js/main.js", base).href)),
        datos: !!(await cache.match(new URL("data/elementos.json", base).href))
      };
    }""")
    comprobar(estado.get("activo") and estado.get("shell"), "service worker activo y caché de aplicación instalada")
    comprobar(estado.get("inicio"), "index.html precargado")
    comprobar(estado.get("modulo"), "módulo principal precargado")
    comprobar(estado.get("datos"), "datos principales precargados")

    # La caché de fotografías usa stale-while-revalidate. Comprobar que
    # la escritura termina antes de que el service worker cierre el evento.
    comprobar(bool(FOTO), "ruta de fotografía de prueba configurada")
    foto_url = URL.rstrip("/") + "/" + FOTO.lstrip("/")
    foto = page.evaluate("""async (u) => {
      const r = await fetch(u);
      return {ok: r.ok, bytes: (await r.arrayBuffer()).byteLength};
    }""", foto_url)
    comprobar(foto.get("ok") and foto.get("bytes", 0) > 0, "fotografía de prueba descargada")
    page.wait_for_function("""async (u) => {
      const c = await caches.open("atlas-fotos");
      return !!(await c.match(u));
    }""", arg=foto_url, timeout=10000)
    comprobar(True, "fotografía almacenada en la caché tras la respuesta de red")

    version = page.locator("#version-app").text_content()
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded", timeout=60000)
    page.wait_for_selector("#cargando", state="detached", timeout=60000)
    version_offline = page.locator("#version-app").text_content()
    comprobar(bool(version_offline) and version_offline == version,
              "recarga y arranque completo sin conexión con la misma versión")
    comprobar(page.evaluate("!!navigator.serviceWorker.controller"),
              "service worker sigue controlando la página sin conexión")

    ctx.close()
    browser.close()
