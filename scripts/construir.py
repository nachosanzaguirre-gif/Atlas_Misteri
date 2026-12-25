# -*- coding: utf-8 -*-
"""Genera data/casos.json, data/detalle.json, data/rutas.json y app/caso/*.html a partir de fuentes/.

Uso:  python scripts/construir.py
Comprueba el formato de las fichas, que cada punto caiga en su provincia y que las rutas citen casos existentes.
Si algo falla, termina con error y no escribe nada."""
import collections, glob, hashlib, html, json, math, os, re, sys, urllib.parse

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATEGORIAS = ["ovni", "casas", "criaturas", "brujeria", "fe", "crimen", "desapariciones", "tesoros", "arqueologia",
              "historia", "simbolos", "leyendas", "pueblos", "naturaleza", "fraudes"]
VEREDICTOS = ["doc", "exp", "fra", "ley", "abi", "dis", "fe"]
CCAA = {
    "Andalucía": "Almería Cádiz Córdoba Granada Huelva Jaén Málaga Sevilla", "Aragón": "Huesca Teruel Zaragoza",
    "Asturias": "Asturias", "Baleares": "Baleares", "Canarias": "Las_Palmas Santa_Cruz_de_Tenerife", "Cantabria": "Cantabria",
    "Ceuta": "Ceuta", "Melilla": "Melilla",
    "Castilla-La Mancha": "Albacete Ciudad_Real Cuenca Guadalajara Toledo",
    "Castilla y León": "Ávila Burgos León Palencia Salamanca Segovia Soria Valladolid Zamora",
    "Cataluña": "Barcelona Girona Lleida Tarragona", "Comunidad Valenciana": "Alicante Castellón Valencia",
    "Extremadura": "Badajoz Cáceres", "Galicia": "A_Coruña Lugo Ourense Pontevedra", "La Rioja": "La_Rioja", "Madrid": "Madrid",
    "Murcia": "Murcia", "Navarra": "Navarra", "País Vasco": "Álava Guipúzcoa Vizcaya"}
CCAA_DE = {p.replace("_", " "): c for c, ps in CCAA.items() for p in ps.split()}
NOMBRE_GEO = {"Alacant/Alicante": "Alicante", "Illes Balears": "Baleares", "Castelló/Castellón": "Castellón", "Gipuzkoa": "Guipúzcoa",
              "València/Valencia": "Valencia", "Bizkaia": "Vizcaya", "Araba/Álava": "Álava"}


def leer(ruta):
    with open(os.path.join(RAIZ, ruta), encoding="utf8") as f:
        return json.load(f)


def leer_casos():
    casos, errores = [], []
    for fichero in sorted(glob.glob(os.path.join(RAIZ, "fuentes", "casos", "*.txt"))):
        c = None
        with open(fichero, encoding="utf8") as f:
            for n, linea in enumerate(f, 1):
                linea = linea.rstrip("\n")
                donde = f"{os.path.basename(fichero)}:{n}"
                if not linea.strip():
                    continue
                if linea.startswith("# "):
                    p = linea[2:].split("|")
                    if len(p) != 12:
                        errores.append(f"{donde} la cabecera tiene {len(p)} campos y debe tener 12")
                        c = {}
                        continue
                    lat, lon, prec = p[8].split(",")
                    c = dict(id=p[0], t=p[1], c=p[2], v=p[3], y=int(p[4]), f=p[5], m=p[6], p=p[7], lat=float(lat), lon=float(lon),
                             pr=prec, w=p[9].strip(), tags=[t for t in p[10].split(",") if t],
                             e=[dict(u=x.rsplit("=", 1)[0], t=x.rsplit("=", 1)[1]) for x in p[11].split(";") if x], donde=donde)
                    casos.append(c)
                elif re.match("[HCSP]: ", linea):
                    c[linea[0]] = linea[3:]
                else:
                    errores.append(f"{donde} línea que no se entiende: {linea[:60]}")
    return casos, errores


def dentro(lat, lon, geom):
    """Punto en polígono (par-impar) sobre todos los anillos."""
    r = False
    for pol in geom["coordinates"]:
        for anillo in pol:
            j = len(anillo) - 1
            for i in range(len(anillo)):
                (xi, yi), (xj, yj) = anillo[i], anillo[j]
                if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                    r = not r
                j = i
    return r


