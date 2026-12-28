# -*- coding: utf-8 -*-
"""Crea un atlas nuevo con la misma aplicación y otro tema. Guía: docs/PLANTILLA.md.

  python3 scripts/nuevo_atlas.py DESTINO ficha.json fichas.csv    crea el atlas (DESTINO no debe existir)
  python3 scripts/nuevo_atlas.py --datos DESTINO fichas.csv       rehace solo los datos de uno ya creado
  python3 scripts/nuevo_atlas.py --plantilla DESTINO              le lleva la última versión de la parte común

ficha.json: nombre, nombreLargo, corto, id, tema, uno, varios, descripcion, categorias {nombre: color} y, si se quiere,
cualquier otra clave de app/atlas/atlas.js (barra, ocultar, epoca, acento…).
fichas.csv (separador «;»): Nombre;Municipio;Provincia;Comunidad;Latitud;Longitud;Categoría;Subcategoría;Época;Año;Descripción;Fuente;Aviso
Con foto de Wikimedia Commons, además: Foto;Ancho;Autor;Licencia;URL licencia   (Foto es el nombre del fichero, sin «File:»)
"""
import csv, datetime, hashlib, json, os, re, shutil, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMUN = ["app/js", "app/css", "app/lib", "app/fonts", "app/icons/LICENSE-lucide.txt", "data/provincias.json", "app/index.html", "app/sw.js", "vercel.json", "scripts/servir.py", "scripts/validar_atlas.py", "scripts/nuevo_atlas.py", "scripts/probar_atlas.py", "docs/PLANTILLA.md"]
PROPIO_JS = "config.js"          # versión, autor y repositorio: de cada atlas
COLUMNAS = ["Nombre", "Municipio", "Provincia", "Comunidad", "Latitud", "Longitud", "Categoría", "Subcategoría", "Época"]


def leer(f):
    with open(f, encoding="utf-8") as h:
        return h.read()


def escribir(f, texto):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f, "w", encoding="utf-8") as h:
        h.write(texto)


def cabecera(html, c):
    """Título y descripción de index.html: van en el propio fichero porque los leen los buscadores."""
    html = re.sub(r"<title>.*?</title>", lambda _: f"<title>{c['nombreLargo']}</title>", html)
    return re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + c["descripcion"].replace('"', "&quot;"), html)


def copiar_comun(destino, c):
    for r in COMUN:
        a, b = os.path.join(RAIZ, r), os.path.join(destino, r)
        os.makedirs(os.path.dirname(b), exist_ok=True)
        if os.path.isdir(a):
            guardado = leer(os.path.join(b, PROPIO_JS)) if os.path.exists(os.path.join(b, PROPIO_JS)) else None
            shutil.rmtree(b, ignore_errors=True)
            shutil.copytree(a, b)
            if guardado is not None:
                escribir(os.path.join(b, PROPIO_JS), guardado)
        else:
            shutil.copy(a, b)
    f = os.path.join(destino, "app/index.html")
    escribir(f, cabecera(leer(f), c))
    # El service worker no debe pedir el dibujo del autor del románico
    f = os.path.join(destino, "app/sw.js")
    s = leer(f).replace(' "icons/caballero.svg",', "")
    # Ficheros propios de más («archivos» en ficha.json), para que también estén sin conexión
    if c.get("archivos"):
        s = s.replace('"atlas/propio.js",', '"atlas/propio.js", ' + "".join(f'"{x}", ' for x in c["archivos"]).strip(), 1)
    escribir(f, s)


