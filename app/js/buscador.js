// Buscador de la barra superior con sugerencias: lugares de toda España (para ver qué hay cerca) y contenido
// del atlas (elementos, municipios, provincias, comunidades y rutas).
import { estado, emit } from "./store.js";
import { normaliza, esc } from "./data.js";
import { fijar, F } from "./filtros.js";
import { mostrarPestana, estadoPanel } from "./ui.js";
import { cargarLugares, buscarLugares, irALugar } from "./lugares.js";
import { ATLAS } from "../atlas/atlas.js";

let entrada, caja, opciones = [], activa = -1, municipios = [];

export function iniciarBuscador() {
  entrada = document.getElementById("busqueda");
  caja = document.getElementById("sugerencias");
  const { elementos: E } = estado.datos;
  // Índice de municipios (nombre normalizado -> recuento)
  const m = new Map();
  for (const e of E) if (e.m) { const k = e.m + "|" + e.p; m.set(k, (m.get(k) || 0) + 1); }
  municipios = [...m].map(([k, n]) => { const [nom, p] = k.split("|"); return { nom, p: +p, n, t: normaliza(nom) }; });

  let t = null;
  entrada.addEventListener("input", () => { clearTimeout(t); t = setTimeout(sugerir, 80); });
  // El nomenclátor se descarga al entrar en el buscador; si ya había texto, se repinta al llegar
  entrada.addEventListener("focus", () => {
    cargarLugares().then(() => { if (document.activeElement === entrada && entrada.value.trim().length > 1) sugerir(); }, () => {});
    if (!entrada.value) inicio();
  });
  entrada.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      activa = Math.max(-1, Math.min(opciones.length - 1, activa + (ev.key === "ArrowDown" ? 1 : -1)));
      marcar();
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      if (activa >= 0) elegir(opciones[activa]); else buscarTexto();
    } else if (ev.key === "Escape") cerrar();
  });
  entrada.addEventListener("search", () => { if (!entrada.value && F.q) fijar({ q: "" }); });  // la «x» del campo
  caja.addEventListener("mousedown", (ev) => ev.preventDefault());                       // no perder el foco
  caja.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) elegir(opciones[+b.dataset.k]); });
  entrada.addEventListener("blur", () => setTimeout(cerrar, 150));
}

/** Al entrar con el campo vacío: atajo a la ubicación y una pista de lo que se puede escribir. */
function inicio() {
  opciones = [{ nom: "Cerca de mí", tipo: "Usar mi ubicación", yo: true, ico: "◎" }];
  pintarOpciones(`<p class="sg-pista">Escribe cualquier pueblo o barrio de España para ver qué ${ATLAS.tema} tiene cerca, o el nombre de un ${ATLAS.uno}. También puedes mantener pulsado un punto del mapa.</p>`);
}

function pintarOpciones(pie = "") {
  activa = -1;
  let grupo = "";
  caja.innerHTML = opciones.map((o, k) => {
    const cab = o.grupo && o.grupo !== grupo ? `<div class="sg-grupo" role="presentation">${esc(o.grupo)}</div>` : "";
    grupo = o.grupo || grupo;
    return `${cab}<button role="option" data-k="${k}" id="sg-${k}">${o.ico ? `<span class="sg-ico" aria-hidden="true">${o.ico}</span>` : ""}<span class="sg-nom">${esc(o.nom)}</span><span class="tipo">${esc(o.tipo)}</span></button>`;
  }).join("") + pie;
  caja.classList.remove("oculto");
}

/** Calcula las sugerencias para el texto escrito: hasta 4 lugares y 8 cosas del atlas. */
function sugerir() {
  const q = normaliza(entrada.value);
  if (q.length < 2) { cerrar(); return; }
  const { elementos: E, tablas: T } = estado.datos;
  const empieza = (t) => t.startsWith(q) || t.includes(" " + q);
  const res = [];
  const lugarTabla = (tabla, tipo, campo) => tabla.forEach((nom, i) => { if (empieza(normaliza(nom))) res.push({ tipo, nom, i, campo, peso: 3 }); });
  lugarTabla(T.ccaa, "Comunidad", "ca");
  lugarTabla(T.prov, "Provincia", "p");
  lugarTabla(T.zona, "Ruta o zona", "z");
  for (const mu of municipios) if (empieza(mu.t)) res.push({ tipo: `Municipio · ${T.prov[mu.p]}`, nom: mu.nom, mun: mu, peso: 2, n: mu.n });
  const elems = [];
  for (const e of E) { const t = normaliza(e.n); if (t.includes(q)) elems.push({ tipo: T.prov[e.p], nom: e.n, e: e._i, peso: t.startsWith(q) ? 1.5 : 1 }); if (elems.length > 200) break; }
  elems.sort((a, b) => b.peso - a.peso);
  opciones = [...res.sort((a, b) => b.peso - a.peso || (b.n || 0) - (a.n || 0)).slice(0, 5), ...elems.slice(0, 8)].slice(0, 8).map((o) => ({ ...o, grupo: "En el atlas" }));
  const lugares = buscarLugares(entrada.value, 4).map((l) => ({ nom: l.otro && !normaliza(l.n).includes(q) ? `${l.n} (${l.otro})` : l.n, tipo: l.sub, lugar: l, ico: "⌖", grupo: "Ver qué hay cerca de…" }));
  opciones.unshift(...lugares);
  opciones.push({ tipo: "Buscar en todo", nom: `«${entrada.value}»`, texto: true, grupo: "En el atlas" });
  pintarOpciones();
}

function marcar() {
  caja.querySelectorAll("button").forEach((b, k) => { b.setAttribute("aria-selected", k === activa); if (k === activa) b.scrollIntoView({ block: "nearest" }); });
  entrada.setAttribute("aria-activedescendant", activa >= 0 ? "sg-" + activa : "");
}

function cerrar() { caja.classList.add("oculto"); activa = -1; }

function buscarTexto() {
  fijar({ q: entrada.value.trim() });
  cerrar(); entrada.blur();
  mostrarPestana("lista"); if (estadoPanel() === "minimo") estadoPanel("medio");
}

/** Aplica la sugerencia elegida. */
function elegir(o) {
  if (!o) return;
  cerrar();
  if (o.texto) { buscarTexto(); return; }
  if (o.yo) { entrada.blur(); emit("pedirUbicacion"); return; }
  if (o.lugar) { entrada.blur(); irALugar(o.lugar); return; }
  if (o.e !== undefined) { emit("seleccion", { i: o.e, origen: "busqueda" }); entrada.blur(); return; }
  entrada.value = "";
  if (o.campo === "z") { fijar({ q: "" }); emit("elegirRuta", o.i); return; }
  if (o.campo) fijar({ q: "", [o.campo]: String(o.i), ...(o.campo === "ca" ? { p: "" } : {}) });
  else if (o.mun) fijar({ q: o.mun.nom, p: String(o.mun.p) });
  entrada.value = F.q;
  mostrarPestana("lista"); if (estadoPanel() === "minimo") estadoPanel("medio");
  entrada.blur();
}
