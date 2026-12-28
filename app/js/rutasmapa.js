// Dibujo de las rutas en el mapa: línea gruesa con borde, un color por ruta (paleta apta para daltónicos),
// flechas de dirección, paradas numeradas con inicio y fin, resalte al pasar el ratón o tocar, leyenda de
// las rutas visibles con casillas y la misma información para la vista 3D.
// Acceso desde el mapa: «Ver todas en el mapa» en Rutas, o la casilla de Capas (todas a la vez), tocar una línea la elige (zona de toque ancha en el móvil,
// menú si hay varias en el mismo sitio) y abre su tarjeta; Esc o tocar fuera la deselecciona.
/* global L */
import { estado, emit, on } from "./store.js";
import { esc } from "./data.js";
import { marcar } from "./db.js";
import { ATLAS } from "../atlas/atlas.js";
import { mapa, capaActual } from "./mapa.js";
import { elementosRuta, distancia, tramosMaps } from "./rutas.js";
import { fijar, claveRuta } from "./filtros.js";
import { gpx } from "./exportar.js";
import { qrSVG, enlace, imprimirCuaderno } from "./imprimir.js";

// 12 colores bien distinguibles también con daltonismo (paletas «bright» y «vibrant» de Paul Tol, más dos tonos de apoyo)
export const PALETA = ["#4477AA", "#EE6677", "#228833", "#CCBB44", "#66CCEE", "#AA3377", "#EE7733", "#0077BB", "#33BBEE", "#EE3377", "#CC3311", "#009988"];
const COLOR_PROPIA = "#22c55e";
const ancho = () => (window.innerWidth < 900 ? 6 : 5);
/** Anchura de la zona de toque invisible: más que la línea, para acertar con el dedo. */
const anchoToque = () => (matchMedia("(pointer: coarse)").matches || window.innerWidth < 900 ? 22 : 14);
/** Las rutas de fondo («Todas») adelgazan al alejarse, para no tapar el mapa cuando hay muchas. */
const escalaZoom = () => Math.min(1, Math.max(0.45, (mapa.getZoom() - 5) / 5));
/** Borde de la línea: claro sobre la ortofoto (oscura) y oscuro sobre los mapas (claros). */
export const colorBorde = (base = capaActual()) => (base === "pnoa" ? "#ffffff" : "#0b1120");

let colores = new Map();                 // zona -> color
let sel = null, todas = false;           // ruta elegida y «Todas las rutas»
const ocultas = new Set();               // rutas desmarcadas en la leyenda
let capaTodas = null, capaSel = null, capaPropia = null;
const trazos = [];                       // trazos vivos (para rehacer flechas y bordes)

/** Asigna colores de forma que las rutas cercanas no se repitan (coloreado voraz por cercanía de centros). */
function asignarColores() {
  const R = estado.datos.rutas;
  const c = R.map((r) => { let la = 0, lo = 0; for (const [a, b] of r.g) { la += a; lo += b; } return [la / r.g.length, lo / r.g.length]; });
  const orden = R.map((_, k) => k).sort((a, b) => R[b].g.length - R[a].g.length);
  const usado = new Map();
  for (const k of orden) {
    const vecinos = new Set();
    for (const [j, col] of usado) if (Math.hypot(c[k][0] - c[j][0], (c[k][1] - c[j][1]) * 0.75) < 1.2) vecinos.add(col);
    const libre = PALETA.find((p) => !vecinos.has(p)) || PALETA[k % PALETA.length];
    usado.set(k, libre); colores.set(R[k].z, libre);
  }
}
export const colorRuta = (z) => colores.get(z) || PALETA[0];
export const estadoRutas = () => ({ sel, todas, ocultas });

