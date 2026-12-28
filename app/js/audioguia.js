// Audioguía: una lista de paradas con título, descripción y el texto que se va a oír, y un reproductor.
// No hay grabaciones: la voz del dispositivo lee, para cada parada, la introducción de su artículo de la
// Wikipedia en español si lo tiene, y si no un texto breve hecho con los datos de la ficha.
import { estado, emit, on } from "./store.js";
import { esc, lugar, urlImagen, cortaSiglo } from "./data.js";
import { abrirCapa, aviso, esMovil, estadoPanel } from "./ui.js";
import { F } from "./filtros.js";
import { elementosRuta } from "./rutas.js";
import { mapa } from "./mapa.js";
import { idiomaWiki, pedirIntros, intro, recortar } from "./wikipedia.js";
import { cercanos, distTxt } from "./cerca.js";
import { usuario } from "./usuario.js";
import { leer, callar, textoFicha, trozos, hayVoz } from "./accesibilidad.js";
import { ATLAS } from "../atlas/atlas.js";

const MAX_CERCA = 15, MAX_SELECCION = 30, LARGO = 900;   // paradas y letras por parada
let ag = null;                       // audioguía en curso
export const audioguiaActiva = () => !!ag;

// ---------- textos ----------
// Solo el español: la voz es española y leería mal los artículos en catalán o gallego.
const esWiki = (e) => idiomaWiki(e.wp) === "es";
/** Pide las introducciones que falten. Si falla, se usará el texto de la ficha. */
const pedirWiki = (indices) => pedirIntros(indices.map((i) => estado.datos.elementos[i]).filter(esWiki).map((e) => e.wp));

/** Lo que se oye en una parada: { texto, fuente, url }. */
export async function textoLocucion(i) {
  const e = estado.datos.elementos[i];
  if (esWiki(e)) await pedirWiki([i]);
  return locucion(i);
}
function locucion(i) {
  const e = estado.datos.elementos[i], w = esWiki(e) ? recortar(intro(e.wp) || "", LARGO) : "";
  return w && w.length > 80 ? { texto: `${e.n}. ${w}`, fuente: "Wikipedia", url: e.wp } : { texto: textoFicha(i), fuente: "Ficha del atlas", url: "" };
}

/** Descripción corta: qué es, dónde está y de cuándo. */
function descripcion(e) {
  const T = estado.datos.tablas;
  return [T.sub[e.s], lugar(e, T), T.siglo[e.si] !== "Sin fecha" && cortaSiglo(T.siglo[e.si]), e.ce && "se conserva en " + e.ce].filter(Boolean).join(" · ");
}
function duracion(texto) {
  const s = texto.length / 14 / (usuario.leer("accesibilidad", {})?.vel || 1);
  return s < 50 ? `${Math.max(5, Math.round(s / 5) * 5)} s` : `${Math.round(s / 60) || 1} min`;
}

// ---------- pantalla con las paradas ----------
/** Punto de partida de «lo más cercano»: el lugar buscado o el centro de lo que se ve en el mapa. */
function origenCerca() {
  if (estado.lugar) return { la: estado.lugar.la, lo: estado.lugar.lo, n: estado.lugar.n };
  const c = mapa.getCenter();
  return { la: c.lat, lo: c.lng, n: "centro del mapa" };
}

function paradasDe(que) {
  const T = estado.datos.tablas;
  if (que === "cerca") { const o = origenCerca(); return { titulo: o.n === "ti" ? "Cerca de ti" : `Cerca de ${o.n === "centro del mapa" ? "el centro del mapa" : o.n}`, paradas: cercanos(o.la, o.lo, MAX_CERCA).map((x) => ({ i: x.i, d: x.d })) }; }
  if (que === "seleccion") return { titulo: "Resultados de la lista", paradas: estado.filtrados.slice(0, MAX_SELECCION).map((i) => ({ i })) };
  const z = +que.slice(1);
  return { titulo: T.zona[z], paradas: elementosRuta(z).map((i) => ({ i })) };
}

