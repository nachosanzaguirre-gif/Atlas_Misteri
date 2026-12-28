# -*- coding: utf-8 -*-
"""Prueba la navegación del móvil (ATLAS.barraMovil): barra, menú «Más», aviso de filtros y botón atrás del teléfono.
Uso, con el servidor en marcha: python scripts/probar_navegacion.py http://localhost:8080/ [carpeta de capturas]"""
import os, sys
from playwright.sync_api import sync_playwright
URL, FOTOS = (sys.argv + ["http://localhost:8080/"])[1], sys.argv[2] if len(sys.argv) > 2 else ""
bien = mal = 0


def ok(que, si, nota=""):
    global bien, mal
    bien, mal = bien + bool(si), mal + (not si)
    print("OK   " if si else "FALLO", que, "" if si else nota)


with sync_playwright() as pw:
    nav = pw.chromium.launch()
    contexto = nav.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, reduced_motion="reduce",
                               geolocation={"latitude": 40.4168, "longitude": -3.7038}, permissions=["geolocation"])
    p = contexto.new_page()
    errores = []
    p.on("pageerror", lambda e: errores.append(str(e)))

    def ir(h=""):
        p.goto("about:blank"); p.goto(URL + h); p.wait_for_selector("#cargando", state="detached", timeout=30000); p.wait_for_timeout(700)

    def ver():
        """Dónde se está: vista, posición de la persiana, capa abierta, menú y botón marcado."""
        return p.evaluate("""() => [document.querySelector('.vista.activa').id.slice(2), document.getElementById('panel').dataset.estado, [...document.querySelectorAll('.capa')].map((c) => c.id).join(),
            !document.getElementById('menu').classList.contains('oculto'), document.querySelector('#barra [aria-current]')?.dataset.seccion].join(' ')""")

    def barra(s): p.locator(f'#barra [data-seccion="{s}"]').tap(); p.wait_for_timeout(450)
    def atras(): p.evaluate("setTimeout(() => history.back(), 0)"); p.wait_for_timeout(500)
    def foto(n):
        if FOTOS: os.makedirs(FOTOS, exist_ok=True); p.wait_for_timeout(1200); p.screenshot(path=os.path.join(FOTOS, n + ".png"))
    def comprobar(que, esperado): v = ver(); ok(que, v == esperado, f"{v} en vez de {esperado}")

    ir()
    FICHA = p.evaluate("import('/js/store.js').then((m) => m.estado.datos.elementos.find((e) => e.f && !e.nj).i)")
    comprobar("se abre con la portada a medias", "inicio medio  false inicio"); foto("n-abrir")
    barra("mapa"); comprobar("Mapa", "inicio minimo  false mapa"); foto("n-mapa")
    barra("inicio"); comprobar("Inicio enseña la portada entera", "inicio lleno  false inicio"); foto("n-inicio")
    p.locator("#v-inicio [data-cat]").first.tap(); p.wait_for_timeout(600)
    ok("una categoría abre la lista", ver().startswith("lista")); barra("mapa")
    ok("aviso de filtros en el mapa", p.locator("#aviso-filtros").is_visible()); foto("n-filtro")
    p.locator("#aviso-filtros").tap(); p.wait_for_timeout(400); ok("el aviso quita los filtros", not p.locator("#aviso-filtros").is_visible())
    barra("lista"); p.locator(".fila").first.tap(); p.wait_for_timeout(600); ok("ficha desde la lista", ver().startswith("ficha")); foto("n-ficha")
    atras(); comprobar("atrás: de la ficha a la lista", "lista lleno  false lista")
    atras(); comprobar("atrás: de la lista al inicio", "inicio lleno  false inicio")
    barra("menu"); comprobar("Más abre el menú", "inicio lleno  true menu"); foto("n-mas")
    atras(); comprobar("atrás: cierra el menú", "inicio lleno  false inicio")
    barra("menu"); p.locator("#menu .menu-secciones button").first.tap(); p.wait_for_timeout(1200)
    ok("Más abre una sección", len(ver().split()) == 5 and ver().endswith("false menu"), ver()); foto("n-seccion")
    ok("el menú comunica que está cerrado", p.locator("#b-menu").get_attribute("aria-expanded") == "false")
    atras(); comprobar("atrás: cierra la sección", "inicio lleno  false inicio")
    p.evaluate("import('/js/store.js').then((m) => m.emit('accion', 'calor'))"); p.wait_for_timeout(700)
    ok("el mapa de calor se abre con el mapa a la vista", " minimo " in ver() and p.locator("#calor-ctl").is_visible(), ver()); foto("n-calor")
    atras(); ok("atrás: cierra el mapa de calor", p.locator("#calor-ctl").count() == 0)
    atras(); comprobar("atrás: y vuelve al inicio", "inicio lleno  false inicio")
    p.evaluate("import('/js/store.js').then((m) => m.emit('accion', 'viaje'))"); p.wait_for_selector("#viaje", timeout=5000); p.wait_for_timeout(150)
    ok("el modo viaje inicia el seguimiento", p.locator("#viaje").is_visible() and "en-viaje" in p.locator("body").get_attribute("class"))
    atras(); p.wait_for_timeout(300)
    ok("atrás cierra el modo viaje y detiene su estado visual", p.locator("#viaje").count() == 0 and "en-viaje" not in (p.locator("body").get_attribute("class") or "") and p.url.startswith(URL))
    p.evaluate("import('/js/store.js').then((m) => m.emit('accion', 'viaje'))"); p.wait_for_selector("#viaje", timeout=5000)
    barra("lista")
    ok("cambiar de sección cierra el modo viaje", p.locator("#viaje").count() == 0 and "en-viaje" not in (p.locator("body").get_attribute("class") or ""))
    p.evaluate("import('/js/store.js').then((m) => m.emit('accion', 'calor'))"); p.wait_for_selector("#calor-ctl", timeout=5000)
    barra("lista")
    ok("cambiar de sección cierra las herramientas independientes del mapa", p.locator("#calor-ctl").count() == 0)
    barra("rutas"); ok("Paseos", " rutas " in ver() and ver().endswith("rutas"), ver()); foto("n-paseos")
    barra("inicio"); comprobar("Inicio cierra lo que haya abierto", "inicio lleno  false inicio")
    barra("mapa"); p.evaluate("import('/js/store.js').then((m) => m.emit('seleccion', { i: 0, origen: 'mapa' }))"); p.wait_for_timeout(500)
    atras(); comprobar("atrás: de una ficha abierta en el mapa, al mapa", "inicio minimo  false mapa")
    atras(); comprobar("atrás: del mapa al inicio", "inicio lleno  false inicio")
    # Modo de lectura
    if p.locator("#p-leer").count():
        num = lambda: p.inner_text("#lector [data-n]")
        p.locator("#p-leer .seguir").tap(); p.wait_for_timeout(700); ok("Leer abre el índice de capítulos", " lectura " in ver() and p.locator(".caps [data-k]").count() > 5, ver()); foto("n-leer-indice")
        ok("ningún capítulo pasa del tamaño máximo", p.evaluate("Math.max(...[...document.querySelectorAll('.caps [data-k] small .num:first-child')].map((x) => +x.textContent.replace(/\\D/g, '')))") <= 120)
        if p.locator(".caps details").count(): p.locator(".caps summary").first.tap(); p.wait_for_timeout(200); p.locator(".caps details button").first.tap()
        else: p.locator(".caps [data-k]").first.tap()
        p.wait_for_selector("#lector article"); p.wait_for_timeout(500); ok("un capítulo abre el lector encima", " lectura,lector " in ver() and p.locator("#lector article").count() > 3, ver())
        ok("Volver, arriba a la izquierda", p.evaluate("document.querySelector('#lector [data-cerrar]').getBoundingClientRect().left") < 30)
        p.locator("#lector [data-indice]").tap(); p.locator('#lector [data-ir="2"]').tap(); p.wait_for_timeout(1500); ok("saltar a la tercera", num().startswith("3/"), num())
        leidas = lambda: p.evaluate("import('/js/store.js').then((m) => [...m.estado.marcas.values()].filter((x) => x.leido).length)")
        antes = leidas(); p.evaluate("document.querySelector('#lee-2 .l-fuentes').scrollIntoView({ block: 'center' })"); p.wait_for_timeout(3200)
        ok("al acabarla queda leída", antes < leidas() <= antes + 2, f"{antes} -> {leidas()}")
        donde = p.evaluate("document.querySelector('#lee-2').getBoundingClientRect().top")
        p.locator("#lector [data-letra]").tap(); p.locator('#lector [data-tam="1"]').tap(); p.locator('#lector [data-papel="sepia"]').tap(); p.wait_for_timeout(300)
        ok("letra más grande sin perder el sitio", abs(p.evaluate("document.querySelector('#lee-2').getBoundingClientRect().top") - donde) < 4 and p.get_attribute("#lector", "data-papel") == "sepia"); foto("n-leer")
        ok("el lector no se sale por los lados", p.evaluate("(() => { const c = document.querySelector('#lector .capa-cuerpo'); return c.scrollWidth <= c.clientWidth; })()"))
        va = num(); atras(); ok("atrás: del lector al índice", " lectura " in ver(), ver())
        atras(); comprobar("atrás: del índice al inicio", "inicio lleno  false inicio")
        ir(); barra("inicio"); ok("la portada ofrece seguir leyendo", "Seguir leyendo" in p.inner_text("#p-leer")); p.locator("#p-leer .seguir").tap(); p.wait_for_selector("#lector article"); p.wait_for_timeout(500)
        ok("al volver otro día, sigue por la misma", num() == va, f"{va} -> {num()}")
        p.evaluate("(() => { const c = document.querySelector('#lector .capa-cuerpo'); c.scrollTop = c.scrollHeight; })()"); p.wait_for_timeout(1200); t = p.inner_text("#lector .capa-top h2"); p.locator("#lector [data-sig]").tap(); p.wait_for_timeout(700)
        ok("el final lleva al capítulo siguiente", p.locator("#lector").count() == 1 and p.inner_text("#lector .capa-top h2") != t and num().startswith("1/"), num())
        p.locator('#lector [data-ficha="0"]').tap(); p.wait_for_timeout(600); ok("Ficha y mapa abre la ficha", ver().startswith("ficha") and not p.locator(".capa").count(), ver())
        barra("inicio"); barra("lista"); p.locator("#b-leer").tap(); p.wait_for_selector("#lector article"); ok("la lista se lee entera, con un límite", 3 < p.locator("#lector article").count() <= 600)
        atras(); ok("atrás: del lector a la lista", ver().startswith("lista"), ver()); atras(); comprobar("y al inicio", "inicio lleno  false inicio")
    p.evaluate("setTimeout(() => history.back(), 0)"); p.wait_for_timeout(700); ok("atrás desde el inicio sale de la aplicación", p.url == "about:blank", p.url)
    ir("#e=" + FICHA); ok("enlace directo a una ficha", ver().startswith("ficha"), ver())
    atras(); ok("atrás desde un enlace directo sigue en el atlas", p.url.startswith(URL), p.url)
    ok("sin errores de JavaScript", not errores, errores)
    nav.close()
print(f"{bien} de {bien + mal} correctas"); sys.exit(1 if mal else 0)
