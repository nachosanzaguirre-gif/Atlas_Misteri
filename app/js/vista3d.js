// Vista 3D con relieve: MapLibre GL (BSD-3, lib/maplibre) con el modelo digital de elevaciones del IGN
// (teselas raster-dem, codificación Mapbox, 512 px) y el mapa base u ortofoto del IGN encima.
// MapLibre (~1 MB) solo se carga la primera vez que se abre la vista.
/* global maplibregl */
import { estado, emit, on } from "./store.js";
import { esc } from "./data.js";
import { aviso } from "./ui.js";
import { mapa as mapa2d, URL_TESELA_IGN, limitesAtlas } from "./mapa.js";
import { rutasGeo } from "./rutasmapa.js";

const ATR = '© <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional de España</a> (MDT y mapa base, CC BY 4.0) · <a href="https://maplibre.org" target="_blank" rel="noopener">MapLibre</a>';
const DEM = "https://xyz-mdt.idee.es/1.0.0/raster-dem/{z}/{x}/{y}.png";
const PNOA = URL_TESELA_IGN.replace("ign-base", "pnoa-ma").replace("IGNBaseTodo", "OI.OrthoimageCoverage");
let cargando = null, m = null;

/** Carga MapLibre (script y estilos) una sola vez. */
function cargarLib() {
  if (window.maplibregl) return Promise.resolve();
  if (cargando) return cargando;
  cargando = new Promise((ok, mal) => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "lib/maplibre/maplibre-gl.css"; document.head.appendChild(css);
    const s = document.createElement("script"); s.src = "lib/maplibre/maplibre-gl.js"; s.onload = ok; s.onerror = () => { cargando = null; mal(new Error("sin MapLibre")); };
    document.head.appendChild(s);
  });
  return cargando;
}

/** ¿Puede este navegador dibujar en 3D? */
function hayWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

export function iniciarVista3d() {
  on("accion", (a) => { if (a === "vista3d") abrir(estado.seleccion); });
  // Vista inicial (casa o tecla H): toda España, sin inclinación ni giro
  on("vistaInicial", () => { if (m) m.fitBounds(limitesAtlas(), { padding: 40, pitch: 0, bearing: 0, duration: 1000 }); });
  on("fichaPintada", ({ i, cont }) => {
    cont.parentElement.querySelector(".ficha-3d")?.remove();
    const b = document.createElement("button");
    b.className = "btn chico plano ficha-3d"; b.type = "button"; b.textContent = "⛰ Ver en 3D";
    b.onclick = () => abrir(i);
    cont.before(b);
  });
}

function puntos() {
  const E = estado.datos.elementos;
  return { type: "FeatureCollection", features: estado.filtrados.map((i) => ({ type: "Feature", id: i, properties: { i, c: E[i]._hex }, geometry: { type: "Point", coordinates: [E[i].lo, E[i].la] } })) };
}