/** Abre la lista de paradas. «que»: "cerca" | "seleccion" | "z<índice de zona>"; o una lista ya hecha con su título. */
function abrirLista({ que, lista, titulo } = {}) {
  const { cuerpo, cerrar } = abrirCapa("audioguia-lista", "Audioguía");
  const T = estado.datos.tablas, fija = lista ? { titulo, paradas: lista.map((i) => ({ i })) } : null;
  que ||= F.z !== "" ? "z" + F.z : "cerca";
  const o = origenCerca();
  const rutas = estado.datos.rutas.map((r) => r.z).sort((a, b) => T.zona[a].localeCompare(T.zona[b], "es"));
  if (que[0] === "z" && !rutas.includes(+que.slice(1))) rutas.unshift(+que.slice(1));
  cuerpo.innerHTML = `<div class="texto ag-lista">
    <p class="nota-peq">La voz de tu móvil te lee un texto en cada parada. No son grabaciones de los museos: el texto es la introducción de Wikipedia o, si no hay artículo, un resumen de la ficha. Toca una parada para empezar por ella.</p>
    <label class="ag-que">Qué quieres escuchar
      <select data-q>${fija ? `<option value="fija">${esc(titulo)}</option>` : ""}
        <option value="cerca">${o.n === "ti" ? "Lo más cercano a ti" : `Lo más cercano: ${esc(o.n)}`}</option>
        <option value="seleccion">Los resultados de la lista (los ${Math.min(MAX_SELECCION, estado.filtrados.length)} primeros)</option>
        <optgroup label="Rutas">${rutas.map((z) => `<option value="z${z}">${esc(T.zona[z])}</option>`).join("")}</optgroup></select></label>
    <div class="ag-inicio"><button class="btn on" data-k="0">▶ Escuchar desde el principio</button><span class="nota-peq" data-res></span></div>
    <ol class="ag-paradas"></ol></div>`;
  const sel = cuerpo.querySelector("[data-q]"), ol = cuerpo.querySelector("ol"), res = cuerpo.querySelector("[data-res]");
  let actual;
  const pintar = () => {
    const E = estado.datos.elementos;
    let total = 0;
    ol.innerHTML = actual.paradas.map(({ i, d }, k) => {
      const e = E[i], l = locucion(i); total += l.texto.length;
      return `<li${ag?.lista[ag.pos] === i ? ' class="sonando"' : ""}><button class="ag-parada" data-k="${k}" aria-label="Escuchar desde ${esc(e.n)}">
          ${e.f ? `<img loading="lazy" crossorigin="anonymous" src="${urlImagen(e, 120)}" alt="">` : '<span class="sin"></span>'}
          <span class="ag-tx"><b>${k + 1}. ${esc(e.n)}</b><small>${esc(descripcion(e))}</small>
            <small class="ag-meta">▶ ${duracion(l.texto)} · Texto: ${l.fuente}${d !== undefined ? ` · a ${distTxt(d)}` : ""}</small></span></button>
        <details><summary>Leer el texto</summary><p>${esc(l.texto)}</p>${l.url ? `<p class="nota-peq"><a href="${esc(l.url)}" target="_blank" rel="noopener">Artículo de Wikipedia</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener license">CC BY-SA 4.0</a></p>` : ""}</details></li>`;
    }).join("") || '<li class="vacio">No hay paradas.</li>';
    res.textContent = actual.paradas.length ? `${actual.paradas.length} paradas · unos ${Math.max(1, Math.round(total / 14 / 60))} min` : "";
    cuerpo.querySelector(".ag-inicio .btn").disabled = !actual.paradas.length;
  };
  const cargar = async () => {
    const mia = actual = sel.value === "fija" ? fija : paradasDe(sel.value);
    pintar();
    await pedirWiki(mia.paradas.map((p) => p.i));
    if (actual === mia && cuerpo.isConnected && !ol.querySelector("details[open]")) pintar();
  };
  sel.value = fija ? "fija" : que;
  sel.onchange = cargar;
  cuerpo.onclick = (ev) => {
    const b = ev.target.closest("[data-k]"); if (!b) return;
    const { titulo: t, paradas } = actual;
    cerrar(); empezar(paradas.map((p) => p.i), t, +b.dataset.k);
  };
  cargar();
}

