// Capa de localidades: núcleos de población que recoge la obra de referencia del atlas (textos.js)
// y que aún no tienen ninguna ficha. Apagada por defecto; los datos
// (data/localidades.json) se cargan solo al encenderla. No son elementos del atlas ni cuentan en las estadísticas.
import { esc } from "./data.js";
import { mapa } from "./mapa.js";
import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";
import { localidades } from "../atlas/textos.js";

let capa = null, datos = null, lienzo = null, cargando = null;

export async function cargarLocalidades() {
  if (!datos) datos = await (cargando ||= fetch("data/localidades.json").then((r) => r.json()));
  return datos;
}

// A zoom bajo, punto más pequeño para que 2.588 localidades no saturen el mapa
const radio = () => (mapa.getZoom() <= 5 ? 2 : mapa.getZoom() <= 6 ? 2.5 : mapa.getZoom() <= 8 ? 3.5 : 4.5);
const grosor = () => (mapa.getZoom() <= 6 ? 1.2 : 2);

function crear(d) {
  // Panel propio por debajo de las rutas y los marcadores: el lienzo no tapa sus toques
  if (!mapa.getPane("localidades")) mapa.createPane("localidades").style.zIndex = 390;
  // El lienzo se queda siempre en el mapa (vacío con la capa apagada) y sigue cada movimiento:
  // quitarlo y volver a ponerlo dejaba los puntos sin pintar hasta el siguiente movimiento del mapa.
  lienzo = L.canvas({ padding: 0.3, pane: "localidades" }).addTo(mapa);
  capa = L.layerGroup(d.l.map(([n, p, la, lo, u]) =>
    L.circleMarker([la, lo], { renderer: lienzo, radius: radio(), weight: grosor(), color: "#6d28d9", fillColor: "#ffffff", fillOpacity: 0.6, opacity: 0.95, className: "loc-enc" })
      .bindPopup(() => ficha(n, d.prov[p], u), { className: "popup-loc", maxWidth: 260, autoPanPaddingTopLeft: window.innerWidth >= 900 ? [528, 90] : [20, 90] })));
  mapa.on("zoomend", () => {
    if (!mapa.hasLayer(capa)) return;
    const r = radio(), w = grosor();
    capa.eachLayer((m) => { if (m.options.radius !== r) m.setRadius(r); if (m.options.weight !== w) m.setStyle({ weight: w }); });
  });
}

async function ver(si, casilla) {
  if (!si) { if (capa) mapa.removeLayer(capa); return; }
  if (!capa) {
    const etiqueta = casilla.parentElement.querySelector(".estado-loc");
    etiqueta.textContent = "Cargando localidades…";
    try { crear(await cargarLocalidades()); }
    catch { etiqueta.textContent = "No se pudieron cargar"; casilla.checked = false; return; }
    etiqueta.textContent = "";
    if (!casilla.checked) return;   // se apagó mientras se cargaba
  }
  const r = radio(), w = grosor();
  capa.eachLayer((m) => { if (m.options.radius !== r) m.setRadius(r); if (m.options.weight !== w) m.setStyle({ weight: w }); });
  capa.addTo(mapa);
}

function ficha(nombre, prov, u) {
  const url = /^https?:/.test(u) ? u : localidades.base + u;
  return `<div class="ficha-loc"><b>${esc(nombre)}</b><br><small>${esc(prov)}</small>
    <p>${localidades.que}</p>
    <p class="aviso-loc">Ubicación aproximada del núcleo de población; el ${ATLAS.uno} concreto no está identificado ni tiene foto.</p>
    <a href="${esc(url)}" target="_blank" rel="noopener">${localidades.enlace} ↗</a></div>`;
}

export function iniciarLocalidades() {
  const c = document.getElementById("c-localidades");
  // Si se marcó antes de que arrancara la aplicación, se respeta
  c.checked = c.checked || usuario.leer("localidades", false);
  if (c.checked) usuario.guardar("localidades", true);
  c.onchange = () => { usuario.guardar("localidades", c.checked); ver(c.checked, c); };
  if (c.checked) ver(true, c);
}
