// Mapa Leaflet: fondo propio sin conexión, capas del IGN y OSM, marcadores por categoría y trazos.
/* global L */
import { CATS, VERS, cuaderno, guardar, esc, ic, porId, aviso, ponerTema } from "./datos.js";
export let mapa;
let grupo, capa, provincias, extra, yo, marcas = new Map(), elegido;
const wmts = (s, c) => `https://www.ign.es/wmts/${s}?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${c}&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg`;
const IGN = '© <a href="https://www.ign.es">Instituto Geográfico Nacional</a> (CC BY 4.0)';
const CAPAS = {
  auto: ["Mapa del atlas", wmts("ign-base", "IGNBaseTodo"), IGN, "suave"],
  ign: ["Mapa del IGN", wmts("ign-base", "IGNBaseTodo"), IGN, ""],
  foto: ["Foto aérea (PNOA)", wmts("pnoa-ma", "OI.OrthoimageCoverage"), "Ortofoto PNOA " + IGN, ""],
  osm: ["OpenStreetMap", "https://tile.openstreetmap.org/{z}/{x}/{y}.png", '© <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>', ""],
};
export const ZONAS = { peninsula: [[36, -9.4], [43.8, 3.3]], canarias: [[27.6, -18.2], [29.3, -13.4]], baleares: [[38.6, 1.1], [40.1, 4.4]] };
export const esMovil = () => matchMedia("(max-width: 860px)").matches;
/** Márgenes que tapan el panel y las barras, para que lo encuadrado quede a la vista. */
const margen = () => esMovil()
  ? { paddingTopLeft: [24, 80], paddingBottomRight: [64, document.body.dataset.hoja === "baja" ? 130 : Math.round(innerHeight * .56)] }
  : { paddingTopLeft: [530, 90], paddingBottomRight: [90, 40] };
export const encuadrar = (b, max = 12) => mapa.fitBounds(b, { ...margen(), maxZoom: max, animate: !matchMedia("(prefers-reduced-motion: reduce)").matches });

