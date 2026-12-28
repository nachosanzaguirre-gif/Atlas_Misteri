// Mapas de calor (densidad del conjunto filtrado y por siglo) y animación de la expansión por años.
// Usa Leaflet.heat (BSD-2, lib/heat). Las fechas son las de Wikidata (año de inicio) o, si no hay, la mitad del siglo.
/* global L */
import { estado, on } from "./store.js";
import { mapa, mostrarMarcadores } from "./mapa.js";
import { usuario } from "./usuario.js";
import { iniciarCalorCeldas } from "./calorceldas.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

const GRADIENTE = { 0.2: "#1e3a8a", 0.4: "#0ea5e9", 0.6: "#22c55e", 0.8: "#facc15", 1: "#ef4444" };
let capa = null, puntosAnim = null, c = null;   // c: estado del control

/** Año aproximado de un elemento: el de Wikidata si es plausible, si no la mitad del siglo; null si no hay fecha. */
export function anio(e) {
  if (ATLAS.epoca.lista) return e.y ?? null;
  if (e.y && e.y >= ATLAS.epoca.anios[0] && e.y <= ATLAS.epoca.anios[1]) return e.y;
  const T = estado.datos.tablas, n = T.sigloNum[e.si];
  if (!T.sigloPartes[e.si].length) return null;
  return n > 100 ? n : (n - 1) * 100 + 50;   // año tal cual; siglo, su mitad («XII-XIII» → 1200)
}

export function iniciarCalor() {
  if (propio.calor) { iniciarCalorCeldas(); return; }
  on("accion", (a) => { if (a === "calor") abrir("densidad"); else if (a === "expansion") abrir("expansion"); });
  on("resultados", () => { if (c) pintar(); });
}

function abrir(modo) {
  cerrar();
  const T = estado.datos.tablas;
  const siglos = ATLAS.epoca.frecuentes;
  c = { modo, radio: usuario.leer("calorRadio", 22), siglo: ATLAS.epoca.central, anio: ATLAS.epoca.expansion[2], play: false, timer: null, puntos: true };
  const d = document.createElement("div");
  d.id = "calor-ctl"; d.setAttribute("role", "region"); d.setAttribute("aria-label", "Mapa de calor");
  d.innerHTML = `
    <div class="fila-ctl">
      <select data-k="modo" aria-label="Tipo de mapa">
        <option value="densidad">Densidad (filtros actuales)</option><option value="siglo">Por ${ATLAS.epoca.una}</option><option value="expansion">Expansión por años</option></select>
      <label class="nota-peq"><input type="checkbox" data-k="puntos" checked> Puntos</label>
      <button class="btn chico plano" data-k="cerrar" aria-label="Cerrar el mapa de calor">✕</button></div>
    <div data-sub="siglo" class="fila-ctl">${siglos.map((s) => `<button class="btn chico" data-siglo="${s}">${s}</button>`).join("")}</div>
    <div data-sub="expansion" class="fila-ctl"><button class="btn chico" data-k="play" aria-label="Reproducir">▶</button>
      <input type="range" min="${ATLAS.epoca.expansion[0]}" max="${ATLAS.epoca.expansion[1]}" step="10" value="${c.anio}" data-k="anio" aria-label="Año" style="flex:1"><b class="num" data-v="anio">${c.anio}</b></div>
    <div class="fila-ctl"><label class="nota-peq" style="flex:1">Radio <input type="range" min="8" max="45" value="${c.radio}" data-k="radio" aria-label="Radio"></label>
      <span class="nota-peq" data-v="n"></span></div>
    <p class="nota-peq" data-v="nota"></p>`;
  document.body.appendChild(d);
  d.querySelector('[data-k="modo"]').value = modo;
  d.onchange = d.oninput = (ev) => {
    const k = ev.target.dataset.k; if (!k) return;
    if (k === "modo") { c.modo = ev.target.value; pararAnim(); }
    else if (k === "radio") { c.radio = +ev.target.value; usuario.guardar("calorRadio", c.radio); }
    else if (k === "anio") { c.anio = +ev.target.value; }
    else if (k === "puntos") { c.puntos = ev.target.checked; }
    pintar();
  };
  d.onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.siglo) { c.siglo = b.dataset.siglo; pintar(); }
    else if (b.dataset.k === "cerrar") cerrar();
    else if (b.dataset.k === "play") { c.play ? pararAnim() : animar(); }
  };
  mapa.flyTo([41.3, -3.2], window.innerWidth < 700 ? 5 : 6, { duration: 1 });
  pintar();
  void T;
}