// ---------- reproductor ----------
function empezar(lista, titulo, pos = 0) {
  if (!lista.length) { aviso("No hay nada que recorrer con los filtros actuales"); return; }
  if (!hayVoz()) { aviso("Este navegador no puede leer en voz alta"); return; }
  pararAG();
  ag = { lista, pos, pausa: false, titulo, trozo: 0, turno: 0 };
  const d = document.createElement("div");
  d.id = "audioguia"; d.setAttribute("role", "region"); d.setAttribute("aria-label", "Audioguía");
  d.innerHTML = `<div class="ag-tit"><small><span class="num" data-v="pos"></span> · ${esc(titulo)}</small><b data-v="nombre"></b><small data-v="desc"></small></div>
    <div class="ag-ctl"><button class="btn chico plano" data-a="ant" aria-label="Parada anterior">⏮</button><button class="btn chico on" data-a="pausa" aria-label="Pausa">❚❚</button>
      <button class="btn chico plano" data-a="sig" aria-label="Parada siguiente">⏭</button><button class="btn chico plano" data-a="lista" aria-label="Ver las paradas y sus textos">☰</button>
      <button class="btn chico plano" data-a="salir" aria-label="Terminar la audioguía">✕</button></div>`;
  document.body.appendChild(d);
  document.body.classList.add("en-audio");
  if (esMovil() && estadoPanel() === "lleno") estadoPanel("medio");   // que el reproductor no tape la ficha
  d.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "ant") ir(Math.max(0, ag.pos - 1));
    else if (a === "sig") ir(ag.pos + 1);
    else if (a === "pausa") { ag.pausa = !ag.pausa; botonPausa(); if (ag.pausa) { ag.turno++; callar(); } else sonar(); }
    else if (a === "lista") abrirLista({ lista: ag.lista, titulo: ag.titulo });
    else if (a === "salir") pararAG();
  };
  ir(pos);
}

function botonPausa() {
  const b = document.querySelector('#audioguia [data-a="pausa"]');
  b.textContent = ag.pausa ? "▶" : "❚❚"; b.setAttribute("aria-label", ag.pausa ? "Seguir" : "Pausa");
}

async function ir(pos) {
  if (!ag) return;
  if (pos >= ag.lista.length) { const t = ++ag.turno; await leer("Fin de la audioguía."); if (ag?.turno === t) pararAG(); return; }
  ag.pos = pos; ag.trozo = 0; ag.pausa = false;
  const i = ag.lista[pos], e = estado.datos.elementos[i], v = (k) => document.querySelector(`#audioguia [data-v="${k}"]`);
  v("pos").textContent = `${pos + 1} / ${ag.lista.length}`; v("nombre").textContent = e.n; v("desc").textContent = descripcion(e);
  botonPausa();
  emit("seleccion", { i, origen: "audioguia" });
  sonar();
}

/** Lee la parada actual desde el trozo donde se quedó y pasa a la siguiente. */
async function sonar() {
  const turno = ++ag.turno, pos = ag.pos;
  const l = await textoLocucion(ag.lista[pos]);
  if (!ag || ag.turno !== turno) return;
  const texto = `Parada ${pos + 1} de ${ag.lista.length}. ` + l.texto;
  const fin = await leer(texto, Math.min(ag.trozo, trozos(texto).length - 1), (k) => { if (ag?.turno === turno) ag.trozo = k; });
  if (!ag || ag.turno !== turno) return;      // se ha pausado o se ha saltado a otra parada
  if (fin) setTimeout(() => { if (ag?.turno === turno) ir(pos + 1); }, 1500);
  else { ag.pausa = true; botonPausa(); }     // el sistema ha cortado la voz (una llamada, por ejemplo)
}

export function pararAG() {
  ag = null;
  callar();
  document.getElementById("audioguia")?.remove();
  document.body.classList.remove("en-audio");
}

export function iniciarAudioguia() {
  on("accion", (a) => { if (a === "audioguia") abrirLista(); });
  on("audioguiaLista", abrirLista);
  on("audioguia", ({ lista, titulo }) => empezar(lista, titulo));
}
