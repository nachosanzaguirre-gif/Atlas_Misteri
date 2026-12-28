# -*- coding: utf-8 -*-
"""Prueba común a todos los atlas de la plantilla, en móvil y en escritorio. Se adapta a lo que cada atlas tenga activado.

Uso: python3 scripts/probar_atlas.py [URL] [carpeta para capturas]      (necesita Playwright y el servidor en marcha)"""
import json, os, re, sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080/"
FOTOS = sys.argv[2] if len(sys.argv) > 2 else ""
fallos = n = 0


def ok(que, bien, nota=""):
    global fallos, n
    n += 1; fallos += not bien
    print("OK   " if bien else "FALLO", que, "" if bien else f"· {nota}", flush=True)


def probar(nav, movil):
    donde = "móvil" if movil else "PC"
    ctx = nav.new_context(viewport={"width": 390, "height": 844} if movil else {"width": 1366, "height": 820}, has_touch=movil, is_mobile=movil, service_workers="block", locale="es-ES")
    p = ctx.new_page(); errores = []
    p.on("pageerror", lambda e: errores.append(str(e)))
    p.on("console", lambda m: errores.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)

    def foto(nombre):
        if FOTOS:
            p.wait_for_timeout(500); p.screenshot(path=os.path.join(FOTOS, f"{'m' if movil else 'p'}-{nombre}.png"))

    def ir(hash_=""):
        p.goto("about:blank"); p.goto(URL + hash_); p.wait_for_selector("#cargando", state="detached", timeout=30000); p.wait_for_timeout(700)

    def accion(a):
        p.evaluate("a => import('/js/store.js').then(m => m.emit('accion', a))", a); p.wait_for_timeout(500)

    def capa(ident): return p.locator(f"#{ident}.capa")
    def cerrar():
        while p.locator(".capa [data-cerrar]").count(): p.locator(".capa [data-cerrar]").first.click(); p.wait_for_timeout(200)

    ir()
    A = p.evaluate("import('/atlas/atlas.js').then(m => JSON.parse(JSON.stringify(m.ATLAS)))")
    D = p.evaluate("import('/js/store.js').then(m => ({ n: m.estado.datos.elementos.length, r: m.estado.datos.rutas.length, foto: m.estado.datos.elementos.find((e) => e.f && !e.nj)?.i, sin: m.estado.datos.elementos.find((e) => !e.f)?.i }))")
    foto("portada")
    ok(f"{donde}: carga {D['n']} fichas", D["n"] > 0)
    ok(f"{donde}: elemento del día", p.locator("#v-inicio .dia").count() == 1)
    ok(f"{donde}: una entrada por categoría", p.locator("#v-inicio .cats button").count() >= 1)
    ok(f"{donde}: barra con {len(A['barra'])} secciones", p.locator("#barra button").count() == len(A["barra"]))
    if movil: ok(f"{donde}: sin desplazamiento lateral", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    F = A.get("facetas") or []
    for f in F:
        b = p.locator(f'#v-inicio [data-fx="{f["id"]}"]')
        ok(f"{donde}: faceta {f['titulo']} en la portada", b.count() == len(f["valores"]), b.count())
    if F:
        p.locator(f'#v-inicio [data-fx="{F[0]["id"]}"]').first.evaluate("b => b.click()"); p.wait_for_timeout(500)
        r = p.evaluate("import('/js/store.js').then(m => m.estado.filtrados.length)")
        ok(f"{donde}: tocar un valor filtra la lista", 0 < r < D["n"], r); foto("lista")
        ok(f"{donde}: el filtro va en la dirección", "fx" in p.url or F[0]["id"] in p.url, p.url)
    # ficha
    ir("#e=" + D["foto"]); p.wait_for_timeout(1200); foto("ficha")
    ok(f"{donde}: ficha con título", p.locator("#v-ficha h2").first.inner_text().strip() != "")
    if F: ok(f"{donde}: tablero de facetas", p.locator(".tablero button").count() == len(F))
    if A.get("detalle"):
        ok(f"{donde}: relato de la ficha", p.locator(".ficha-detalle section").count() >= 2, p.locator(".ficha-detalle").inner_text()[:80])
        ok(f"{donde}: fuentes", p.locator(".ficha-cola .fuentes a").count() >= 1)
        ok(f"{donde}: galería", p.locator(".galeria figure").count() >= 1)
        p.locator(".galeria button").first.click(); p.wait_for_timeout(400)
        ok(f"{donde}: visor", capa("visor").count() == 1); cerrar()
        if FOTOS: p.locator(".ficha-detalle").evaluate("e => e.scrollIntoView()"); foto("ficha2"); p.locator(".ficha-cola").evaluate("e => e.scrollIntoView()"); foto("ficha3")
    if A.get("voto"):
        b = p.locator("[data-voto]").first; b.evaluate("b => b.click()"); p.wait_for_timeout(400)
        ok(f"{donde}: el voto se guarda", p.locator('[data-voto][aria-pressed="true"]').count() == 1)
        b.evaluate("b => b.click()")
    if D["sin"]: ir("#e=" + D["sin"]); ok(f"{donde}: ficha sin foto", p.locator(".ficha .sinfoto").count() >= 1); foto("sinfoto")
    # secciones
    ir(); accion("rutas"); foto("rutas")
    ok(f"{donde}: rutas", capa("rutas").count() == 1 and (not D["r"] or p.locator("#rutas .tarjeta-ruta").count() > 0))
    if p.locator('#rutas [data-g="ciudad"]').count():
        p.locator('#rutas [data-g="ciudad"]').click(); p.wait_for_timeout(300)
        ok(f"{donde}: rutas por ciudades", p.locator("#rutas h3.ciudad").count() > 0); foto("ciudades")
        p.locator("#rutas .tarjeta-ruta summary").first.click(); p.wait_for_timeout(200)
        p.locator('#rutas .tarjeta-ruta[open] [data-a="ver"]').click(); p.wait_for_timeout(900); foto("ruta")
        ok(f"{donde}: la ruta se dibuja", p.locator("#tarjeta-ruta").is_visible())
    cerrar()
    if "tiempo" not in A["ocultar"]:
        ir(); accion("tiempo"); ok(f"{donde}: línea del tiempo", p.locator(".histo button").count() >= 2 and p.locator(".hito-t").count() > 0); foto("tiempo"); cerrar()
    accion("estadisticas"); ok(f"{donde}: estadísticas", p.locator("#estadisticas .barra").count() > 0); foto("datos"); cerrar()
    if A.get("relatos"):
        accion("cronicas"); p.wait_for_timeout(500)
        ok(f"{donde}: relatos en voz alta", p.locator(".n-txt h2").count() == 1); foto("relatos")
        t = p.locator(".n-txt h2").inner_text(); p.locator('[data-a="sig"]').click(); p.wait_for_timeout(300)
        ok(f"{donde}: siguiente relato", p.locator(".n-txt h2").inner_text() != t); cerrar()
    if A.get("juegos"):
        accion("quiz"); ok(f"{donde}: menú de juegos", p.locator(".juego").count() == len(A["juegos"])); foto("juegos")
        for j in A["juegos"]:
            if j == "donde": continue
            p.locator(f'[data-juego="{j}"]').click(); p.wait_for_selector(".opciones button", timeout=8000); foto("juego-" + j)
            k = 0
            while p.locator(".opciones").count() and k < 12:
                p.locator(".opciones button").first.click(); p.wait_for_timeout(60); p.locator(".solucion .ancho").click(); p.wait_for_timeout(80); k += 1
            ok(f"{donde}: juego «{j}» de principio a fin ({k} preguntas)", p.locator(".final").count() == 1 and k >= 5, k)
            p.locator("[data-menu]").first.click(); p.wait_for_timeout(200)
        if "donde" in A["juegos"]:
            p.locator('[data-juego="donde"]').click(); p.wait_for_selector("#juego-mapa"); p.wait_for_timeout(900); foto("juego-donde")
            for k in range(5):
                p.mouse.click(200 if movil else 900, 300); p.wait_for_timeout(300)
                if k == 0: foto("juego-donde2")
                if not p.locator("#juego-mapa [data-sig]").count(): break
                p.locator("#juego-mapa [data-sig]").click(); p.wait_for_timeout(700)
            ok(f"{donde}: juego del mapa", p.locator("#juego-mapa .final").count() == 1, k)
            p.locator("#juego-mapa [data-menu]").click(); p.wait_for_timeout(300); cerrar()
    # Diario: fallo forzado al guardar la entrada, reintento y fallo al borrar.
    accion("diario")
    p.locator('#diario [data-a="nueva"]').click()
    titulo_ci = "__CI_DIARIO_FALLO_Y_REINTENTO__"
    p.locator('#diario input[name="titulo"]').fill(titulo_ci)
    # Simula la decodificación y compresión de una imagen para que el test no dependa de un códec del runner.
    p.evaluate("""() => {
      window.createImageBitmap = async () => ({width:1, height:1, close(){}});
      HTMLCanvasElement.prototype.getContext = () => ({drawImage(){}});
      HTMLCanvasElement.prototype.toBlob = function(cb, tipo) {
        cb(new Blob([new Uint8Array([1,2,3])], {type: tipo || "image/jpeg"}));
      };
    }""")
    p.locator('#diario [data-fichero]').set_input_files({
        "name": "ci-mini.png", "mimeType": "image/png", "buffer": b"imagen-de-prueba"
    })
    p.wait_for_selector("#diario .form-diario .fotos-diario figure", state="attached", timeout=10000)
    p.evaluate("""() => {
      const original = IDBObjectStore.prototype.put;
      window.__ciFalloDiario = true;
      IDBObjectStore.prototype.put = function(...args) {
        if (this.name === "diario" && window.__ciFalloDiario) {
          window.__ciFalloDiario = false;
          throw new DOMException("Fallo de prueba al guardar diario", "QuotaExceededError");
        }
        return original.apply(this, args);
      };
    }""")
    p.locator('#diario .form-diario button[type="submit"]').click()
    p.wait_for_timeout(500)
    fallo_guardado_limpio = p.evaluate("""async titulo => {
      const db = await import('/js/db.js'), d = (await db.todos('diario')).find(x => x.titulo === titulo);
      return !d && (await db.todos('fotos')).length === 0;
    }""", titulo_ci)
    ok(f"{donde}: fallo al guardar no deja fotos huérfanas", fallo_guardado_limpio)
    p.locator('#diario .form-diario button[type="submit"]').click()
    p.wait_for_timeout(700)
    guardado_reintento = p.evaluate("""async titulo => {
      const db = await import('/js/db.js'), d = (await db.todos('diario')).find(x => x.titulo === titulo);
      const fotos = await db.todos('fotos');
      return !!d && d.fotos?.length === 1 && fotos.length === 1 && fotos.some(x => x.id === d.fotos[0] && x.blob instanceof Blob);
    }""", titulo_ci)
    ok(f"{donde}: reintento guarda una entrada y una foto coherentes", guardado_reintento)
    p.locator('#diario article button[data-a="editar"]').click()
    p.evaluate("""() => {
      const original = IDBObjectStore.prototype.delete;
      window.__ciFalloBorradoDiario = true;
      IDBObjectStore.prototype.delete = function(...args) {
        if (this.name === "diario" && window.__ciFalloBorradoDiario) {
          window.__ciFalloBorradoDiario = false;
          throw new DOMException("Fallo de prueba al borrar diario", "QuotaExceededError");
        }
        return original.apply(this, args);
      };
    }""")
    p.once("dialog", lambda dialog: dialog.accept())
    p.locator('#diario .form-diario [data-a="borrar"]').click()
    p.wait_for_timeout(400)
    borrado_fallido_conserva = p.evaluate("""async titulo => {
      const db = await import('/js/db.js'), d = (await db.todos('diario')).find(x => x.titulo === titulo);
      const fotos = await db.todos('fotos');
      return !!d && d.fotos?.length === 1 && fotos.some(x => x.id === d.fotos[0]);
    }""", titulo_ci)
    ok(f"{donde}: fallo al borrar entrada conserva sus fotos", borrado_fallido_conserva)
    p.once("dialog", lambda dialog: dialog.accept())
    p.locator('#diario .form-diario [data-a="borrar"]').click()
    p.wait_for_timeout(500)
    borrado_completo = p.evaluate("""async titulo => {
      const db = await import('/js/db.js');
      return !(await db.todos('diario')).some(x => x.titulo === titulo) && (await db.todos('fotos')).length === 0;
    }""", titulo_ci)
    ok(f"{donde}: borrado confirmado limpia entrada y foto", borrado_completo)
    cerrar()
    ir(); accion("mis"); foto("mis")
    ok(f"{donde}: Mi atlas", p.locator(".capa").count() == 1)
    if A.get("niveles"): ok(f"{donde}: rango y sellos por categoría", p.locator(".nivel").count() == 1 and p.locator(".sellos-cat div").count() > 0)
    cerrar(); accion("acerca"); foto("acerca"); ok(f"{donde}: Acerca de", p.locator(".autor").count() == 1); cerrar()
    accion("creditos"); ok(f"{donde}: créditos", capa("creditos").count() == 1); cerrar()
    accion("calor"); p.wait_for_timeout(500); foto("calor"); ok(f"{donde}: mapa de calor", p.locator("#calor-ctl").count() == 1)
    m = p.locator("#calor-ctl [data-modo]")
    for k in range(m.count()): m.nth(k).click(); p.wait_for_timeout(150)
    p.evaluate("document.documentElement.dataset.tema = 'oscuro'"); ir("#e=" + D["foto"])
    p.evaluate("document.documentElement.dataset.tema = 'oscuro'"); p.wait_for_timeout(600); foto("oscuro")
    # direcciones y cuaderno de antes de la plantilla
    if A.get("cuadernoAnterior"):
        ir(f"#/caso/{D['foto']}"); ok(f"{donde}: dirección antigua de un caso", p.locator("#v-ficha .ficha").is_visible() and D["foto"] in p.url, p.url)
        for h, sel in (("#/rutas", "#rutas"), ("#/tiempo", "#tiempo"), ("#/jugar", "#quiz"), ("#/datos", "#estadisticas"), ("#/acerca", "#acerca"), ("#/cuaderno", ".capa")):
            ir(h); ok(f"{donde}: dirección antigua {h}", p.locator(sel).count() >= 1)
        c2 = nav.new_context(service_workers="block"); q = c2.new_page(); q.goto(URL + "manifest.webmanifest")
        q.evaluate("([k, i]) => localStorage.setItem(k, JSON.stringify({ fav: { [i]: 1 }, leido: { [i]: 1735000000000 }, visto: {}, nota: { [i]: 'Una nota' }, voto: { [i]: 'dudo' }, puntos: { antes: 7 }, tema: 'claro' }))", [A["cuadernoAnterior"], D["foto"]])
        q.goto(URL); q.wait_for_selector("#cargando", state="detached"); q.wait_for_timeout(1500)
        m = q.evaluate("i => Promise.all([import('/js/store.js'), import('/js/usuario.js')]).then(([s, u]) => ({ ...s.estado.marcas.get(i), records: u.usuario.leer('records', {}) }))", D["foto"])
        ok(f"{donde}: hereda el cuaderno anterior", bool(m.get("fav") and m.get("leido") and m.get("nota") == "Una nota" and m.get("voto") == "dudo" and m["records"].get("antes") == 7), json.dumps(m)); c2.close()
    ok(f"{donde}: sin errores de JavaScript", not errores, errores[:4])
    ctx.close()


with sync_playwright() as pw:
    nav = pw.chromium.launch()
    for movil in (True, False):
        try: probar(nav, movil)
        except Exception as e: ok(f"{'móvil' if movil else 'PC'}: la prueba llega al final", False, str(e)[:600])
    nav.close()
print(f"{n - fallos} de {n} correctas"); sys.exit(bool(fallos))