def datos(destino, fichero):
    with open(fichero, encoding="utf-8-sig", newline="") as h:
        filas = list(csv.DictReader(h, delimiter=";"))
    faltan = [k for k in COLUMNAS if not filas or k not in filas[0]]
    if faltan:
        sys.exit(f"Faltan columnas en {fichero}: {', '.join(faltan)}")
    T = {k: [] for k in ("cat", "sub", "ccaa", "prov", "zona", "siglo", "lic", "licurl", "fuente", "licf")}

    def ref(tabla, v):
        if v not in T[tabla]:
            T[tabla].append(v)
        return T[tabla].index(v)

    E = []
    ref("siglo", "Sin fecha")
    for n, r in enumerate(filas, 2):
        r = {k: (v or "").strip() for k, v in r.items() if k}
        try:
            la, lo = float(r["Latitud"].replace(",", ".")), float(r["Longitud"].replace(",", "."))
            assert 27 < la < 44.5 and -19 < lo < 5
        except (ValueError, AssertionError):
            sys.exit(f"Línea {n}: coordenadas no válidas o fuera de España ({r['Nombre']})")
        e = {"i": r.get("Id") or f"F{n - 1:04d}", "n": r["Nombre"], "la": la, "lo": lo, "c": ref("cat", r["Categoría"]), "s": ref("sub", r["Subcategoría"]),
             "ca": ref("ccaa", r["Comunidad"]), "p": ref("prov", r["Provincia"]), "fu": ref("fuente", r.get("Fuente") or "Propia"),
             "si": ref("siglo", r["Época"] or "Sin fecha"), "m": r["Municipio"]}
        if r.get("Foto"):
            if not (r.get("Autor") and r.get("Licencia") and r.get("URL licencia")):
                sys.exit(f"Línea {n}: la foto necesita autor, licencia y URL de la licencia ({r['Nombre']})")
            foto = r["Foto"].replace(" ", "_")
            h = hashlib.md5(foto.encode("utf-8")).hexdigest()
            e.update(f=foto, h=f"{h[0]}/{h[:2]}", a=r["Autor"], l=ref("lic", r["Licencia"]))
            if e["l"] == len(T["licurl"]):
                T["licurl"].append(r["URL licencia"])
            if r.get("Ancho"):
                e["w"] = int(r["Ancho"])
        else:
            e["sf"] = 1
        for clave, col in (("d", "Descripción"), ("av", "Aviso")):
            if r.get(col):
                e[clave] = r[col]
        if r.get("Año"):
            e["y"] = int(r["Año"])
        E.append(e)
    if len({e["i"] for e in E}) != len(E):
        sys.exit("Hay identificadores repetidos en la columna Id")
    hoy = datetime.date.today().isoformat()
    D = os.path.join(destino, "data")
    vacios = {"rutas.json": [], "advocacion.json": None, "wikidata_extra.json": None, "galeria.json": {"e": {}},
              "localidades.json": {"prov": [], "l": []}, "cobertura.json": {"provincias": []}}
    escribir(os.path.join(D, "elementos.json"), json.dumps({"version": "fichas.csv", "generado": hoy, "tablas": T, "elementos": E}, ensure_ascii=False, separators=(",", ":")))
    for f, v in vacios.items():
        if not os.path.exists(os.path.join(D, f)):
            escribir(os.path.join(D, f), json.dumps(v))
    print(f"{len(E)} fichas en {D}")


def atlas_js(c):
    """atlas.js nuevo: la configuración de este atlas con lo que diga ficha.json, y sin lo que solo vale para el románico."""
    corto = re.sub(r"[^a-z0-9]+", "_", c["nombre"].lower().translate(str.maketrans("áéíóúñü", "aeiounu"))).strip("_")
    v = {"id": corto, "copia": corto, "fichero": corto, "nombre": "", "nombreLargo": "", "ambito": "España", "tema": "", "uno": "caso", "varios": "casos",
         "buscar": "Busca un pueblo…", "marca": ["Atlas de", c["tema"]], "iconos": {k: "punto" for k in c["categorias"]}, "vista": [[36, -9.4], [43.8, 3.3]], "acento": {"claro": "", "oscuro": ""},
         "barra": [["mapa", "Mapa", "mapa"], ["lista", "Lista", "lista"], ["rutas", "Rutas", "rutas"], ["galeria", "Fotos", "foto"], ["quiz", "Jugar", "jugar"], ["mis", "Mi atlas", "estrella"]],
         "ocultar": ["historia", "advocaciones", "glosario", "cronicas", "tiempo"], "simboloGpx": "Flag, Blue", "localidades": False, "cobertura": False, "categorias": {}, "visitables": list(c["categorias"]),
         "epoca": {"una": "siglo", "varias": "siglos", "corta": "s.", "pregunta": "¿De qué siglo es?", "frecuentes": ["XVI", "XVII", "XVIII", "XIX", "XX"], "central": "XIX",
                   "guiada": [["XVIII", "Siglo XVIII o anterior"], ["XIX", "Siglo XIX"], ["XX", "Siglo XX"]], "anterior": "XVIII", "anios": [1, 2100], "expansion": [1500, 2030, 1800]},
         "ciudades": [], "hitos": [[1, "Primer sello"], [10, "Diez"], [50, "Medio centenar"], [100, "Centenario"]]}
    v.update({k: x for k, x in c.items() if k not in ("corto", "descripcion", "archivos")})
    cuerpo = json.dumps(v, ensure_ascii=False, indent=2)
    cuerpo = cuerpo[:-2] + ',\n  "nombresGenericos": /^$/,\n  "sobraEnTexto": /^$/\n}'
    return "// LO PROPIO DE ESTE ATLAS. Qué significa cada clave: docs/PLANTILLA.md. Todo lo demás es la plantilla común.\nexport const ATLAS = " + cuerpo + ";\n"


