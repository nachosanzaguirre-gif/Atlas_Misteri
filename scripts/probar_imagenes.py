#!/usr/bin/env python3
"""Comprueba en Chromium que las 52 ilustraciones editoriales locales cargan correctamente."""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_function(
        """async () => {
          const m = await import('/js/store.js');
          return Boolean(m.estado.datos && m.estado.datos.elementos?.length);
        }""",
        timeout=60000,
    )
    resultado = page.evaluate(
        """async () => {
          const [{ estado }, { urlImagen }] = await Promise.all([
            import('/js/store.js'), import('/js/data.js')
          ]);
          const todos = estado.datos.elementos;
          const sinImagen = todos.filter(e => !e.f).map(e => e.i);
          const ilustraciones = todos.filter(e => e.il);
          const comprobar = e => new Promise(resolve => {
            const src = urlImagen(e, 960);
            const img = new Image();
            const fin = (ok, detalle = '') => resolve({
              id: e.i, src, ok, detalle,
              ancho: img.naturalWidth, alto: img.naturalHeight
            });
            const limite = setTimeout(() => fin(false, 'timeout'), 15000);
            img.onload = () => { clearTimeout(limite); fin(img.naturalWidth > 0); };
            img.onerror = () => { clearTimeout(limite); fin(false, 'error de carga'); };
            img.src = src;
          });
          const resultados = await Promise.all(ilustraciones.map(comprobar));
          return {
            total: todos.length,
            sinImagen,
            ilustraciones: ilustraciones.length,
            resultados,
            fallidas: resultados.filter(x => !x.ok || !x.src.endsWith('.svg'))
          };
        }"""
    )
    browser.close()

print(
    f"Fichas: {resultado['total']} · sin imagen: {len(resultado['sinImagen'])} · "
    f"ilustraciones SVG comprobadas: {resultado['ilustraciones']} · "
    f"fallidas: {len(resultado['fallidas'])}"
)
if resultado["sinImagen"]:
    print("Fichas sin imagen:", ", ".join(resultado["sinImagen"]))
if resultado["fallidas"]:
    for fallo in resultado["fallidas"]:
        print(f"ERROR {fallo['id']}: {fallo['src']} ({fallo['detalle']})")
    sys.exit(1)