export async function iniciarMapa(alElegir) {
  mapa = L.map("mapa", { zoomControl: false, minZoom: 2, maxZoom: 18, zoomSnap: .5 });
  mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  mapa.attributionControl.addAttribution("Contornos: IGN / es-atlas");
  if (!esMovil()) L.control.zoom({ position: "bottomright" }).addTo(mapa);
  L.control.scale({ imperial: false, position: "bottomright" }).addTo(mapa);
  mapa.fitBounds(ZONAS.peninsula, margen());
  mapa.createPane("fondo").style.zIndex = 150;
  ponerCapa(cuaderno.fondo);
  extra = L.layerGroup().addTo(mapa);
  grupo = L.markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: 44, spiderfyOnMaxZoom: true, disableClusteringAtZoom: 14,
    iconCreateFunction: (c) => { const n = c.getChildCount(), d = n < 10 ? 34 : n < 40 ? 42 : 50; return L.divIcon({ html: `<div>${n}</div>`, className: "cluster", iconSize: [d, d] }); },
  }).addTo(mapa);
  for (const c of porId.values()) {
    const m = L.marker([c.lat, c.lon], { title: c.t, alt: `${c.t}, ${CATS[c.c][0]}, ${c.pr === "e" ? "ubicación exacta o casi exacta" : c.pr === "m" ? "ubicación aproximada dentro del municipio" : "ubicación orientativa de zona amplia"}`, icon: L.divIcon({ className: `pin ${VERS[c.v][1]} precision-${c.pr || "z"}`, html: ic(CATS[c.c][1]), iconSize: [32, 32] }) });
    m.on("click", () => alElegir(c.id));
    if (matchMedia("(hover: hover)").matches) m.bindTooltip(`<b>${esc(c.t)}</b><br>${esc(c.f)}`, { direction: "top", offset: [0, -16], className: "globo" });
    marcas.set(c.id, m);
  }
  document.getElementById("capas").innerHTML = Object.entries(CAPAS).map(([k, c]) => `<label><input type="radio" name="capa" value="${k}"${k === cuaderno.fondo ? " checked" : ""}> ${c[0]}</label>`).join("")
    + `<label class="tog aspecto"><input type="checkbox" name="tema"${cuaderno.tema === "oscuro" ? " checked" : ""}><i></i>Modo oscuro</label>`;
  document.getElementById("capas").onchange = (e) => {
    if (e.target.name === "tema") { cuaderno.tema = e.target.checked ? "oscuro" : "claro"; ponerTema(); } else { cuaderno.fondo = e.target.value; ponerCapa(e.target.value); }
    guardar();
  };
  // Fondo vectorial propio: siempre está, aunque no haya conexión con los servidores de mapas
  fetch("/data/provincias.json").then((r) => r.json()).then((g) => {
    provincias = L.geoJSON(g, { pane: "fondo", interactive: false, style: { className: "prov", weight: 1, fillOpacity: 1 } }).addTo(mapa);
  }).catch(() => {});
}
function ponerCapa(k) {
  const c = CAPAS[k] || CAPAS.auto;
  if (capa) mapa.removeLayer(capa);
  capa = L.tileLayer(c[1], { attribution: c[2], className: c[3], minZoom: c[3] ? 8 : 4, maxZoom: 18 }).addTo(mapa);
}
export function pintar(lista) {
  grupo.clearLayers();
  grupo.addLayers(lista.map((c) => marcas.get(c.id)));
  if (elegido) resaltar(elegido);
}
/** Dibuja líneas y puntos con nombre: recorridos de un caso o paradas de una ruta. */
export function trazar({ l = [], m = [] }, paradas = false) {
  extra.clearLayers();
  for (const x of l) L.polyline(x.p, { className: `traza ${x.c || "cian"}`, weight: 3, dashArray: "2 9", lineCap: "round" }).bindTooltip(esc(x.n)).addTo(extra);
  m.forEach((p, n) => L.marker([p[0], p[1]], { interactive: paradas, zIndexOffset: 800, icon: L.divIcon({ className: "parada", html: paradas ? `<i>${n + 1}</i>` : `<i class="pt"></i><span>${esc(p[2])}</span>`, iconSize: [26, 26] }) })
    .on("click", () => { if (paradas) location.hash = `#/caso/${p[3]}`; }).addTo(extra));
  const pts = [...l.flatMap((x) => x.p), ...m.map((p) => [p[0], p[1]])];
  if (pts.length) encuadrar(pts, 15);
}
export const borrarTrazo = () => extra?.clearLayers();
let aro;
export function resaltar(id) {
  elegido = id; aro?.remove(); aro = null;
  const c = id && porId.get(id);
  if (c) aro = L.marker([c.lat, c.lon], { interactive: false, zIndexOffset: 900, icon: L.divIcon({ className: "aro", iconSize: [58, 58] }) }).addTo(mapa);
}
export function irA(id) {
  const c = porId.get(id); resaltar(id);
  encuadrar([[c.lat, c.lon]], Math.max(mapa.getZoom(), c.pr === "e" ? 11 : 9));
}
/** Pide la posición una sola vez. Devuelve {lat, lon} o null si no se concede. */
export function posicion() {
  return new Promise((ok) => {
    if (!navigator.geolocation) { aviso("Este navegador no da la ubicación."); return ok(null); }
    navigator.geolocation.getCurrentPosition((p) => {
      const o = { lat: p.coords.latitude, lon: p.coords.longitude };
      yo?.remove(); yo = L.marker([o.lat, o.lon], { icon: L.divIcon({ className: "yo", iconSize: [18, 18] }), title: "Tu posición" }).addTo(mapa);
      ok(o);
    }, () => { aviso("No se ha podido obtener tu ubicación. Revisa el permiso del navegador."); ok(null); }, { timeout: 12000, maximumAge: 6e4 });
  });
}
/** Modo «señala en el mapa» para el juego. Oculta los casos y devuelve el punto tocado. */
let alTocar;
export function pedirPunto(f) {
  if (alTocar) mapa.off("click", alTocar);
  alTocar = f ? (e) => f({ lat: e.latlng.lat, lon: e.latlng.lng }) : null;
  document.body.classList.toggle("apuntando", !!f);
  if (f) { mapa.removeLayer(grupo); resaltar(null); mapa.on("click", alTocar); } else if (!mapa.hasLayer(grupo)) mapa.addLayer(grupo);
}