TEXTOS = '''// Textos propios de este atlas. Son HTML. REVISAR: estos son de partida.
export const retrato = { src: "icons/icono.svg", alt: "", nota: "" };
export const acerca = (n) => `<p>%(largo)s reúne <b class="num">${n}</b> fichas.</p>`;
export const creditos = {
  introduccion: ({ n, version, generado }) => `<p>%(largo)s: <b class="num">${n}</b> fichas (datos: ${version}, ${generado}).</p>`,
  fotos: `<p>El autor y la licencia de cada foto aparecen en su ficha.</p>`,
  datos: `<ul><li>La fuente de cada ficha se indica en ella.</li></ul>`,
  exclusiones: "",
  mapas: `%(mapas)s`,
  avisos: `<p>Las fichas con un aviso en naranja no están verificadas a mano.</p>`,
};
export const cobertura = { pregunta: "" };
export const localidades = { titulo: "", ayuda: "", que: "", enlace: "", base: "" };
'''

MAPAS = '''<ul>
      <li>Mapa base, ortofoto PNOA y relieve: © <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional</a>, CC BY 4.0.</li>
      <li>OpenStreetMap: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a> (ODbL).</li>
      <li>Buscador de lugares: <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0).</li>
      <li>Previsión del tiempo y altitudes: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).</li>
      <li>Bibliotecas: <a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a> (BSD-2), Leaflet.markercluster (MIT), Leaflet.heat (BSD-2), qrcode-generator (MIT) y MapLibre GL JS (BSD-3).</li>
    </ul>'''


def crear(destino, ficha, fichas):
    if os.path.exists(destino):
        sys.exit(f"{destino} ya existe")
    c = json.loads(leer(ficha))
    faltan = [k for k in ("nombre", "nombreLargo", "corto", "tema", "uno", "varios", "descripcion", "categorias") if not c.get(k)]
    if faltan:
        sys.exit(f"Faltan en {ficha}: {', '.join(faltan)}")
    copiar_comun(destino, c)
    escribir(os.path.join(destino, "app/atlas/atlas.js"), atlas_js(c))
    escribir(os.path.join(destino, "app/atlas/textos.js"), TEXTOS % {"largo": c["nombreLargo"], "mapas": MAPAS})
    escribir(os.path.join(destino, "app/atlas/glosario.js"), "// Glosario: [{ t: \"Término\", d: \"Definición\" }]\nexport const GLOSARIO = [];\n")
    escribir(os.path.join(destino, "app/atlas/propio.js"), "// Funciones propias de este atlas. Cuáles puede haber: docs/PLANTILLA.md\nexport const propio = {};\n")
    f = os.path.join(destino, "app/js", PROPIO_JS)
    s = leer(f)
    s = re.sub(r'REPO_GITHUB: "[^"]*"', 'REPO_GITHUB: ""', s)
    escribir(f, re.sub(r'VERSION: "[^"]*"', 'VERSION: "1"', s))
    f = os.path.join(destino, "app/sw.js")
    escribir(f, re.sub(r'const VERSION = "[^"]*"', 'const VERSION = "1"', leer(f)))
    m = json.loads(leer(os.path.join(RAIZ, "app/manifest.webmanifest")))
    m.update(name=c["nombreLargo"], short_name=c["corto"], description=c["descripcion"])
    escribir(os.path.join(destino, "app/manifest.webmanifest"), json.dumps(m, ensure_ascii=False, indent=2) + "\n")
    shutil.copytree(os.path.join(RAIZ, "app/icons"), os.path.join(destino, "app/icons"), dirs_exist_ok=True, ignore=shutil.ignore_patterns("caballero.svg"))
    os.makedirs(os.path.join(destino, "data"), exist_ok=True)
    shutil.copy(os.path.join(RAIZ, "data/lugares.json"), os.path.join(destino, "data"))
    shutil.copytree(os.path.join(RAIZ, "data/capas"), os.path.join(destino, "data/capas"))
    shutil.copy(ficha, os.path.join(destino, "ficha.json"))
    datos(destino, fichas)
    print("Falta: iconos de app/icons, autor en app/js/config.js y textos de app/atlas/textos.js")


def actualizar(destino):
    c = json.loads(leer(os.path.join(destino, "ficha.json")))
    version = re.search(r'VERSION: "([^"]*)"', leer(os.path.join(destino, "app/js", PROPIO_JS)))[1]
    copiar_comun(destino, c)
    f = os.path.join(destino, "app/sw.js")
    escribir(f, re.sub(r'const VERSION = "[^"]*"', f'const VERSION = "{version}"', leer(f)))
    print("Parte común al día. Sube la versión en app/js/config.js y app/sw.js antes de publicar")


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 3 and a[0] == "--datos":
        datos(a[1], a[2])
    elif len(a) == 2 and a[0] == "--plantilla":
        actualizar(a[1])
    elif len(a) == 3:
        crear(*a)
    else:
        sys.exit(__doc__)