export function iniciarRutasMapa() {
  asignarColores();
  on("rutaElegida", (z) => { sel = z ?? null; document.body.classList.toggle("ruta-seleccionada", sel !== null); repintar(); tarjeta(sel); if (sel !== null) { document.getElementById("leyenda-rutas")?.classList.add("plegada"); encuadrarRuta(sel); } });
  on("capaBase", () => { for (const t of trazos) t.restilar(); });
  mapa.on("zoomend", () => { for (const t of trazos) t.restilar(); });
  mapa.on("moveend", () => { for (const t of trazos) t.flechas(); pintarLeyenda(); });
  window.addEventListener("resize", () => { for (const t of trazos) t.restilar(); });
  const c = document.getElementById("c-rutas");
  c.onchange = () => ponerTodas(c.checked);
  // «Ver todas en el mapa», en la capa Rutas: todas a la vez y la leyenda abierta
  on("todasLasRutas", () => ponerTodas(true, true));
  // Tocar fuera de una ruta o pulsar Esc: deseleccionar
  mapa.on("click", () => { if (sel !== null) deseleccionar(); else mapa.closePopup(); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || sel === null || ev.defaultPrevented) return;
    if (document.querySelector('[role="dialog"]:not(.oculto):not([hidden]), .capa, #v3d, #pase.abierto')) return;
    deseleccionar();
  });
}

/** Muestra u oculta todas las rutas (capa Rutas, casilla de Capas). */
function ponerTodas(ver, abrirLeyenda = false) {
  todas = ver;
  document.getElementById("c-rutas").checked = ver;
  repintar();
  if (ver && abrirLeyenda) document.getElementById("leyenda-rutas")?.classList.remove("plegada");
}

/** Elige una ruta desde el mapa o la leyenda. */
function seleccionar(z) {
  mapa.closePopup();
  if (window.innerWidth < 900) document.getElementById("leyenda-rutas")?.classList.add("plegada");   // en el móvil, que no tape la ruta
  emit("elegirRuta", z);
}

/** Quita la ruta elegida y su filtro. */
export function deseleccionar() {
  mapa.closePopup();
  fijar({ z: "" });
  emit("rutaElegida", null);
}

/** Toque o clic sobre una línea: si hay varias rutas en ese punto, menú para elegir. */
function pulsarEn(latlng) {
  const p = mapa.latLngToLayerPoint(latlng), tol = anchoToque() / 2 + 3, vistas = new Map();
  for (const t of trazos) {
    if (t.o.z === undefined || vistas.has(t.o.z)) continue;
    const P = t.puntos.map((q) => mapa.latLngToLayerPoint(q));
    for (let k = 1; k < P.length; k++) if (L.LineUtil.pointToSegmentDistance(p, P[k - 1], P[k]) <= tol) { vistas.set(t.o.z, t.o); break; }
  }
  const lista = [...vistas.values()];
  if (lista.length <= 1) { if (lista[0]) seleccionar(lista[0].z); return; }
  const div = document.createElement("div");
  div.className = "menu-rutas";
  div.innerHTML = `<b>Varias rutas aquí</b>` + lista.map((o) =>
    `<button data-z="${o.z}"><i style="background:${o.color}"></i>${esc(o.nombre)} <span class="num">${Math.round(o.km || 0)} km</span></button>`).join("");
  div.onclick = (ev) => { const b = ev.target.closest("[data-z]"); if (b) seleccionar(+b.dataset.z); };
  L.popup({ className: "popup-rutas", closeButton: true, autoPanPadding: [20, 80] }).setLatLng(latlng).setContent(div).openOn(mapa);
}

