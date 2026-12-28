// Mapa Leaflet: capas base, marcadores agrupados por color de categoría, rutas y posición del usuario.
/* global L */
import { estado, emit, on } from "./store.js";
import { usuario } from "./usuario.js";
import { estadoPanel, esMovil } from "./ui.js";
import { altoBarra } from "./navegacion.js";
import { icono } from "./iconos.js";
import { ATLAS } from "../atlas/atlas.js";
import { esc, urlImagen, lugar, colorCategoria, cederTurno, FACETAS, MARCA, valorFaceta } from "./data.js";
export { lineaPropia } from "./rutasmapa.js";   // la usan rutas.js y planificador.js

export let mapa;
let grupo, marcadores = [], marcadorYo = null, marcaLugar = null, marcadorSel = null;
let mostrarSinFoto = true;

// Capas base. Atribuciones obligatorias de cada servicio.
const IGN = "https://www.ign.es/wmts/";
const wmts = (servicio, capa, formato) =>
  `${IGN}${servicio}?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${capa}&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${formato}`;
const ATR_IGN = '© <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional</a> (CC BY 4.0)';
const CAPAS = {
  // De lejos, solo las provincias dibujadas (data/provincias.json); de cerca, el mapa del IGN suavizado
  atlas: { nombre: "Mapa del atlas", url: wmts("ign-base", "IGNBaseTodo", "image/jpeg"), max: 20, min: 8, clase: "suave", atr: ATR_IGN },
  ign: { nombre: "IGN · Mapa base", url: wmts("ign-base", "IGNBaseTodo", "image/jpeg"), max: 20,
    atr: '© <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional</a> (CC BY 4.0)' },
  pnoa: { nombre: "IGN · Ortofoto PNOA", url: wmts("pnoa-ma", "OI.OrthoimageCoverage", "image/jpeg"), max: 20,
    atr: 'Ortofoto PNOA © <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional</a> (CC BY 4.0)' },
  osm: { nombre: "OpenStreetMap", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", max: 19,
    atr: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>' },
};
let capaBase;
/** Capa base activa: "atlas", "ign", "pnoa" u "osm". */
export const capaActual = () => capaBase;
/** Plantilla de teselas del mapa base del IGN (la usa la descarga sin conexión). */
export const URL_TESELA_IGN = CAPAS.ign.url;

/** Crea el mapa y su capa base sin esperar a los datos: las teselas se cargan mientras llegan los datos. */
export function prepararMapa() {
  if (mapa) return;
  mapa = L.map("mapa", { zoomControl: false, preferCanvas: false, worldCopyJump: false, minZoom: 4, zoomSnap: 0.5 });
  mapa.fitBounds(ATLAS.vista, margenes());
  provincias();
  L.control.zoom({ position: "bottomright" }).addTo(mapa);
  L.control.scale({ imperial: false, position: "bottomright" }).addTo(mapa);
  mapa.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  ponerCapa(usuario.leer("fondo", "atlas"));   // la clave antigua, «capa», se guardaba sola: no vale como elección
  // Selector de capas
  const cont = document.getElementById("capas-base");
  cont.innerHTML = Object.entries(CAPAS).map(([k, c]) =>
    `<label><input type="radio" name="capa" value="${k}"${k === capaBase ? " checked" : ""}> ${c.nombre}</label>`).join("");
  cont.onchange = (ev) => { ponerCapa(ev.target.value); usuario.guardar("fondo", ev.target.value); };
}

export async function iniciarMapa() {
  prepararMapa();
  grupo = L.markerClusterGroup({
    chunkedLoading: true, chunkInterval: 40, chunkDelay: 16, showCoverageOnHover: false, spiderfyOnMaxZoom: true, maxClusterRadius: 48,
    iconCreateFunction: (c) => {
      const n = c.getChildCount(), d = n < 10 ? 34 : n < 100 ? 42 : n < 1000 ? 48 : 56;
      // Con una faceta ordenada (de menos a más), el grupo lleva el color del valor más alto que contiene
      const alto = MARCA?.orden ? Math.max(...c.getAllChildMarkers().map((x) => x.orden)) : -1;
      return L.divIcon({ html: `<div${alto < 0 ? "" : ` style="--c:var(--fx-${MARCA.id}-${MARCA.valores[alto][0]})"`}>${n}</div>`, className: "cluster" + (alto < 0 ? "" : " con-color"), iconSize: [d, d] });
    },
  });
  mapa.addLayer(grupo);
  await crearMarcadores();
  on("resultados", pintar);
  on("seleccion", ({ i, origen }) => resaltar(i, origen));
  on("encuadrar", encuadrar);
  on("verPunto", ({ la, lo, z = 12 }) => mapa.flyTo([la, lo], z));
  // En el móvil, tocar el mapa vacío baja la persiana
  mapa.on("click", () => { if (!estado.apuntando && esMovil() && estadoPanel() !== "minimo") estadoPanel("minimo"); });
  mapa.on("moveend", () => { estado.limitesMapa = mapa.getBounds(); emit("vistaMapa"); });
  estado.limitesMapa = mapa.getBounds();

  document.getElementById("c-sinfoto").onchange = (ev) => { mostrarSinFoto = ev.target.checked; pintar(estado.filtrados); };
  // «Todas las rutas» y la ruta elegida los dibuja rutasmapa.js
  document.getElementById("c-leyenda").onchange = (ev) => document.getElementById("leyenda").classList.toggle("oculto", !ev.target.checked);
  leyenda();
  // Islas y otras zonas apartadas: ATLAS.zonas = [[nombre, esquinas, comunidades]]
  if (ATLAS.zonas) {
    const z = document.createElement("div"); z.className = "zonas";
    z.innerHTML = ATLAS.zonas.map(([t], k) => `<button type="button" class="btn chico" data-k="${k}">${esc(t)}</button>`).join("");
    z.onclick = (ev) => { const b = ev.target.closest("[data-k]"); if (b) mapa.fitBounds(ATLAS.zonas[+b.dataset.k][1], margenes()); };
    document.getElementById("capas-base").after(z);
  }
  // Vista inicial: botón de la casa y tecla H (si la vista 3D está abierta, la atiende ella)
  document.getElementById("b-inicio").onclick = () => emit("vistaInicial");
  document.addEventListener("keydown", (ev) => {
    if ((ev.key === "h" || ev.key === "H") && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !escribiendo(ev.target)) emit("vistaInicial");
  });
  on("vistaInicial", () => { if (!document.getElementById("v3d")) vistaInicial(); });
}

/** ¿Está el usuario escribiendo en un campo? (para no robarle teclas) */
const escribiendo = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Límites de todo el atlas (incluiría Canarias o Baleares si hubiera elementos allí). */
export function limitesAtlas() {
  const E = estado.datos.elementos;
  let s = 90, o = 180, n = -90, e = -180;
  for (const x of E) { s = Math.min(s, x.la); n = Math.max(n, x.la); o = Math.min(o, x.lo); e = Math.max(e, x.lo); }
  return [[s, o], [n, e]];
}

/** Ancho que tapan la barra lateral y el panel en el escritorio. */
export const IZQ = 508;
const margenes = () => (esMovil() ? { paddingTopLeft: [16, 80], paddingBottomRight: [62, 118 + altoBarra() + 20] } : { paddingTopLeft: [IZQ + 20, 90], paddingBottomRight: [80, 30] });

/** Contornos de las provincias: el fondo del mapa del atlas, que se ve también sin conexión. */
function provincias() {
  const pane = mapa.createPane("fondo"); pane.style.zIndex = 150;
  // De cerca lo tapa la cartografía. Se quita también durante el vuelo: el trazado ampliado agota la memoria gráfica del móvil
  const ver = () => { const cerca = mapa.getZoom() > 9; pane.style.display = cerca ? "none" : ""; mapa.getContainer().classList.toggle("cerca", cerca); };
  mapa.on("zoom zoomend", ver); ver();
  fetch("data/provincias.json").then((r) => r.json()).then((g) => {
    L.geoJSON(g, { pane: "fondo", interactive: false, attribution: "Contornos: IGN / es-atlas", style: { className: "prov", weight: 1, fillOpacity: 1 } }).addTo(mapa);
  }).catch(() => {});   // sin ellos, el mapa sigue sirviendo
}

/** Vuelve a la vista de toda España, dejando sitio al panel. */
export function vistaInicial() {
  mapa.flyToBounds(ATLAS.vista || limitesAtlas(), { ...margenes(), duration: 0.8 });
}

function ponerCapa(k) {
  if (!CAPAS[k]) k = "atlas";
  if (capaBase && mapa._capa) mapa.removeLayer(mapa._capa);
  const c = CAPAS[k];
  mapa._capa = L.tileLayer(c.url, { minZoom: c.min || 0, className: c.clase || "", maxZoom: c.max, maxNativeZoom: k === "osm" ? 19 : 19, attribution: c.atr, 
    crossOrigin: true, detectRetina: false }).addTo(mapa);
  mapa._capa.bringToBack();
  capaBase = k;
  emit("capaBase", k);
}

/** Un marcador por elemento (se crean una sola vez y se añaden o quitan del grupo). */
/** Crea los marcadores en lotes, cediendo el turno entre lote y lote para no bloquear la página. */
async function crearMarcadores() {
  const { elementos } = estado.datos;
  const iconos = new Map();   // un icono por color y tipo (se comparten)
  marcadores = new Array(elementos.length);
  for (let k = 0; k < elementos.length; k++) {
    const e = elementos[k];
    // Con precisión declarada (pc), el borde dice cómo de exacto es el punto; si no, si falta la foto
    const orden = MARCA ? MARCA.valores.findIndex((v) => String(v[0]) === String(e.x[MARCA.id])) : -1;
    const clases = "marcador" + (e.pc ? " pc-" + e.pc : e.sf ? " hueco" : "") + (MARCA ? " pleno" : "") + (MARCA?.valores[orden]?.[4] ? " lleno" : "");
    const clave = e.c + clases + orden;
    let ico = iconos.get(clave);
    if (!ico) {
      ico = L.divIcon({ className: "", iconSize: [30, 30],
        html: `<div class="${clases}" style="--c:${e._col}">${icono(ATLAS.iconos?.[estado.datos.tablas.cat[e.c]])}</div>` });
      iconos.set(clave, ico);
    }
    const m = L.marker([e.la, e.lo], { icon: ico, title: e.n, keyboard: false });
    m.orden = orden;
    m.on("click", () => { if (!estado.apuntando) emit("seleccion", { i: e._i, origen: "mapa" }); });
    // El aviso con la foto se prepara la primera vez que se pasa por encima
    m.once("mouseover", () => { m.bindTooltip(() => tooltip(e), { direction: "top", offset: [0, -14], opacity: 1, className: "tip" }).openTooltip(); });
    marcadores[k] = m;
    if (k % 600 === 599) await cederTurno();
  }
}

function tooltip(e) {
  const T = estado.datos.tablas;
  const img = e.f ? `<img src="${urlImagen(e, 120)}" alt="" width="120" style="display:block;border-radius:4px;margin-bottom:4px;max-height:90px;object-fit:cover" crossorigin="anonymous">` : "";
  return `${img}<b>${esc(e.n)}</b><br><small>${esc(lugar(e, T))}</small>${FACETAS.map((f) => `<br><small class="de-faceta" style="--c:var(--fx-${f.id}-${e.x[f.id]})">${esc(valorFaceta(f, e.x[f.id])?.[1])}</small>`).join("")}`;
}

/** Muestra solo los marcadores de los elementos filtrados. */
function pintar(res) {
  const E = estado.datos.elementos;
  grupo.clearLayers();
  const capas = [];
  for (const i of res) if (mostrarSinFoto || !E[i].sf) capas.push(marcadores[i]);
  grupo.addLayers(capas);
}

/** Centra el mapa en el elemento elegido y lo resalta. */
function resaltar(i, origen) {
  const e = estado.datos.elementos[i];
  if (marcadorSel) mapa.removeLayer(marcadorSel);
  marcadorSel = L.marker([e.la, e.lo], { interactive: false, zIndexOffset: 1000,
    icon: L.divIcon({ className: "", iconSize: [52, 52], html: '<div class="aro"></div>' }) }).addTo(mapa);
  if (origen !== "mapa") {
    const z = Math.max(mapa.getZoom(), 13);
    // En el móvil el panel tapa la parte de abajo: desplazamos el centro hacia arriba
    const movil = window.innerWidth < 900;
    const p = mapa.project([e.la, e.lo], z).add([movil ? 0 : -IZQ / 2, movil ? window.innerHeight * 0.2 + altoBarra() / 2 : 0]);
    mapa.flyTo(mapa.unproject(p, z), z, { duration: 0.8 });
  } else if (esMovil()) {
    // Tocado en el mapa: si la persiana lo va a tapar, se sube lo justo
    const y = mapa.latLngToContainerPoint([e.la, e.lo]).y, fondo = window.innerHeight * 0.48 - altoBarra() - 40;
    if (y > fondo) mapa.panBy([0, y - fondo]);
  }
}

/** Muestra u oculta los marcadores (lo usa el mapa de calor). */
export function mostrarMarcadores(ver) {
  if (ver && !mapa.hasLayer(grupo)) mapa.addLayer(grupo);
  else if (!ver && mapa.hasLayer(grupo)) mapa.removeLayer(grupo);
}

/** Ajusta la vista a los resultados filtrados. */
function encuadrar() {
  const E = estado.datos.elementos, res = estado.filtrados;
  if (!res.length || res.length === E.length) return;
  const b = L.latLngBounds(res.map((i) => [E[i].la, E[i].lo]));
  mapa.fitBounds(b.pad(0.1), { maxZoom: 13, paddingTopLeft: window.innerWidth >= 900 ? [IZQ + 20, 80] : [20, 60], paddingBottomRight: [20, tapado() + 20] });
}

/** Parte de abajo del mapa que tapa la persiana del móvil, en píxeles. */
const tapado = () => (!esMovil() ? 0 : altoBarra() + (estadoPanel() === "minimo" ? 118 : window.innerHeight * 0.52));

/** Señala el lugar buscado y encuadra también los elementos cercanos dados. */
export function marcarLugar({ la, lo, n }, cercanos = []) {
  quitarMarcaLugar();
  marcaLugar = L.marker([la, lo], { keyboard: false, zIndexOffset: 1200, title: n, icon: L.divIcon({ className: "", iconSize: [30, 38], iconAnchor: [15, 37],
    html: '<svg class="chincheta" viewBox="0 0 30 38" width="30" height="38" aria-hidden="true"><path d="M15 37C9 27 3 21 3 14a12 12 0 0 1 24 0c0 7-6 13-12 23z"/><circle cx="15" cy="14" r="4.5"/></svg>' }) }).addTo(mapa);
  const movil = esMovil();
  mapa.fitBounds(L.latLngBounds([[la, lo], ...cercanos]).pad(0.08), { maxZoom: 13, paddingTopLeft: movil ? [24, 110] : [IZQ + 20, 90], paddingBottomRight: [movil ? 64 : 80, tapado() + 24] });
}
export function quitarMarcaLugar() { if (marcaLugar) mapa.removeLayer(marcaLugar); marcaLugar = null; }

/** Círculo del radio elegido alrededor de un lugar (null = quitarlo). */
let circulo = null;
export function marcarRadio(l, km) {
  if (circulo) { mapa.removeLayer(circulo); circulo = null; }
  if (l) circulo = L.circle([l.la, l.lo], { radius: km * 1000, color: "#0891b2", weight: 2, dashArray: "6 6", fillOpacity: 0.05, interactive: false }).addTo(mapa);
}
export function encuadrarRadio(l, km) {
  const movil = esMovil();
  mapa.fitBounds(L.latLng(l.la, l.lo).toBounds(km * 2000), { paddingTopLeft: movil ? [16, 70] : [IZQ + 20, 90], paddingBottomRight: [movil ? 16 : 80, tapado() + 8] });
}

/** Marca la posición del usuario. */
export function marcarYo(la, lo, precision) {
  if (marcadorYo) mapa.removeLayer(marcadorYo);
  marcadorYo = L.layerGroup([
    L.circle([la, lo], { radius: precision || 50, color: "#0891b2", weight: 1, fillOpacity: 0.1 }),
    L.circleMarker([la, lo], { radius: 8, color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }),
  ]).addTo(mapa);
  mapa.flyTo([la, lo], 10);
}

const PRECISION = [["e", "Lugar exacto o casi exacto"], ["m", "Aproximado, dentro del municipio"], ["z", "Orientativo, de una zona amplia"]];
function leyenda() {
  const T = estado.datos.tablas, n = new Map();
  if (MARCA) {
    for (const e of estado.datos.elementos) n.set(String(e.x[MARCA.id]), (n.get(String(e.x[MARCA.id])) || 0) + 1);
    document.getElementById("leyenda").innerHTML = `<b>${esc(MARCA.titulo)}</b>` +
      MARCA.valores.map(([k, t]) => `<span><i style="background:var(--fx-${MARCA.id}-${k})"></i>${esc(t)} <small class="num">${n.get(String(k)) || 0}</small></span>`).join("") +
      (estado.datos.elementos.some((e) => e.pc) ? "<b>El borde del icono</b>" + PRECISION.map(([k, t]) => `<span><i class="borde pc-${k}"></i>${t}</span>`).join("") : "");
    return;
  }
  for (const e of estado.datos.elementos) n.set(e.c, (n.get(e.c) || 0) + 1);
  const cats = [...n.keys()].sort((a, b) => n.get(b) - n.get(a));
  document.getElementById("leyenda").innerHTML = "<b>Categorías</b>" +
    cats.map((c) => `<span><i style="background:${colorCategoria(T.cat[c])}"></i>${esc(T.cat[c])}</span>`).join("") +
    `<span><i class="hueco"></i>Ficha sin foto</span>`;
}