/** Puntos [lat, lon, peso] según el modo. */
function puntos() {
  const E = estado.datos.elementos;
  if (c.modo === "densidad") return estado.filtrados.map((i) => [E[i].la, E[i].lo, 1]);
  if (c.modo === "siglo") { const P = estado.datos.tablas.sigloPartes; return E.filter((e) => P[e.si].includes(c.siglo)).map((e) => [e.la, e.lo, 1]); }
  return E.map((e) => [e, anio(e)]).filter(([, a]) => a !== null && a <= c.anio).map(([e, a]) => [e.la, e.lo, a > c.anio - 50 ? 1 : 0.6]);
}

function pintar() {
  const d = document.getElementById("calor-ctl"); if (!d || !c) return;
  for (const s of d.querySelectorAll("[data-sub]")) s.hidden = s.dataset.sub !== c.modo;
  d.querySelectorAll("[data-siglo]").forEach((b) => b.classList.toggle("on", b.dataset.siglo === c.siglo));
  d.querySelector('[data-k="anio"]').value = c.anio; d.querySelector('[data-v="anio"]').textContent = c.anio;
  const P = puntos();
  const max = c.modo === "expansion" ? 3 : Math.max(2, Math.round(P.length / 400));
  if (!capa) capa = L.heatLayer(P, { radius: c.radio, blur: c.radio * 0.8, maxZoom: 10, max, gradient: GRADIENTE, minOpacity: 0.25 }).addTo(mapa);
  else { capa.setOptions({ radius: c.radio, blur: c.radio * 0.8, max }); capa.setLatLngs(P); }
  mostrarMarcadores(c.puntos && c.modo === "densidad");
  // En la expansión, los elementos nuevos de cada década se marcan con un punto brillante
  if (puntosAnim) { mapa.removeLayer(puntosAnim); puntosAnim = null; }
  if (c.modo === "expansion" && c.puntos) {
    const E = estado.datos.elementos;
    puntosAnim = L.layerGroup(E.filter((e) => { const a = anio(e); return a !== null && a <= c.anio && a > c.anio - 30; })
      .map((e) => L.circleMarker([e.la, e.lo], { radius: 3, weight: 0, fillColor: "#fff", fillOpacity: 0.9, interactive: false }))).addTo(mapa);
  }
  d.querySelector('[data-v="n"]').textContent = `${P.length.toLocaleString("es")} elementos`;
  const sinFecha = estado.datos.elementos.filter((e) => anio(e) === null).length;
  d.querySelector('[data-v="nota"]').textContent = c.modo === "densidad" ? "Se actualiza con los filtros."
    : `Solo los elementos con fecha (${(estado.datos.elementos.length - sinFecha).toLocaleString("es")} de ${estado.datos.elementos.length.toLocaleString("es")}). ` +
      (c.modo === "expansion" ? `Año de Wikidata o, si no lo hay, mitad de su ${ATLAS.epoca.una}: aproximado.` : "");
}

function animar() {
  c.play = true;
  document.querySelector('#calor-ctl [data-k="play"]').textContent = "❚❚";
  const [desde, hasta] = ATLAS.epoca.expansion;
  if (c.anio >= hasta) c.anio = desde;
  c.timer = setInterval(() => { c.anio += 10; if (c.anio >= hasta) { c.anio = hasta; pararAnim(); } pintar(); }, 450);
}
function pararAnim() {
  if (!c) return;
  c.play = false; clearInterval(c.timer);
  const b = document.querySelector('#calor-ctl [data-k="play"]'); if (b) b.textContent = "▶";
}

export function cerrar() {
  if (c) pararAnim();
  document.getElementById("calor-ctl")?.remove();
  if (capa) { mapa.removeLayer(capa); capa = null; }
  if (puntosAnim) { mapa.removeLayer(puntosAnim); puntosAnim = null; }
  if (c) mostrarMarcadores(true);
  c = null;
}
