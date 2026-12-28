# -*- coding: utf-8 -*-
"""Comprueba que lo propio del atlas (app/atlas) encaja con la aplicación y con los datos.
Uso: python3 scripts/validar_atlas.py        Necesita node para leer atlas.js."""
import json, os, re, subprocess, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RAIZ)
errores = []


def leer(f):
    with open(f, encoding="utf-8") as h:
        return h.read()


A = json.loads(subprocess.run(["node", "--input-type=module", "-e",
    "const m = await import('data:text/javascript,' + encodeURIComponent((await import('node:fs')).readFileSync('app/atlas/atlas.js', 'utf8'))); console.log(JSON.stringify(m.ATLAS))"],
    check=True, capture_output=True, text=True).stdout)
html, sw, manifiesto = leer("app/index.html"), leer("app/sw.js"), json.loads(leer("app/manifest.webmanifest"))
T = json.loads(leer("data/elementos.json"))["tablas"]

if A["nombreLargo"] != re.search(r"<title>(.*?)</title>", html)[1]:
    errores.append("el título de index.html no es nombreLargo")
if A["nombreLargo"] != manifiesto["name"]:
    errores.append("el nombre de manifest.webmanifest no es nombreLargo")
for c in T["cat"]:
    if c not in A["categorias"]:
        errores.append(f"categoría sin color: {c}")
nombres_iconos = set(re.findall(r"^  (\w+):", leer("app/js/iconos.js"), re.M))
for c, i in [*A.get("iconos", {}).items(), *((b[1], b[2]) for b in A["barra"])]:
    if i not in nombres_iconos:
        errores.append(f"icono que no existe en js/iconos.js: {i} ({c})")
for c in A["visitables"]:
    if c not in A["categorias"]:
        errores.append(f"categoría visitable que no existe: {c}")
acciones = set(re.findall(r'data-accion="([^"]+)"', html))
for s, _, _ in A["barra"]:
    if s not in ("mapa", "lista") and (s not in acciones or s in A["ocultar"]):
        errores.append(f"la barra lleva a «{s}», que no está en el menú")
if len(A.get("barraMovil") or A["barra"]) > 6:      # con barraMovil, la otra solo sale en el escritorio, en vertical
    errores.append("la barra tiene más de seis botones: no caben en un móvil estrecho")
for s in A["ocultar"]:
    if s not in acciones:
        errores.append(f"«ocultar» nombra una entrada que no existe: {s}")
for u in re.findall(r'"([^"]+)"', re.search(r"const ARCHIVOS = \[(.*?)\];", sw, re.S)[1]):
    f = u if u.startswith("data/") else os.path.join("app", u)
    if not os.path.exists(f):
        errores.append(f"sw.js guarda un fichero que no existe: {u}")
for raiz in ("app/js", "app/atlas"):
    for f in os.listdir(raiz):
        if f"{raiz[4:]}/{f}" not in sw:
            errores.append(f"falta en la lista de sw.js: {raiz[4:]}/{f}")
v = re.search(r'VERSION: "([^"]*)"', leer("app/js/config.js"))[1]
if f'const VERSION = "{v}"' not in sw:
    errores.append("la versión de config.js y la de sw.js no coinciden")

print("\n".join("ERROR " + e for e in errores) or "Atlas correcto")
sys.exit(bool(errores))
