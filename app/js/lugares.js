// Buscador de lugares: cualquier municipio, pueblo, aldea o barrio de España, unas coordenadas o un punto
// del mapa (pulsación larga), y lo que hay alrededor. El nomenclátor (data/lugares.json, de Wikidata)
// se descarga la primera vez que se usa el buscador y no se envía a nadie lo que se escribe.
import { estado, emit, on } from "./store.js";
import { normaliza, esc } from "./data.js";
import { fijar, aplicar, contarRadios, RADIOS, F } from "./filtros.js";
import { mapa, marcarLugar, quitarMarcaLugar, marcarRadio, encuadrarRadio } from "./mapa.js";
import { mostrarPestana, estadoPanel, aviso } from "./ui.js";

const RADIO = 25;   // km que se cuentan en el aviso «cerca de…» mientras no se elige un radio
let datos = null, cargando = null;

/** Descarga y prepara el nomenclátor (una sola vez). */
export function cargarLugares() {
  cargando ||= fetch("data/lugares.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    const muni = d.m.map(([n, otro, p, la, lo, h]) => ({ n, otro, la, lo, sub: d.prov[p], peso: 2 + Math.log10(h + 1) }));
    const nucleos = d.l.map(([n, otro, m, la, lo]) => ({ n, otro, la, lo, sub: `${d.m[m][0]}, ${d.prov[d.m[m][2]]}`, peso: 0 }));
    datos = [...muni, ...nucleos];
    for (const x of datos) { x.t = normaliza(x.n); x.t2 = x.otro ? normaliza(x.otro) : ""; }
    return datos;
  }).catch((e) => { cargando = null; throw e; });
  return cargando;
}

const ARTICULO = /^(el|la|los|las|a|o|as|os|l|els|les) /;
/** 3 = nombre exacto, 2 = empieza igual, 1 = empieza una palabra, 0 = nada. */
function parecido(t, q) {
  if (!t) return 0;
  if (t === q || t.replace(ARTICULO, "") === q) return 3;
  return t.startsWith(q) || t.replace(ARTICULO, "").startsWith(q) ? 2 : t.includes(" " + q) ? 1 : 0;
}

/** Coordenadas escritas a mano: «42.5712, -0.549» o «42,5712 -0,549». Solo dentro de España. */
export function leerCoordenadas(texto) {
  const m = texto.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,2}(?:[.,]\d+)?)$/);
  if (!m) return null;
  const [la, lo] = [m[1], m[2]].map((x) => parseFloat(x.replace(",", ".")));
  return la > 27 && la < 44.5 && lo > -19 && lo < 5 ? { n: `${la.toFixed(4)}, ${lo.toFixed(4)}`, sub: "Coordenadas", la, lo } : null;
}

/** Los lugares que mejor encajan con el texto. Admite «pueblo, provincia». Devuelve [] si aún no están cargados. */
export function buscarLugares(texto, max = 5) {
  const c = leerCoordenadas(texto);
  if (c) return [c];
  if (!datos) return [];
  const [a, ...resto] = texto.split(",");
  const q = normaliza(a), zona = normaliza(resto.join(" "));
  if (q.length < 2) return [];
  const r = [];
  for (const x of datos) {
    const p = Math.max(parecido(x.t, q), parecido(x.t2, q));
    if (p && (!zona || normaliza(x.sub).includes(zona))) r.push({ x, p: p * 10 + x.peso });
  }
  return r.sort((x, y) => y.p - x.p || x.x.n.localeCompare(y.x.n, "es")).slice(0, max).map((y) => y.x);
}

/** Va a un lugar: lo marca, ordena todo el atlas por distancia y abre la lista. */
export function irALugar(l) {
  estado.lugar = l;
  estado.origen = [l.la, l.lo];
  estado.orden = "distancia"; document.getElementById("orden").value = "distancia";
  if (F.z !== "") emit("rutaElegida", null);
  document.getElementById("busqueda").value = "";
  fijar({ q: "", ca: "", p: "", z: "" });
  mostrarPestana("lista");
  estadoPanel("medio");
  const E = estado.datos.elementos, L = estado.filtrados;
  if (!l.yo && F.km) { marcarLugar(l); encuadrarRadio(l, +F.km); }
  else if (!l.yo) marcarLugar(l, L.slice(0, 6).filter((i) => E[i]._dist < 60).map((i) => [E[i].la, E[i].lo]));
  if (!L.length) aviso("Con los filtros actuales no hay nada que mostrar");
}

/** Quita el lugar elegido y vuelve al orden por nombre. */
export function quitarLugar() {
  estado.lugar = null; estado.origen = null; F.km = "";
  estado.orden = "nombre"; document.getElementById("orden").value = "nombre";
  quitarMarcaLugar();
  aplicar();
}

function pintarAviso() {
  const c = document.getElementById("lugar-activo"), l = estado.lugar;
  c.classList.toggle("oculto", !l);
  marcarRadio(l && F.km ? l : null, +F.km);
  if (!l) return;
  const n = contarRadios(RADIOS);
  const k = F.km ? RADIOS.indexOf(+F.km) : RADIOS.indexOf(RADIO);
  c.innerHTML = `<span class="la-txt"><b>Cerca de ${esc(l.n)}</b><small>${l.sub ? esc(l.sub) + " · " : ""}<span class="num">${n[k]}</span> a menos de ${RADIOS[k]} km en línea recta</small></span>
    <button class="btn chico plano" data-a="audio" aria-label="Audioguía de lo que hay cerca" title="Audioguía">🎧</button>
    <button class="btn chico plano" data-a="quitar" aria-label="Quitar el lugar">✕</button>
    <div class="segmentos la-radio" role="group" aria-label="Mostrar solo lo que hay a menos de…">${["", ...RADIOS].map((r) =>
      `<button data-km="${r}" class="${String(r) === F.km ? "on" : ""}" aria-pressed="${String(r) === F.km}"${r ? ` aria-label="A menos de ${r} km"` : ""}>${r ? r + " km" : "Todo"}</button>`).join("")}</div>`;
}

/** Deja solo lo que está a menos de r km del lugar elegido ("" = sin límite) y lo encuadra en el mapa. */
function elegirRadio(r) {
  if (!estado.lugar) return;
  estado.orden = "distancia"; document.getElementById("orden").value = "distancia";
  fijar({ km: String(r) });
  if (F.km) encuadrarRadio(estado.lugar, +F.km);
  if (F.km && !estado.filtrados.length) aviso(`No hay nada a menos de ${F.km} km con estos filtros`);
}

export function iniciarLugares() {
  const c = document.getElementById("lugar-activo");
  on("resultados", pintarAviso);
  on("elegirRadio", elegirRadio);
  on("lugarDeUrl", () => { marcarLugar(estado.lugar); encuadrarRadio(estado.lugar, +F.km); });
  c.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    const r = ev.target.closest("[data-km]");
    if (r) elegirRadio(r.dataset.km); else if (a === "quitar") quitarLugar(); else if (a === "audio") emit("audioguiaLista", { que: "cerca" });
  };
  // Pulsación larga (o botón derecho) en el mapa: qué hay cerca de ese punto
  mapa.on("contextmenu", (ev) => irALugar({ n: "este punto del mapa", sub: `${ev.latlng.lat.toFixed(4)}, ${ev.latlng.lng.toFixed(4)}`, la: ev.latlng.lat, lo: ev.latlng.lng }));
}