// ---------- tarjeta de la ruta elegida ----------
function tarjeta(z) {
  document.getElementById("tarjeta-ruta")?.remove();
  if (z === null || z === undefined) return;
  const r = estado.datos.rutas.find((x) => x.z === z); if (!r) return;
  const E = estado.datos.elementos, idx = elementosRuta(z), conFoto = idx.filter((i) => !E[i].sf).length;
  const km = r.km || distancia(idx);
  const d = document.createElement("section");
  d.id = "tarjeta-ruta"; d.setAttribute("aria-label", "Ruta elegida");
  d.dataset.estado = "compacta";
  d.innerHTML = `<div class="tr-asidera" aria-hidden="true"></div><div class="tr-cab"><i style="background:${colorRuta(z)}"></i><div><h3>${esc(r.n)}</h3>
      <p class="num">${r.dias ? esc(r.dias) + " · " : ""}${Math.round(km)} km · ${idx.length} paradas${ATLAS.detalle ? "" : ` · ${conFoto} con foto`}</p></div>
      <button class="btn chico plano" data-a="expandir" aria-expanded="false" aria-label="Mostrar paradas y opciones" title="Ampliar ruta">⌃</button>
      <button class="btn chico plano" data-a="cerrar" aria-label="Quitar la ruta (Esc)" title="Quitar la ruta (Esc)">✕</button></div>
    <div class="tr-acc">
      <button class="btn chico" data-a="paradas" aria-expanded="false">Ver paradas</button>
      <button class="btn chico" data-a="pase"${conFoto ? "" : " disabled"}>▶ Pase de fotos</button>
      <button class="btn chico plano" data-a="gpx">GPX</button>
      ${idx.length > 1 ? tramosMaps(idx).map((u, k, t) => `<a class="btn chico plano" href="${esc(u)}" target="_blank" rel="noopener">Google Maps${t.length > 1 ? ` ${k + 1}/${t.length}` : ""}</a>`).join("") : ""}
      <button class="btn chico plano" data-a="cuaderno">Cuaderno</button></div>
    <ol class="tr-paradas" hidden>${idx.map((i, k) => `<li><button class="enlace" data-i="${i}"><span class="parada-num${k === 0 ? " inicio" : k === idx.length - 1 ? " final" : ""}" style="background:${colorRuta(z)}">${k + 1}</span>${esc(E[i].n)}${E[i].pc && E[i].pc !== "e" ? " <small>(punto aproximado)</small>" : ""}</button>${ATLAS.detalle ? `<label class="hecho"><input type="checkbox" data-visto="${esc(E[i].i)}"${estado.marcas?.get(E[i].i)?.visto ? " checked" : ""}> Estuve aquí</label>` : ""}</li>`).join("")}</ol>
    ${r.txt ? `<p class="tr-nota">${esc(r.txt)}</p>` : ""}${ATLAS.notaRutas ? `<p class="tr-nota">${esc(ATLAS.notaRutas)}</p>` : ""}`;
  d.onchange = (ev) => { const id = ev.target.dataset.visto; if (id) marcar(id, "visto", ev.target.checked); };
  d.onclick = (ev) => {
    const ir = ev.target.closest("[data-i]");
    if (ir) { emit("seleccion", { i: +ir.dataset.i, origen: "ruta" }); return; }
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "cerrar") deseleccionar();
    else if (a === "expandir") { const expandida = d.dataset.estado !== "ampliada"; d.dataset.estado = expandida ? "ampliada" : "compacta"; const b = d.querySelector("[data-a=expandir]"); b.setAttribute("aria-expanded", String(expandida)); b.setAttribute("aria-label", expandida ? "Reducir tarjeta de ruta" : "Mostrar paradas y opciones"); b.textContent = expandida ? "⌄" : "⌃"; }
    else if (a === "paradas") { const ol = d.querySelector(".tr-paradas"); ol.hidden = !ol.hidden; d.dataset.estado = ol.hidden ? "compacta" : "ampliada"; ev.target.setAttribute("aria-expanded", String(!ol.hidden)); ev.target.textContent = ol.hidden ? "Ver paradas" : "Ocultar paradas"; }
    else if (a === "pase") emit("pase", { lista: idx });
    else if (a === "gpx") gpx(idx, r.n, true);
    else if (a === "cuaderno") imprimirCuaderno(r.n, idx, `<div class="imp-qr">${qrSVG(enlace("z=" + claveRuta(z)), 3)}<small>Ruta en la aplicación</small></div>`);
  };
  L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
  document.body.appendChild(d);
}

