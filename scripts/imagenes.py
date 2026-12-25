# -*- coding: utf-8 -*-
"""Busca imágenes libres y cifras sin contrastar para los casos nuevos.

Para cada caso que aún no está en fuentes/imagenes.json lee su artículo de Wikipedia, guarda hasta 7 fotos de Commons con
autor y licencia, y anota en fuentes/revision.json los años y cifras del texto que no aparecen en ese artículo.
Uso:  python scripts/imagenes.py [id ...]     (con ids, rehace solo esos). Necesita lxml.
Revisa siempre el resultado a ojo: la primera foto de un artículo no siempre es la adecuada."""
import html, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from lxml import html as lx
from construir import RAIZ, leer, leer_casos

AGENTE = {"User-Agent": "AtlasMisterioBuilder/1.0 (static educational map)"}
MALAS = re.compile(r"flag|escudo|coat|locat|bandera|icon|logo|\bmapa? (de|of)|localiz|firma|signature|blason|municipal|\.(svg|gif|tiff?|pdf|djvu|ogv|webm|xcf)$", re.I)


def pedir(url):
    for n in range(7):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=40) as r:
                return r.read().decode("utf8")
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(min(int(e.headers.get("Retry-After") or 5), 60) + 1)
    raise RuntimeError("Wikimedia limita las peticiones; prueba más tarde")


def limpio(s):
    s = re.sub(r"(?s)<style.*?</style>|\.mw-parser-output[^{}]*\{[^{}]*\}", "", s or "")
    return re.sub(r"\s+", " ", html.unescape(re.sub("<[^>]+>", "", s))).strip()


def articulo(titulo):
    d = lx.fromstring(pedir("https://es.wikipedia.org/wiki/" + urllib.parse.quote(titulo.replace(" ", "_"))))
    fotos = {}
    for x in d.xpath("//img[@resource]"):
        f = urllib.parse.unquote(x.get("resource").split("Archivo:", 1)[-1]).replace("_", " ")
        if "/commons/" not in x.get("src") or MALAS.search(f) or f in fotos: continue
        if min(int(x.get("data-file-width") or 0), int(x.get("data-file-height") or 0)) < 350 or int(x.get("width") or 0) < 100: continue
        fotos[f] = " ".join(limpio(p.text_content()) for p in x.xpath("ancestor::figure[1]//figcaption"))
        if len(fotos) == 7: break
    return fotos, d.text_content()


def licencias(ficheros):
    """Autor y licencia de cada fichero, en tandas de 50 (Commons admite pocas consultas por minuto)."""
    salida = {}
    for n in range(0, len(ficheros), 50):
        q = dict(action="query", format="json", formatversion=2, prop="imageinfo", iiprop="size|mime|extmetadata", iiextmetadatalanguage="es",
                 iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl|ImageDescription", titles="|".join("File:" + f for f in ficheros[n:n + 50]))
        r = json.loads(pedir("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(q)))["query"]
        antes = {x["to"]: x["from"] for x in r.get("normalized", [])}
        salida.update({antes.get(p["title"], p["title"]).split(":", 1)[1]: p["imageinfo"][0] for p in r["pages"] if "imageinfo" in p})
    return salida


def main():
    casos, errores = leer_casos()
    if errores: sys.exit("\n".join(errores))
    contrastadas = leer("fuentes/contrastadas.json")  # cifras comprobadas a mano en otra fuente enlazada en la ficha
    imagenes, revision = leer("fuentes/imagenes.json"), leer("fuentes/revision.json")
    nuevos = [c for c in casos if (c["id"] in sys.argv[1:] if sys.argv[1:] else c["id"] not in imagenes)]
    paginas = {c["id"]: articulo(c["w"]) for c in nuevos if c["w"]}
    info = licencias(sorted({f for fotos, _ in paginas.values() for f in fotos}))
    for c in nuevos:
        imagenes[c["id"]] = []
        if not c["w"]: continue
        fotos, texto = paginas[c["id"]]
        for f, pie in fotos.items():
            i = info.get(f)
            if not i or i["mime"] not in ("image/jpeg", "image/png"): continue
            m = lambda k: limpio(i["extmetadata"].get(k, {}).get("value"))
            if not m("LicenseShortName"): continue
            o = dict(f=f, w=i["width"], h=i["height"], a=(m("Artist") or "Autor no indicado")[:90], l=m("LicenseShortName"), p=(pie or m("ImageDescription"))[:180])
            if m("LicenseUrl"): o["lu"] = m("LicenseUrl")
            imagenes[c["id"]].append(o)
        plano = re.sub(r"[.\s\xa0]", "", texto)
        cifras = [x for x in re.findall(r"\d[\d.,]*\d", " ".join(c[k] for k in "HCSP")) if len(x.replace(".", "")) >= 3 and x.replace(".", "") not in plano and x.replace(",", ".") not in texto]
        revision.pop(c["id"], None)
        cifras = [x for x in cifras if x not in contrastadas.get(c["id"], [])]
        if cifras: revision[c["id"]] = sorted(set(cifras))
        print(c["id"], len(imagenes[c["id"]]), "imágenes;", "cifras por contrastar:", cifras or "ninguna")
    for n, d in (("imagenes", imagenes), ("revision", revision)):
        with open(os.path.join(RAIZ, "fuentes", n + ".json"), "w", encoding="utf8") as f: json.dump(d, f, ensure_ascii=False, indent=0)


if __name__ == "__main__":
    main()