async function abrir(sel) {
  if (!hayWebGL()) { aviso("Este dispositivo no puede mostrar mapas en 3D"); return; }
  cerrar();
  const d = document.createElement("div");
  d.id = "v3d"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Vista 3D con relieve");
  d.innerHTML = `<div id="v3d-mapa"></div>
    <div class="v3d-ctl"><b>⛰ Vista 3D</b>
      <div class="segmentos" data-k="base"><button data-v="ign" class="on">Mapa</button><button data-v="pnoa">Ortofoto</button></div>
      <label class="nota-peq">Relieve ×<input type="range" min="1" max="3" step="0.25" value="1.5" data-k="exag" aria-label="Exageración del relieve"><span class="num" data-v="exag">1,5</span></label>
      <button class="btn chico plano" data-a="inicio" title="Vista inicial (tecla H)" aria-label="Vista inicial">⌂ Inicio</button>
      <button class="btn chico plano" data-a="cerrar" aria-label="Cerrar la vista 3D">✕ Cerrar</button></div>
    <p class="v3d-ayuda nota-peq">Arrastra con dos dedos (o con el botón derecho) para inclinar y girar.</p>
    <div class="v3d-carga">Cargando el relieve…</div>`;
  document.body.appendChild(d);
  const esc_ = (ev) => { if (ev.key === "Escape") cerrar(); };
  document.addEventListener("keydown", esc_); d._esc = esc_;
  try { await cargarLib(); } catch { d.querySelector(".v3d-carga").textContent = "No se pudo cargar el visor 3D."; return; }
  if (!document.getElementById("v3d")) return;
  const E = estado.datos.elementos;
  const rutas3d = rutasGeo();
  const c = sel !== null && sel !== undefined ? [E[sel].lo, E[sel].la] : [mapa2d.getCenter().lng, mapa2d.getCenter().lat];
  m = new maplibregl.Map({
    container: "v3d-mapa",
    center: c, zoom: sel !== null && sel !== undefined ? 13 : Math.max(7, mapa2d.getZoom()), pitch: 65, bearing: -20, maxPitch: 80,
    attributionControl: { compact: true, customAttribution: ATR },
    style: {
      version: 8,
      sources: {
        ign: { type: "raster", tiles: [URL_TESELA_IGN], tileSize: 256, maxzoom: 18 },
        pnoa: { type: "raster", tiles: [PNOA], tileSize: 256, maxzoom: 19 },
        dem: { type: "raster-dem", tiles: [DEM], tileSize: 512, maxzoom: 14, encoding: "mapbox" },
        sombra: { type: "raster-dem", tiles: [DEM], tileSize: 512, maxzoom: 14, encoding: "mapbox" },
        pts: { type: "geojson", data: puntos() },
        rutas: { type: "geojson", data: rutas3d.lineas },
      },
      layers: [
        { id: "ign", type: "raster", source: "ign" },
        { id: "pnoa", type: "raster", source: "pnoa", layout: { visibility: "none" } },
        { id: "sombra", type: "hillshade", source: "sombra", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#1e293b" } },
        // Rutas: borde blanco (resalta sobre mapa y ortofoto) y línea del color de cada ruta
        { id: "rutas-borde", type: "line", source: "rutas", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": ["+", ["get", "ancho"], 4], "line-opacity": ["*", 0.9, ["get", "op"]] } },
        { id: "rutas", type: "line", source: "rutas", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["get", "ancho"], "line-opacity": ["get", "op"] } },
        { id: "pts-halo", type: "circle", source: "pts", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 3, 14, 9], "circle-color": "#fff", "circle-opacity": 0.9, "circle-pitch-alignment": "viewport" } },
        { id: "pts", type: "circle", source: "pts", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 2, 14, 7], "circle-color": ["get", "c"], "circle-pitch-alignment": "viewport" } },
      ],
      terrain: { source: "dem", exaggeration: 1.5 },
      sky: { "sky-color": "#0b1120", "horizon-color": "#38bdf8", "fog-color": "#94a3b8", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.4, "fog-ground-blend": 0.3 },
    },
  });
  m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  if (navigator.webdriver) window.__m3d = m;   // solo para las pruebas automáticas
  m.once("idle", () => d.querySelector(".v3d-carga")?.remove());
  m.on("load", () => { d.dataset.listo = "1"; });
  m.once("style.load", () => rutasExtras(m, rutas3d));
  m.once("style.load", () => { d.dataset.estilo = "1"; });
  m.on("error", (ev) => { if (/raster-dem|xyz-mdt/.test(ev?.error?.message || "")) d.querySelector(".v3d-carga")?.replaceChildren("Sin relieve: el servicio del IGN no responde."); });
  m.on("mouseenter", "pts", () => { m.getCanvas().style.cursor = "pointer"; });
  m.on("mouseleave", "pts", () => { m.getCanvas().style.cursor = ""; });
  m.on("click", "pts", (ev) => {
    const i = ev.features[0].properties.i, e = E[i];
    new maplibregl.Popup({ closeButton: true, offset: 8 }).setLngLat([e.lo, e.la])
      .setHTML(`<b>${esc(e.n)}</b><br><button class="btn chico" data-ver="${i}">Ver la ficha</button>`).addTo(m);
  });
  d.addEventListener("click", (ev) => {
    const ver = ev.target.closest("[data-ver]");
    if (ver) { const i = +ver.dataset.ver; cerrar(); emit("seleccion", { i, origen: "3d" }); return; }
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "cerrar") cerrar();
    if (a === "inicio") emit("vistaInicial");
    const b = ev.target.closest('[data-k="base"] [data-v]');
    if (b && m) {
      m.setLayoutProperty("ign", "visibility", b.dataset.v === "ign" ? "visible" : "none");
      m.setLayoutProperty("pnoa", "visibility", b.dataset.v === "pnoa" ? "visible" : "none");
      d.querySelectorAll('[data-k="base"] button').forEach((x) => x.classList.toggle("on", x === b));
    }
  });
  d.querySelector('[data-k="exag"]').oninput = (ev) => {
    const x = +ev.target.value; m?.setTerrain({ source: "dem", exaggeration: x });
    d.querySelector('[data-v="exag"]').textContent = x.toLocaleString("es");
  };
}