def km(a, b):
    p = math.radians
    h = math.sin(p(b["lat"] - a["lat"]) / 2) ** 2 + math.cos(p(a["lat"])) * math.cos(p(b["lat"])) * math.sin(p(b["lon"] - a["lon"]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def validar(casos, errores):
    provincias = {NOMBRE_GEO.get(f["properties"]["n"], f["properties"]["n"]): f["geometry"] for f in leer("data/provincias.json")["features"]}
    avisos = []
    for i, n in collections.Counter(c["id"] for c in casos).items():
        if n > 1:
            errores.append(f"id repetido: {i}")
    for c in casos:
        d = f"{c['donde']} {c['id']}"
        if c["c"] not in CATEGORIAS: errores.append(f"{d}: categoría {c['c']}")
        if c["v"] not in VEREDICTOS: errores.append(f"{d}: veredicto {c['v']}")
        if c["pr"] not in "emz": errores.append(f"{d}: precisión {c['pr']}")
        if c["p"] not in CCAA_DE: errores.append(f"{d}: provincia {c['p']}"); continue
        errores += [f"{d}: falta el apartado {k}" for k in "HCSP" if not c.get(k)]
        if not c["w"] and not c["e"]: avisos.append(f"{d}: sin ninguna fuente enlazada")
        if not dentro(c["lat"], c["lon"], provincias[c["p"]]):
            avisos.append(f"{d}: el punto queda fuera de {c['p']} (en el mar o por la simplificación del contorno)")
    return avisos


def relacionados(casos):
    """Hasta 4 casos afines: etiquetas compartidas (pesan más las raras), misma categoría y cercanía."""
    n = collections.Counter(t for c in casos for t in c["tags"])
    for c in casos:
        def puntos(o):
            return sum(3 / math.log2(1 + n[t]) for t in set(c["tags"]) & set(o["tags"]) if t != "sensible" and n[t] > 1) \
                + (1 if o["c"] == c["c"] else 0) + max(0, 1 - km(c, o) / 400)
        c["r"] = [o["id"] for o in sorted((o for o in casos if o is not c), key=puntos, reverse=True)[:4]]


PAGINA = """<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{t} · Atlas del misterio</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{d}">
<meta property="og:type" content="article"><meta property="og:locale" content="es_ES"><meta property="og:title" content="{t}"><meta property="og:description" content="{d}">{img}
<meta name="twitter:card" content="summary_large_image"><meta http-equiv="refresh" content="0;url=/#/caso/{id}"></head>
<body><h1>{t}</h1><p>{d}</p><p><a href="/#/caso/{id}">Abrir la ficha en el atlas</a></p></body></html>
"""


def url_commons(f, ancho):
    f = f.replace(" ", "_")
    h = hashlib.md5(f.encode()).hexdigest()
    q = urllib.parse.quote(f)
    return f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/{ancho}px-{q}"


def main():
    casos, errores = leer_casos()
    avisos = validar(casos, errores)
    ids = {c["id"] for c in casos}
    rutas, trazos = leer("fuentes/rutas.json"), leer("fuentes/trazos.json")
    errores += [f"ruta {r['id']}: no existe el caso {p}" for r in rutas for p in r["p"] if p not in ids]
    errores += [f"trazos: no existe el caso {k}" for k in trazos if k not in ids]
    for a in avisos: print("AVISO", a)
    if errores:
        sys.exit("\n".join(["ERRORES"] + errores))
    imagenes, revision = leer("fuentes/imagenes.json"), leer("fuentes/revision.json")
    relacionados(casos)
    for c in casos:
        c["ca"] = CCAA_DE[c["p"]]
        c["i"] = [dict(i, u=hashlib.md5(i["f"].replace(" ", "_").encode()).hexdigest()[:2]) for i in imagenes.get(c["id"], [])]
        if revision.get(c["id"]): c["rv"] = revision[c["id"]]
        if c["id"] in trazos: c["z"] = trazos[c["id"]]
        if "sensible" in c["tags"]: c["s"] = 1; c["tags"].remove("sensible")
        if "fuente-debil" in c["tags"]: c["fd"] = 1; c["tags"].remove("fuente-debil")
        if "una-fuente" in c["tags"]: c["uf"] = 1; c["tags"].remove("una-fuente")
        if "sin-cotejar" in c["tags"]: c["sc"] = 1; c["tags"].remove("sin-cotejar")
        del c["donde"]
    def escribir(ruta, datos):
        with open(os.path.join(RAIZ, ruta), "w", encoding="utf8") as f:
            json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    # casos.json lleva lo que piden el mapa, el listado y el buscador; detalle.json, el resto de cada ficha
    detalle = {}
    for c in casos:
        detalle[c["id"]] = {k: c[k] for k in ("S", "P", "e", "r", "i", "rv", "z", "uf") if k in c}
    escribir("data/detalle.json", detalle)
    escribir("data/casos.json", [
        {**{k: v for k, v in c.items() if k not in ("S", "P", "e", "r", "rv", "z", "uf")},
         "i": [{k: i[k] for k in ("f", "u", "w", "ctx") if k in i} for i in c["i"][:1]]} for c in casos])
    escribir("data/rutas.json", rutas)
    carpeta = os.path.join(RAIZ, "app", "caso")
    os.makedirs(carpeta, exist_ok=True)
    for viejo in glob.glob(os.path.join(carpeta, "*.html")): os.remove(viejo)
    for c in casos:
        e = lambda s: html.escape(s, quote=True)
        foto = next((i for i in c["i"] if i["w"] >= 600), None)
        img = f'<meta property="og:image" content="{e(url_commons(foto["f"], 500))}">' if foto else ""
        with open(os.path.join(carpeta, c["id"] + ".html"), "w", encoding="utf8") as f:
            f.write(PAGINA.format(t=e(c["t"]), d=e(c["H"]), id=c["id"], img=img))
    print(f"{len(casos)} casos, {len(rutas)} rutas, {sum(len(c['i']) for c in casos)} imágenes, "
          f"{sum(1 for c in casos if not c['i'])} casos sin imagen")
    print(collections.Counter(c["c"] for c in casos).most_common())


if __name__ == "__main__":
    main()