// ---------- un trazo: borde + línea + flechas + paradas ----------
/**
 * Dibuja una línea de ruta. opciones: color, nombre, km, paradas ([lat, lon] en orden), atenuada, z (zona, para el clic).
 * Devuelve un L.LayerGroup con métodos restilar() y flechas().
 */
export function trazo(puntos, o) {
  const g = L.layerGroup();
  const borde = L.polyline(puntos, { interactive: false, lineCap: "round", lineJoin: "round" });
  const linea = L.polyline(puntos, { interactive: false, lineCap: "round", lineJoin: "round" });
  // Zona de toque: línea invisible más ancha que la visible (la que recibe el ratón y el dedo)
  const toque = L.polyline(puntos, { color: "#000", opacity: 0, weight: anchoToque(), lineCap: "round", lineJoin: "round", bubblingMouseEvents: false, className: "toque-ruta" });
  const flechas = L.layerGroup();
  g.addLayer(borde).addLayer(linea).addLayer(toque).addLayer(flechas);
  g.o = o; g.puntos = puntos;
  let grueso = false;
  g.restilar = () => {
    const w = (o.fondo ? ancho() * escalaZoom() : ancho()) + (grueso ? 3 : 0), op = o.atenuada && !grueso ? 0.35 : 1;
    borde.setStyle({ color: colorBorde(), weight: w + (o.fondo && !grueso ? 2.5 : 4), opacity: op * 0.9 });
    linea.setStyle({ color: o.color, weight: w, opacity: op });
    toque.setStyle({ weight: Math.max(anchoToque(), w + 6) });
    g.flechas();
  };
  g.flechas = () => {
    flechas.clearLayers();
    if (!mapa.hasLayer(g)) return;
    const z = mapa.getZoom();
    if (!o.siempreFlechas && z < 8) return;
    const vista = mapa.getBounds().pad(0.2);
    if (!vista.intersects(linea.getBounds())) return;
    const paso = 110;                        // píxeles entre flechas
    const P = puntos.map((p) => mapa.latLngToLayerPoint(p));
    let resto = paso / 2, n = 0;
    for (let k = 1; k < P.length && n < 60; k++) {
      const a = P[k - 1], b = P[k], d = a.distanceTo(b);
      if (d < 1) continue;
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      for (let t = resto; t < d && n < 60; t += paso) {
        const ll = mapa.layerPointToLatLng(L.point(a.x + ((b.x - a.x) * t) / d, a.y + ((b.y - a.y) * t) / d));
        if (vista.contains(ll)) {
          flechas.addLayer(L.marker(ll, { interactive: false, keyboard: false, zIndexOffset: 500,
            icon: L.divIcon({ className: "flecha-ruta", iconSize: [16, 16],
              html: `<svg viewBox="0 0 16 16" style="transform:rotate(${ang.toFixed(0)}deg)${o.atenuada && !grueso ? ";opacity:.35" : ""}"><path d="M3 3 13 8 3 13 6 8z" fill="${o.color}" stroke="${colorBorde()}" stroke-width="1.5" stroke-linejoin="round"/></svg>` }) }));
          n++;
        }
      }
      resto = (resto - d) % paso; if (resto < 0) resto += paso;
    }
  };
  // Resalte al pasar el ratón o tocar, con nombre y kilómetros
  const etiqueta = `<b>${esc(o.nombre || "Ruta")}</b>${o.km ? ` · <span class="num">${Math.round(o.km)} km</span>` : ""}${o.paradas ? ` · ${o.paradas.length} paradas` : ""}`;
  toque.bindTooltip(etiqueta, { sticky: true, className: "tip tip-ruta", direction: "top", offset: [0, -10] });
  toque.on("mouseover", () => { grueso = true; g.restilar(); });   // sin bringToFront: reordenar el SVG bajo el puntero anula el clic
  toque.on("mouseout", () => { grueso = false; g.restilar(); });
  toque.on("click", (ev) => {
    L.DomEvent.stop(ev);
    if (o.z !== undefined) pulsarEn(ev.latlng);            // rutas del atlas: elegir (o menú si se cruzan)
    else { grueso = !grueso; g.restilar(); toque.openTooltip(ev.latlng); }   // ruta propia: solo resaltar
  });
  // Paradas numeradas, con inicio y fin
  if (o.paradas?.length) {
    const ult = o.paradas.length - 1;
    o.paradas.forEach((p, k) => {
      const extra = k === 0 ? '<span class="parada-tag">Inicio</span>' : k === ult && ult > 0 ? '<span class="parada-tag fin">Fin</span>' : "";
      g.addLayer(L.marker(p, { interactive: !!o.alPulsarParada, keyboard: false, zIndexOffset: 950 - k,
        icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
          html: `<div class="parada-num${k === 0 ? " inicio" : k === ult && ult > 0 ? " final" : ""}" style="background:${o.color};border-color:${colorBorde() === "#ffffff" ? "#fff" : "#fff"}">${k + 1}</div>${extra}` }) })
        .on("click", () => o.alPulsarParada?.(k)));
    });
  }
  g.on("add", () => { trazos.push(g); setTimeout(() => g.restilar(), 0); });
  g.on("remove", () => { const k = trazos.indexOf(g); if (k >= 0) trazos.splice(k, 1); });
  g.restilar();
  return g;
}

