# -*- coding: utf-8 -*-
"""Descarga la primera imagen de cada caso a app/fotos/<id>.webp (330 px) para que el listado sea rápido y funcione sin conexión.
Solo baja las que faltan. Uso: python scripts/miniaturas.py   (necesita Pillow)"""
import concurrent.futures, hashlib, io, json, os, time, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageOps

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(RAIZ, "app", "fotos")
AGENTE = {"User-Agent": "AtlasMisterioBuilder/1.0 (static educational map)"}


def url(i):
    f = i["f"].replace(" ", "_")
    h, q = hashlib.md5(f.encode()).hexdigest(), urllib.parse.quote(f)
    if i["w"] <= 330:
        return f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{q}"
    return f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/330px-{q}"


def baja(par):
    k, i = par
    sal = os.path.join(DEST, k + ".webp")
    if os.path.exists(sal):
        return
    for n in range(8):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url(i), headers=AGENTE), timeout=30).read()
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert("RGB")
            im.thumbnail((330, 420))
            im.save(sal, quality=68, method=6)
            return
        except urllib.error.HTTPError as e:
            if e.code != 429:
                return print(k, e.code, i["f"])
            time.sleep(1 + n)
        except OSError as e:
            time.sleep(1); err = e
    print(k, "sin descargar", i["f"])


if __name__ == "__main__":
    os.makedirs(DEST, exist_ok=True)
    with open(os.path.join(RAIZ, "fuentes", "imagenes.json"), encoding="utf8") as f:
        pares = [(k, v[0]) for k, v in json.load(f).items() if v]
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        list(ex.map(baja, pares))
    print(len(os.listdir(DEST)), "miniaturas")
