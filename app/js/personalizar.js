// Pone en la página lo propio de cada atlas (atlas/atlas.js): nombre, textos de la barra superior, entradas del menú y acento.
import { ATLAS } from "../atlas/atlas.js";
import { localidades } from "../atlas/textos.js";
import { mayuscula, FACETAS, colorFaceta } from "./data.js";

export function personalizar() {
  const $ = (id) => document.getElementById(id);
  [$("nombre-antes").textContent, $("nombre-atlas").textContent] = ATLAS.marca || ["", ATLAS.nombre];
  $("marca").setAttribute("aria-label", `${ATLAS.nombre}, inicio`);
  $("r-varios").textContent = ATLAS.varios;
  $("mapa").setAttribute("aria-label", `Mapa del ${ATLAS.nombre}`);
  $("busqueda").placeholder = ATLAS.buscar;
  document.querySelector('#orden option[value="siglo"]').textContent = mayuscula(ATLAS.epoca.una);
  document.querySelector('#menu [data-accion="expansion"]').lastChild.textContent = `Expansión del ${ATLAS.tema}`;
  for (const [a, t] of Object.entries(ATLAS.menu || {})) document.querySelector(`#menu [data-accion="${a}"]`).lastChild.textContent = t;
  // Menú: fuera lo que este atlas no usa, y los grupos que se queden vacíos
  const fuera = [...ATLAS.ocultar, ...(ATLAS.cobertura ? [] : ["cobertura"]), ...(ATLAS.ciudades.length ? [] : ["rutas-ciudades"])];
  for (const a of fuera) document.querySelector(`#menu [data-accion="${a}"]`)?.remove();
  for (const h of document.querySelectorAll("#menu .menu-grupo")) if (h.nextElementSibling?.tagName !== "BUTTON") h.remove();
  // Capa de localidades
  const loc = $("c-localidades").closest("label");
  if (ATLAS.localidades) { loc.title = localidades.ayuda; $("nombre-localidades").textContent = localidades.titulo; } else loc.hidden = true;
  // Colores de las facetas, uno por tema: var(--fx-<faceta>-<valor>)
  if (FACETAS.length) {
    const css = document.createElement("style"), vars = (tema) => FACETAS.flatMap((f) => f.valores.map(([k]) => `--fx-${f.id}-${k}:${colorFaceta(f, k, tema)}`)).join(";");
    css.textContent = `:root{${vars("claro")}}:root[data-tema="oscuro"]{${vars("oscuro")}}`;
    document.head.appendChild(css);
  }
  // Color de acento
  const { claro, oscuro } = ATLAS.acento;
  if (claro || oscuro) {
    const css = document.createElement("style");
    css.textContent = (oscuro ? `:root { --a: ${oscuro}; --a2: ${oscuro}; }` : "") + (claro ? `:root[data-tema="claro"] { --a: ${claro}; --a2: ${claro}; }` : "");
    document.head.appendChild(css);
  }
}