// ---------- rutas del atlas ----------
function repintar() {
  if (capaTodas) { mapa.removeLayer(capaTodas); capaTodas = null; }
  if (capaSel) { mapa.removeLayer(capaSel); capaSel = null; }
  const R = estado.datos.rutas, E = estado.datos.elementos;
  if (todas) {
    capaTodas = L.layerGroup(R.filter((r) => r.z !== sel && !ocultas.has(r.z)).map((r) =>
      trazo(r.g, { color: colorRuta(r.z), nombre: r.n, km: r.km, z: r.z, atenuada: sel !== null, fondo: true }))).addTo(mapa);
  }
  if (sel !== null) {
    const r = R.find((x) => x.z === sel);
    if (r) {
      const idx = elementosRuta(sel);
      capaSel = trazo(r.g, { color: colorRuta(sel), nombre: r.n, km: r.km, z: sel, siempreFlechas: true,
        paradas: idx.map((i) => [E[i].la, E[i].lo]), alPulsarParada: (k) => emit("seleccion", { i: idx[k], origen: "mapa" }) }).addTo(mapa);
    }
  }
  pintarLeyenda();
  emit("rutasMapa", { sel, todas, ocultas });
}

function encuadrarRuta(z) {
  const r = estado.datos.rutas.find((x) => x.z === z); if (!r) return;
  // deja sitio a la tarjeta de la ruta (abajo) y al panel lateral o inferior
  mapa.fitBounds(L.latLngBounds(r.g).pad(0.1), { paddingTopLeft: window.innerWidth >= 900 ? [528, 80] : [20, 70], paddingBottomRight: [window.innerWidth >= 900 ? 60 : 20, window.innerWidth < 900 ? 300 : 170] });
}

