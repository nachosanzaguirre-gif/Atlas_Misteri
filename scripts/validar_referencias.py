# -*- coding: utf-8 -*-
"""Valida las relaciones internas del catálogo, fichas y rutas de cada Atlas."""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
errors = []


def load(path):
    with (ROOT / path).open(encoding="utf-8") as f:
        return json.load(f)


catalog = load("data/elementos.json")
elements = catalog.get("elementos")
if not isinstance(elements, list):
    raise SystemExit("ERROR data/elementos.json no contiene una lista «elementos».")

ids = []
for pos, item in enumerate(elements):
    if not isinstance(item, dict) or not isinstance(item.get("i"), str) or not item["i"].strip():
        errors.append(f"elementos[{pos}]: identificador ausente o inválido")
        continue
    ids.append(item["i"])
    lat, lon = item.get("la"), item.get("lo")
    if lat is not None or lon is not None:
        if (not isinstance(lat, (int, float)) or isinstance(lat, bool)
                or not isinstance(lon, (int, float)) or isinstance(lon, bool)
                or not math.isfinite(lat) or not math.isfinite(lon)
                or not -90 <= lat <= 90 or not -180 <= lon <= 180):
            errors.append(f"{item['i']}: coordenadas inválidas ({lat}, {lon})")

id_set = set(ids)
if len(ids) != len(id_set):
    seen = set()
    for ident in ids:
        if ident in seen:
            errors.append(f"identificador duplicado: {ident}")
        seen.add(ident)

detail_path = ROOT / "data/detalle.json"
details = {}
if detail_path.exists():
    details = load("data/detalle.json")
    if not isinstance(details, dict):
        errors.append("detalle.json debe ser un objeto indexado por identificador")
    else:
        for ident, detail in details.items():
            if ident not in id_set:
                errors.append(f"detalle huérfano: {ident}")
            if not isinstance(detail, dict):
                errors.append(f"detalle de {ident}: contenido no válido")
                continue
            related = detail.get("r", [])
            if related is not None:
                if not isinstance(related, list):
                    errors.append(f"detalle de {ident}: «r» no es una lista")
                else:
                    for ref in related:
                        if ref not in id_set:
                            errors.append(f"detalle de {ident}: referencia inexistente {ref}")

routes = load("data/rutas.json")
if not isinstance(routes, list):
    errors.append("rutas.json debe contener una lista")
else:
    route_ids = set()
    for pos, route in enumerate(routes):
        if not isinstance(route, dict):
            errors.append(f"ruta[{pos}]: contenido no válido")
            continue
        rid = route.get("id")
        if rid is not None:
            if not isinstance(rid, str) or not rid.strip():
                errors.append(f"ruta[{pos}]: identificador inválido")
            elif rid in route_ids:
                errors.append(f"identificador de ruta duplicado: {rid}")
            else:
                route_ids.add(rid)
        stops = route.get("p", [])
        if stops is not None:
            if not isinstance(stops, list):
                errors.append(f"ruta {rid or route.get('n', pos)}: «p» no es una lista")
            else:
                for ref in stops:
                    if ref not in id_set:
                        errors.append(f"ruta {rid or route.get('n', pos)}: parada inexistente {ref}")
        geometry = route.get("g", [])
        if geometry is not None:
            if not isinstance(geometry, list):
                errors.append(f"ruta {rid or route.get('n', pos)}: geometría no válida")
            else:
                for point in geometry:
                    if (not isinstance(point, list) or len(point) < 2
                            or not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in point[:2])
                            or not -90 <= point[0] <= 90 or not -180 <= point[1] <= 180):
                        errors.append(f"ruta {rid or route.get('n', pos)}: coordenada inválida {point}")

if errors:
    print("\n".join("ERROR " + e for e in errors[:100]))
    if len(errors) > 100:
        print(f"... y {len(errors) - 100} errores más")
    sys.exit(1)

print(f"Referencias correctas: {len(elements)} elementos · {len(details)} fichas · {len(routes)} rutas")
