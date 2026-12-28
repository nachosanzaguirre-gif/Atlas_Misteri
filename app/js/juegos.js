// Juegos de los atlas que los piden en ATLAS.juegos: «donde» (señalar en el mapa), «antes» (cuál ocurrió antes),
// «imagen» (qué ficha es) y «veredicto» (clasificar un relato; se define en atlas/propio.js).
// Solo entran las fichas que los datos permiten (paraJugar).
/* global L */
import { estado, emit } from "./store.js";
import { esc, km, urlImagen, cargarDetalle, paraJugar, textoAnio, FACETAS, valorFaceta } from "./data.js";
import { abrirCapa, esMovil, estadoPanel, mostrarPestana, aviso } from "./ui.js";
import { mapa, mostrarMarcadores } from "./mapa.js";
import { usuario } from "./usuario.js";
import { icono } from "./iconos.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

const JUEGOS = {
  donde: ["¿Dónde ocurrió?", "map_pin", "Lee la pista y toca el mapa. Cinco casos, y cuanto más cerca, más puntos."],
  antes: ["¿Qué pasó antes?", "hourglass", "Dos casos de la historia. Elige el más antiguo. Diez rondas."],
  veredicto: propio.veredicto && [propio.veredicto.titulo, propio.veredicto.icono, propio.veredicto.texto],
  imagen: [ATLAS.tituloImagen || `¿Qué ${ATLAS.uno} es?`, "camera", "Una imagen y cuatro títulos. Diez casos."],
};
const barajar = (a) => { a = [...a]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
const aptos = () => estado.datos.elementos.filter(paraJugar);
export const records = () => usuario.leer("records", {});
const sellos = (e) => FACETAS.map((f) => `<span class="sello-cat pleno" style="--c:var(--fx-${f.id}-${e.x[f.id]})">${esc(valorFaceta(f, e.x[f.id])?.[1])}</span>`).join(" ");
const enlace = (e) => `<button type="button" class="enlace" data-i="${e._i}">${esc(e.n)}</button>`;

export function abrirJuegos(cual) {
  salir();
  const { cuerpo, cerrar } = abrirCapa("quiz", "Ponte a prueba"), P = records();
  cuerpo.innerHTML = `<div class="texto juegos">${ATLAS.juegos.map((k) => { const [t, ico, d] = JUEGOS[k]; return `<button type="button" class="juego" data-juego="${k}">${icono(ico)}<span><b>${esc(t)}</b><small>${esc(d)}</small></span><i class="num">${P[k] ? `Récord ${P[k]}` : "Nuevo"}</i></button>`; }).join("")}
    ${ATLAS.notaJuegos ? `<p class="nota-peq">${esc(ATLAS.notaJuegos)}</p>` : ""}</div>`;
  const empezar = async (k) => {
    if (k === "donde") { cerrar(); donde(); return; }
    if (k === "veredicto") try { await cargarDetalle(); } catch { aviso("No se han podido cargar los textos. Comprueba la conexión."); return; }
    ({ antes, veredicto, imagen })[k](cuerpo.firstElementChild);
  };
  cuerpo.onclick = (ev) => {
    const j = ev.target.closest("[data-juego]"), i = ev.target.closest("[data-i]"), m = ev.target.closest("[data-menu]");
    if (j) empezar(j.dataset.juego);
    else if (i) { cerrar(); emit("seleccion", { i: +i.dataset.i, origen: "juego" }); }
    else if (m) abrirJuegos();
  };
  if (cual && ATLAS.juegos.includes(cual)) empezar(cual);
}

/** Pantalla final. Devuelve el HTML y guarda el récord. */
function final(k, puntos, max) {
  const P = records(), antes = +P[k] || 0, record = puntos > antes, f = max ? puntos / max : 0;
  if (record) { usuario.guardar("records", { ...P, [k]: puntos }); emit("datosUsuario"); }
  const frases = ATLAS.frasesJuego || ["Podrías escribir tú las fichas.", "Buen olfato.", "Toca repasar el atlas."];
  return `<div class="final">${icono("trophy")}<h2 class="num">${puntos} de ${max}</h2><p>${frases[f > 0.8 ? 0 : f > 0.5 ? 1 : 2]}${record && antes ? " Nuevo récord." : ""}</p>
    <p><button type="button" class="btn on" data-juego="${k}">Otra partida</button> <button type="button" class="btn" data-menu>Otros juegos</button></p></div>`;
}

/** Preguntas de opción: ops(c) devuelve [[valor, etiqueta]]; ok(c), el valor correcto. */
function preguntas(r, k, lista, { dibujo, ops, ok, solucion }) {
  let n = 0, p = 0;
  const pon = () => {
    if (n >= lista.length) { r.innerHTML = final(k, p, lista.length); return; }
    const c = lista[n];
    r.innerHTML = `<div class="marcador-j num"><button type="button" class="enlace" data-menu>Salir</button><span>${n + 1}/${lista.length}</span><span>${p} aciertos</span></div>${dibujo(c)}
      <div class="opciones">${ops(c).map(([v, t]) => `<button type="button" class="btn" data-o="${esc(v)}">${esc(t)}</button>`).join("")}</div><div class="solucion" aria-live="polite"></div>`;
    r.closest(".capa-cuerpo").scrollTop = 0;
    r.querySelector(".opciones").onclick = (ev) => {
      const b = ev.target.closest("[data-o]"); if (!b || b.disabled) return;
      const bien = b.dataset.o === ok(c); if (bien) p++;
      r.querySelectorAll("[data-o]").forEach((x) => { x.disabled = true; x.classList.add(x.dataset.o === ok(c) ? "bien" : x === b ? "mal" : "apagado"); });
      const s = r.querySelector(".solucion");
      s.innerHTML = `<p><b>${bien ? "Correcto." : "No."}</b></p>${solucion(c)}<button type="button" class="btn on ancho">${n < lista.length - 1 ? "Siguiente" : "Ver resultado"}</button>`;
      const sig = s.querySelector("button.ancho"); sig.onclick = () => { n++; pon(); }; sig.focus();
      s.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
  };
  pon();
}

function antes(r) {
  const l = barajar(aptos().filter((e) => e.y !== undefined)), pares = [];
  while (l.length > 1 && pares.length < 10) { const a = l.pop(), k = l.findIndex((o) => Math.abs(o.y - a.y) >= 8); if (k < 0) break; pares.push([a, l.splice(k, 1)[0]]); }
  preguntas(r, "antes", pares, {
    dibujo: () => "<h2>¿Cuál ocurrió antes?</h2>", ops: (q) => barajar(q).map((o) => [o.i, o.n]), ok: ([a, b]) => (a.y < b.y ? a.i : b.i),
    solucion: (q) => [...q].sort((x, y) => x.y - y.y).map((o) => `<p><b class="num">${textoAnio(o.y)}</b> ${enlace(o)}. ${esc(o.d)}</p>`).join(""),
  });
}

function veredicto(r) {
  const V = propio.veredicto, G = (e) => V.grupo[e.x[V.faceta]], a = aptos().filter(G), D = (e) => estado.datos.detalle?.[e.i] || {};
  cargarDetalle().then((d) => {
    estado.datos.detalle = d;
    const lista = barajar(V.reparto.flatMap(([g, n]) => barajar(a.filter((e) => G(e) === g)).slice(0, n)));
    preguntas(r, "veredicto", lista, { dibujo: (e) => `<h2>${esc(e.n)}</h2><p class="gancho">${esc(e.d)}</p><p>${esc(V.relato(e, D(e)))}</p>`, ops: () => V.opciones, ok: G,
      solucion: (e) => `<p>${enlace(e)} ${sellos(e)}</p><p>${esc(V.solucion(e, D(e)))}</p>` });
  });
}

function imagen(r) {
  const a = aptos().filter((e) => e.f && !e.cx);
  preguntas(r, "imagen", barajar(a).slice(0, 10), {
    dibujo: (e) => `<div class="foto-j"><img src="${urlImagen(e, 500)}" crossorigin="anonymous" alt="Imagen para adivinar"></div>`,
    ops: (e) => barajar([e, ...barajar(a.filter((o) => o !== e && o.f !== e.f)).sort((x, y) => (y.c === e.c) - (x.c === e.c)).slice(0, 3)]).map((o) => [o.i, o.n]), ok: (e) => e.i,
    solucion: (e) => `<p>${enlace(e)} ${sellos(e)}</p><p>${esc(e.d)}</p><p class="cr">Foto: ${esc(e.a)} · ${esc(estado.datos.tablas.lic[e.l])}</p>`,
  });
}

// ---------- «¿Dónde ocurrió?», sobre el mapa ----------
let capa = null, alTocar = null;
const pulsado = (ev) => alTocar?.(ev.latlng);
export function salir() {
  if (!capa) return;
  mapa.off("click", pulsado); alTocar = null; estado.apuntando = false;
  capa.remove(); capa = null;
  document.getElementById("juego-mapa")?.remove(); document.body.classList.remove("en-juego");
  mostrarMarcadores(true);
}
function donde() {
  const T = estado.datos.tablas, l = barajar(aptos().filter((e) => e.pc !== "z")).slice(0, 5); let n = 0, p = 0;
  mostrarPestana("inicio"); if (esMovil()) estadoPanel("minimo");
  capa = L.layerGroup().addTo(mapa); mostrarMarcadores(false); estado.apuntando = true;
  document.body.classList.add("en-juego");
  const d = document.createElement("section");
  d.id = "juego-mapa"; d.setAttribute("aria-label", "¿Dónde ocurrió?"); d.setAttribute("aria-live", "polite");
  document.body.appendChild(d); mapa.on("click", pulsado);
  // Se quitan del texto el municipio, la provincia y la comunidad, para no dar la respuesta
  const tapa = (e) => [e.m, T.prov[e.p], T.ccaa[e.ca], ...(e.m || "").split(/[\s-]+/).filter((x) => x.length > 4)].filter(Boolean).reduce((s, x) => s.replace(new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "▇▇▇"), `${e.n}. ${e.d}`);
  const cab = () => `<div class="marcador-j num"><button type="button" class="enlace" data-salir>Salir</button><span>${Math.min(n + 1, l.length)}/${l.length}</span><span>${p} puntos</span></div>`;
  const pon = () => {
    if (n >= l.length) {
      estado.apuntando = false; alTocar = null;
      d.innerHTML = final("donde", p, l.length * 20); return;
    }
    const e = l[n]; capa.clearLayers();
    const zona = ATLAS.zonas?.find((z) => z[2]?.includes(T.ccaa[e.ca])) || ATLAS.zonas?.[0];
    mapa.fitBounds(zona ? zona[1] : ATLAS.vista, { paddingBottomRight: [0, esMovil() ? 180 : 0] });
    d.innerHTML = `${cab()}<p class="gancho">${esc(tapa(e))}</p><p class="nota-peq">${esMovil() ? "Toca" : "Pulsa"} en el mapa donde creas que ocurrió.</p>`;
    alTocar = (q) => {
      alTocar = null;
      const x = km(q.lat, q.lng, e.la, e.lo), g = Math.max(0, Math.round(20 * (1 - x / 350))); p += g;
      L.polyline([[q.lat, q.lng], [e.la, e.lo]], { className: "traza ambar", dashArray: "3 8", interactive: false }).addTo(capa);
      L.circleMarker([q.lat, q.lng], { radius: 7, className: "traza lleno ambar", fillOpacity: 1 }).addTo(capa);
      L.circleMarker([e.la, e.lo], { radius: 9, className: "traza lleno cian", fillOpacity: 1 }).bindTooltip(esc(e.m || T.prov[e.p]), { permanent: true, direction: "top" }).addTo(capa);
      d.innerHTML = `${cab()}<h3>${esc([e.m, T.prov[e.p]].filter((y, k, a) => y && a.indexOf(y) === k).join(", "))}</h3><p><b class="num">${Math.round(x)} km</b> de diferencia: <b class="num">+${g}</b> puntos</p><p>${esc(e.n)} ${sellos(e)}</p>
        <button type="button" class="btn on ancho" data-sig>${n < l.length - 1 ? "Siguiente" : "Ver resultado"}</button>`;
    };
  };
  d.onclick = (ev) => {
    if (ev.target.closest("[data-sig]")) { n++; pon(); }
    else if (ev.target.closest("[data-salir]")) { salir(); emit("vistaInicial"); }
    else if (ev.target.closest("[data-juego]")) { salir(); donde(); }
    else if (ev.target.closest("[data-menu]")) { salir(); emit("vistaInicial"); abrirJuegos(); }
  };
  L.DomEvent.disableClickPropagation(d);
  pon();
}