/** Flechas de dirección (icono propio, sin tipografías externas), paradas numeradas y nombre al pasar por la ruta. */
function rutasExtras(m, r) {
  if (!r.lineas.features.length) return;
  const t = 24, cv = document.createElement("canvas"); cv.width = cv.height = t;
  const x = cv.getContext("2d");
  x.beginPath(); x.moveTo(5, 4); x.lineTo(20, 12); x.lineTo(5, 20); x.lineTo(9, 12); x.closePath();
  x.fillStyle = "#ffffff"; x.strokeStyle = "#0b1120"; x.lineWidth = 2; x.lineJoin = "round"; x.fill(); x.stroke();
  m.addImage("flecha-ruta", x.getImageData(0, 0, t, t), { pixelRatio: 2 });
  m.addLayer({ id: "rutas-flechas", type: "symbol", source: "rutas", layout: { "symbol-placement": "line", "symbol-spacing": 90, "icon-image": "flecha-ruta",
    "icon-allow-overlap": true, "icon-rotation-alignment": "map" }, paint: { "icon-opacity": ["get", "op"] } });
  // Paradas: iconos dibujados en canvas (círculo del color de la ruta con su número) en una capa de símbolos,
  // que MapLibre coloca sobre el relieve (los marcadores HTML flotarían a la altura del mar)
  const feats = r.paradas.map((p, k) => {
    const id = `parada-${k}`, d2 = p.tipo ? 34 : 28, px = d2 * 2, c2 = document.createElement("canvas");
    c2.width = c2.height = px; const g = c2.getContext("2d"), rr = px / 2;
    if (p.tipo) { g.beginPath(); g.arc(rr, rr, rr - 1, 0, 7); g.fillStyle = p.tipo === "inicio" ? "#16a34a" : "#0b1120"; g.fill(); }
    g.beginPath(); g.arc(rr, rr, p.tipo ? rr - 7 : rr - 2, 0, 7); g.fillStyle = "#ffffff"; g.fill();
    g.beginPath(); g.arc(rr, rr, p.tipo ? rr - 12 : rr - 7, 0, 7); g.fillStyle = p.color; g.fill();
    g.fillStyle = "#04111d"; g.font = `700 ${p.tipo ? 26 : 24}px ui-monospace, Consolas, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(p.n), rr, rr + 1);
    m.addImage(id, g.getImageData(0, 0, px, px), { pixelRatio: 2 });
    return { type: "Feature", properties: { img: id, i: p.i ?? -1, orden: -k }, geometry: { type: "Point", coordinates: [p.lo, p.la] } };
  });
  m.addSource("paradas", { type: "geojson", data: { type: "FeatureCollection", features: feats } });
  m.addLayer({ id: "paradas", type: "symbol", source: "paradas", layout: { "icon-image": ["get", "img"], "icon-allow-overlap": true,
    "symbol-sort-key": ["get", "orden"], "icon-pitch-alignment": "viewport" } });
  m.on("click", "paradas", (ev) => { const i = ev.features[0].properties.i; if (i >= 0) { cerrar(); emit("seleccion", { i, origen: "3d" }); } });
  m.on("mouseenter", "paradas", () => { m.getCanvas().style.cursor = "pointer"; });
  const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "tip-ruta" });
  m.on("mousemove", "rutas", (ev) => { const f = ev.features[0].properties; m.getCanvas().style.cursor = "pointer";
    pop.setLngLat(ev.lngLat).setHTML(`<b>${esc(f.nombre)}</b>${f.km ? ` · ${f.km} km` : ""}`).addTo(m); });
  m.on("mouseleave", "rutas", () => { m.getCanvas().style.cursor = ""; pop.remove(); });
  m.on("click", "rutas", (ev) => { const f = ev.features[0].properties; pop.setLngLat(ev.lngLat).setHTML(`<b>${esc(f.nombre)}</b>${f.km ? ` · ${f.km} km` : ""}`).addTo(m); });
}

export function cerrar() {
  const d = document.getElementById("v3d");
  if (d?._esc) document.removeEventListener("keydown", d._esc);
  if (m) { m.remove(); m = null; }
  d?.remove();
}
