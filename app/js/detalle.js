// Segunda parte de la ficha en los atlas con «detalle: true»: galería, relato, cronología, escenarios, voto y fuentes.
// Aquí están las piezas; qué se pone, en qué orden y con qué títulos lo decide cada atlas en atlas/propio.js (propio.ficha).
/* global L */
import { estado, emit, on } from "./store.js";
import { esc, cargarDetalle, urlImagen, lugar, fechaCorta } from "./data.js";
import { icono } from "./iconos.js";
import { abrirVisor } from "./visor.js";
import { mapa } from "./mapa.js";
import { esMovil, estadoPanel, aviso } from "./ui.js";
import { marcar } from "./db.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

/** Imágenes de la galería como las espera el visor: { n, f, h, w, a, lic, licu, p }. */
export const imagenes = (e, d) => (d.im || []).map((m, k) => ({ ...m, n: m.p || e.n, lic: m.l, licu: m.lu, i: e.i, mi: k === 0 && e.mi }));

function htmlGaleria(e, L2) {
  return `${L2.length > 1 ? `<div class="puntos"><span class="num" data-n-foto>1/${L2.length}</span></div>` : ""}
    <div class="galeria" tabindex="0" aria-label="Imágenes">${L2.map((m, k) => `<figure><button type="button" data-foto="${k}" aria-label="Ampliar imagen ${k + 1}"><img src="${esc(urlImagen(m, 500))}" alt="${esc(m.n)}"${k ? ' loading="lazy"' : ""} crossorigin="anonymous" decoding="async"></button>
      <figcaption>${m.ctx ? `<b>${esc(ATLAS.fotoContexto || "Contexto")}.</b> ` : ""}${esc(m.p || "")}<small>Foto: ${esc(m.a)} · ${m.lu ? `<a href="${esc(m.lu)}" target="_blank" rel="noopener license">${esc(m.l)}</a>` : esc(m.l)}</small></figcaption></figure>`).join("")}</div>`;
}