// ---------- leyenda de rutas visibles ----------
function pintarLeyenda() {
  let d = document.getElementById("leyenda-rutas");
  if (!todas && sel === null) { d?.remove(); return; }
  if (!d) {
    d = document.createElement("div");
    d.id = "leyenda-rutas"; d.setAttribute("aria-label", "Rutas visibles");
    document.body.appendChild(d);
    if (window.innerWidth < 900) d.classList.add("plegada");   // en el móvil empieza plegada
    d.addEventListener("change", (ev) => {
      const z = +ev.target.dataset.z; if (isNaN(z)) return;
      ev.target.checked ? ocultas.delete(z) : ocultas.add(z); repintar();
    });
    d.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ver]"); if (b) seleccionar(+b.dataset.ver);
      if (ev.target.closest("[data-plegar]")) d.classList.toggle("plegada");
      if (ev.target.closest("[data-quitar]")) deseleccionar();
    });
  }
  const R = estado.datos.rutas, vista = mapa.getBounds();
  const visibles = (todas ? R.filter((r) => vista.intersects(L.latLngBounds(r.g))) : R.filter((r) => r.z === sel))
    .sort((a, b) => (b.z === sel) - (a.z === sel) || a.n.localeCompare(b.n, "es"));
  d.innerHTML = `<div class="lr-cab"><button class="lr-plegar" data-plegar aria-label="Plegar o desplegar">Rutas <span class="num">${visibles.length}</span></button>
      ${sel !== null ? '<button class="btn chico plano" data-quitar title="Dejar de resaltar la ruta">✕</button>' : ""}</div>
    <div class="lr-lista">${visibles.slice(0, 40).map((r) => `<label class="${r.z === sel ? "sel" : ""}">
      ${todas ? `<input type="checkbox" data-z="${r.z}"${ocultas.has(r.z) && r.z !== sel ? "" : " checked"}${r.z === sel ? " disabled" : ""}>` : ""}
      <i style="background:${colorRuta(r.z)}"></i><button class="enlace" data-ver="${r.z}">${esc(r.n)}</button><span class="num">${Math.round(r.km)} km</span></label>`).join("")}
      ${visibles.length > 40 ? `<p class="nota-peq">Y ${visibles.length - 40} más: acerca el mapa.</p>` : ""}
      ${!visibles.length ? '<p class="nota-peq">Ninguna ruta en esta zona.</p>' : ""}</div>`;
}

// ---------- lo mismo para la vista 3D (MapLibre) ----------
/** Líneas visibles (ruta elegida, «todas» y la propia) y paradas, como GeoJSON con su color. */
export function rutasGeo() {
  const R = estado.datos.rutas, E = estado.datos.elementos, lineas = [], paradas = [];
  const linea = (g, color, nombre, km, atenuada) => lineas.push({ type: "Feature", properties: { color, nombre, km: Math.round(km || 0), op: atenuada ? 0.35 : 1, ancho: atenuada ? 4 : 6 },
    geometry: { type: "LineString", coordinates: g.map(([la, lo]) => [lo, la]) } });
  if (todas) for (const r of R) if (r.z !== sel && !ocultas.has(r.z)) linea(r.g, colorRuta(r.z), r.n, r.km, sel !== null);
  if (sel !== null) {
    const r = R.find((x) => x.z === sel);
    if (r) {
      linea(r.g, colorRuta(sel), r.n, r.km, false);
      const idx = elementosRuta(sel);
      idx.forEach((i, k) => paradas.push({ n: k + 1, la: E[i].la, lo: E[i].lo, color: colorRuta(sel), tipo: k === 0 ? "inicio" : k === idx.length - 1 ? "final" : "", i }));
    }
  }
  if (propia) {
    linea(propia.puntos, propia.color, propia.nombre, propia.km, false);
    propia.puntos.forEach(([la, lo], k) => paradas.push({ n: k + 1, la, lo, color: propia.color, tipo: k === 0 ? "inicio" : k === propia.puntos.length - 1 ? "final" : "" }));
  }
  return { lineas: { type: "FeatureCollection", features: lineas }, paradas };
}

// ---------- rutas propias y escapadas ----------
let propia = null;
/** Dibuja (o borra, con null) una línea propia numerada: rutas del usuario y escapadas. */
export function lineaPropia(puntos, { color = COLOR_PROPIA, ajustar = true, nombre = "Mi ruta", km } = {}) {
  if (capaPropia) { mapa.removeLayer(capaPropia); capaPropia = null; }
  propia = puntos?.length ? { puntos, color, nombre, km } : null;
  if (!puntos || !puntos.length) return;
  capaPropia = trazo(puntos, { color, nombre, km, paradas: puntos, siempreFlechas: true }).addTo(mapa);
  if (ajustar) mapa.fitBounds(L.latLngBounds(puntos).pad(0.15), { maxZoom: 13, paddingTopLeft: window.innerWidth >= 900 ? [528, 80] : [20, 60], paddingBottomRight: [20, window.innerWidth < 900 ? 140 : 20] });
}
