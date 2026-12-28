// Mapa de calor de los atlas que miden algo en cada ficha (propio.calor): junta las fichas de cada celda de la pantalla
// y colorea por el valor más alto, la suma o el recuento. Convive con los marcadores. Usa Leaflet.heat (BSD-2, lib/heat).
/* global L */
import { estado, on } from "./store.js";
import { mapa, mostrarMarcadores } from "./mapa.js";
import { usuario } from "./usuario.js";
import { icono } from "./iconos.js";
import { esc, MARCA, colorFaceta } from "./data.js";
import { esMovil, estadoPanel } from "./ui.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

const C = propio.calor, num = (n) => n.toLocaleString("es");
let capa = null, hasta = Infinity, reloj = null, c = null, caja = null;
const lista = () => estado.filtrados.map((i) => estado.datos.elementos[i]);
const ultimo = () => Math.max(...estado.datos.elementos.map((e) => e.y));

/** Junta las fichas de cada celda: así, muchas leves juntas no parecen una muy grave. */
function celdas() {
  const LADO = 30, m = new Map();
  for (const e of lista()) {
    if (e.y > hasta) continue;
    const p = mapa.project([e.la, e.lo]), k = `${Math.floor(p.x / LADO)},${Math.floor(p.y / LADO)}`, o = m.get(k) || { la: 0, lo: 0, n: 0, l: [] };
    o.la += e.la; o.lo += e.lo; o.n++; o.l.push(e); m.set(k, o);
  }
  const max = Math.max(1, ...[...m.values()].map((o) => o.n));
  return [...m.values()].map((o) => [o.la / o.n, o.lo / o.n, C.modos[c.modo].peso(o.l, max)]);
}
function dibujar() {
  if (!c.on) { if (capa) { capa.remove(); capa = null; } return; }
  // De lejos, manchas pequeñas para distinguir zonas; de cerca, más amplias
  const r = Math.round(Math.max(13, Math.min(30, 13 + (mapa.getZoom() - (esMovil() ? 4.5 : 5)) * 5)));
  if (!capa) capa = L.heatLayer([], { max: 1, maxZoom: 0, minOpacity: 0.1, gradient: C.gradiente }).addTo(mapa);
  capa.setOptions({ radius: r, blur: Math.round(r * 0.8) });
  capa.setLatLngs(celdas());
}
const guardar = () => usuario.guardar("calor", c);
const parar = () => { clearInterval(reloj); reloj = null; };
const cuenta = (y) => C.cuenta(lista().filter((e) => e.y <= y), num);

function pintarCaja() {
  const fin = ultimo(), a = Math.min(hasta, fin);
  caja.innerHTML = `<div class="fila-ctl"><b>${icono("flame")}Mapa de calor</b><label class="nota-peq"><input type="checkbox" data-k="on"${c.on ? " checked" : ""}> Mostrar</label><button class="btn chico plano" data-cerrar-calor aria-label="Cerrar">✕</button></div>
    <div class="subpestanas" role="group" aria-label="Qué mide">${Object.entries(C.modos).map(([k, m]) => `<button type="button" data-modo="${k}" aria-selected="${c.modo === k}">${esc(m.titulo)}</button>`).join("")}</div>
    <div class="grad" style="background:linear-gradient(90deg,${MARCA.valores.map((v) => colorFaceta(MARCA, v[0])).join(",")})"></div><div class="grad-t num">${C.modos[c.modo].escala ? MARCA.valores.map((v, k) => `<span title="${esc(v[1])}">${k + 1}</span>`).join("") : "<span>menos</span><span>más</span>"}</div>
    <p class="nota-peq">${esc(C.modos[c.modo].nota)}</p>
    <div class="fila-ctl"><button class="btn chico" data-play aria-label="${reloj ? "Parar" : "Ver cómo se llena el mapa"}">${reloj ? "❚❚" : "▶"}</button><input type="range" min="${C.desde}" max="${fin}" value="${a}" aria-label="Hasta el año" style="flex:1"><output class="num">${a}</output></div>
    <p class="nota-peq num" data-cuenta>${cuenta(a)}</p>
    <label class="nota-peq"><input type="checkbox" data-k="puntos"${c.puntos ? " checked" : ""}> Mostrar también los puntos</label>`;
}
function hastaAnio(y) {
  hasta = y; dibujar();
  caja.querySelector("output").textContent = y; caja.querySelector("input[type=range]").value = y; caja.querySelector("[data-cuenta]").textContent = cuenta(y);
}
function cerrar() { parar(); hasta = Infinity; caja?.remove(); caja = null; dibujar(); }

function abrir() {
  if (caja) { cerrar(); return; }
  c.on = true; guardar(); if (esMovil()) estadoPanel("minimo");
  caja = document.createElement("div"); caja.id = "calor-ctl"; caja.setAttribute("role", "region"); caja.setAttribute("aria-label", "Mapa de calor");
  document.body.appendChild(caja); L.DomEvent.disableClickPropagation(caja);
  caja.onclick = (ev) => {
    const m = ev.target.closest("[data-modo]");
    if (m) { c.modo = m.dataset.modo; c.on = true; guardar(); dibujar(); pintarCaja(); }
    else if (ev.target.closest("[data-cerrar-calor]")) cerrar();
    else if (ev.target.closest("[data-play]")) {
      if (reloj) { parar(); pintarCaja(); return; }
      const fin = ultimo(); let y = hasta >= fin ? C.desde : hasta; c.on = true;
      // Hasta 1800 avanza de diez en diez años; después, de uno en uno
      reloj = setInterval(() => { y += y < 1800 ? 10 : 1; hastaAnio(Math.min(y, fin)); if (y >= fin) { parar(); hasta = Infinity; pintarCaja(); } }, 90);
      pintarCaja();
    }
  };
  caja.oninput = (ev) => { if (ev.target.type === "range") { parar(); hastaAnio(+ev.target.value); } };
  caja.onchange = (ev) => { const k = ev.target.dataset.k; if (!k) return; c[k] = ev.target.checked; guardar(); if (k === "puntos") mostrarMarcadores(c.puntos); dibujar(); };
  dibujar(); pintarCaja();
}

export function iniciarCalorCeldas() {
  c = { on: !!ATLAS.calorInicial, modo: Object.keys(C.modos)[0], puntos: true, ...usuario.leer("calor", {}) };
  if (!C.modos[c.modo]) c.modo = Object.keys(C.modos)[0];
  on("datos", () => { mostrarMarcadores(c.puntos !== false); dibujar(); });
  on("resultados", () => { if (estado.filtrados) dibujar(); });
  on("accion", (a) => { if (a === "calor") abrir(); });
  mapa.on("zoomend", dibujar);
}