// ---------- piezas para propio.ficha ----------
const seccion = (t, html, clase = "") => (html ? `<section${clase ? ` class="${clase}"` : ""}><h2>${t}</h2>${html}</section>` : "");
const parrafo = (t) => (t ? `<p>${esc(t)}</p>` : "");
/** Hechos en orden: [[fecha, texto]]. */
const cronologia = (K, t = "Cronología") => seccion(t, K?.length ? `<ol class="crono">${K.map(([f, x]) => `<li><span class="num">${esc(f)}</span>${esc(x)}</li>`).join("")}</ol>` : "");
/** Dibujo propio: [título, svg, pie]. */
const esquema = (x) => (x ? seccion(`Esquema: ${x[0]}`, `${x[1]}${x[2] ? `<p class="pie">${x[2]}</p>` : ""}<p class="pie">Dibujo propio del atlas, sin escala.</p>`, "esquema") : "");
/** Botón que dibuja en el mapa los puntos m [[lat, lon, texto]] y las líneas l [{ p: [[lat, lon]], n }]. */
const botonMapa = `<button type="button" class="btn" data-a="trazo">${icono("route")}Ver en el mapa</button>`;
const fuentes = (lista, pie = "") => seccion("Fuentes y enlaces", `<ul class="fuentes">${lista.filter((x) => x?.u).map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}${icono("external_link")}</a></li>`).join("")}</ul>${pie}`);
function relacionados(ids, t) {
  const E = estado.datos.elementos, T = estado.datos.tablas;
  const L2 = (ids || []).map((id) => E.find((x) => x.i === id)).filter(Boolean);
  return seccion(t, L2.length ? `<div class="mini-lista">${L2.map((x) => `<button type="button" class="mini-fila" data-ir="${x._i}">${x.f ? `<img loading="lazy" crossorigin="anonymous" src="${urlImagen(x, 250)}" alt="">` : '<span class="sin"></span>'}<span><b>${esc(x.n)}</b><small>${esc(lugar(x, T))} · ${esc(fechaCorta(x, T))}</small></span></button>`).join("")}</div>` : "");
}
export const piezas = { esc, icono, seccion, parrafo, cronologia, esquema, botonMapa, fuentes, relacionados };

function voto(e) {
  if (!ATLAS.voto) return "";
  const v = estado.marcas?.get(e.i)?.voto;
  return seccion(ATLAS.voto.pregunta, `<div class="votos">${ATLAS.voto.opciones.map(([k, t]) => `<button type="button" data-voto="${k}" aria-pressed="${v === k}">${esc(t)}</button>`).join("")}</div>`);
}

/** Completa la ficha recién pintada. «cont» es el contenedor de la ficha. */
export async function completarFicha(e, cont) {
  const hueco = cont.querySelector(".ficha-detalle"); if (!hueco) return;
  let D;
  try { D = await cargarDetalle(); } catch {
    if (hueco.isConnected) { hueco.innerHTML = `<p class="aviso">No se ha podido cargar el resto de la ficha. <button type="button" class="btn chico">Reintentar</button></p>`; hueco.querySelector("button").onclick = () => completarFicha(e, cont); }
    return;
  }
  if (!hueco.isConnected) return;       // ya se ha abierto otra ficha
  const d = D[e.i] || {}, L2 = imagenes(e, d);
  if (L2.length) {
    const g = document.createElement("div"); g.className = "caja-galeria"; g.innerHTML = htmlGaleria(e, L2);
    cont.querySelector(".foto")?.replaceWith(g); g.nextElementSibling?.matches(".credito") && g.nextElementSibling.remove();
    g.onclick = (ev) => { const b = ev.target.closest("[data-foto]"); if (b) abrirVisor(L2[+b.dataset.foto], L2); };
    const tira = g.querySelector(".galeria"), n = g.querySelector("[data-n-foto]");
    if (n) tira.onscroll = () => { n.textContent = `${Math.round(tira.scrollLeft / tira.clientWidth) + 1}/${L2.length}`; };
  }
  hueco.innerHTML = (propio.ficha?.(e, d, piezas) || "") + voto(e);
  const cola = cont.querySelector(".ficha-cola");
  if (cola) cola.innerHTML = propio.cola?.(e, d, piezas) || "";
  const lectura = cont.querySelector(".lectura-doc");
  if (lectura && propio.lectura) lectura.outerHTML = propio.lectura(e, d, piezas);
  const pulsar = async (ev) => {
    const v = ev.target.closest("[data-voto]"), ir = ev.target.closest("[data-ir]");
    if (v) {
      const k = estado.marcas.get(e.i)?.voto === v.dataset.voto ? undefined : v.dataset.voto;
      await marcar(e.i, "voto", k);
      hueco.querySelectorAll("[data-voto]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.voto === k)));
    } else if (ir) emit("seleccion", { i: +ir.dataset.ir, origen: "relacionados" });
    else if (ev.target.closest('[data-a="trazo"]')) { dibujar(propio.escenarios ? propio.escenarios(e, d) : { m: d.z }); if (esMovil()) estadoPanel("minimo"); }
  };
  hueco.onclick = pulsar; if (cola) cola.onclick = pulsar;
  propio.alPintar?.(cont, e, d);
}

// ---------- escenarios de una ficha en el mapa ----------
let capa = null;
function dibujar({ l = [], m = [], unir = false } = {}) {
  borrar();
  capa = L.layerGroup().addTo(mapa);
  const linea = (p, n, c = "cian") => { const x = L.polyline(p, { className: `traza ${c}`, weight: 3, dashArray: "2 9", lineCap: "round" }).addTo(capa); if (n) x.bindTooltip(esc(n)); };
  if (unir && m.length > 1) linea(m.map((p) => [p[0], p[1]]));
  for (const x of l) linea(x.p, x.n, x.c);
  for (const p of m) L.marker([p[0], p[1]], { interactive: false, zIndexOffset: 800, icon: L.divIcon({ className: "escena", html: `<i></i><span>${esc(p[2])}</span>`, iconSize: [26, 26] }) }).addTo(capa);
  const pts = [...l.flatMap((x) => x.p), ...m.map((p) => [p[0], p[1]])];
  if (!pts.length) { aviso("Este apartado no tiene puntos en el mapa"); return; }
  mapa.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 15, paddingTopLeft: esMovil() ? [20, 60] : [528, 80], paddingBottomRight: [20, esMovil() ? 140 : 20] });
}
function borrar() { if (capa) { mapa.removeLayer(capa); capa = null; } }

export function iniciarDetalle() {
  if (!ATLAS.detalle) return;
  on("seleccion", borrar);
  on("rutaElegida", borrar);
  // La segunda parte se pide en cuanto la aplicación está quieta: así la primera ficha se abre completa
  on("datos", () => cargarDetalle().catch(() => {}));
}
