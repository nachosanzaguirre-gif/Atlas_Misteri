// Tres juegos. Los casos con víctimas reales y los crímenes quedan fuera de todos.
/* global L */
import { VERS, casos, cuaderno, guardar, esc, ic, ver, foto, propia, km, num, barajar } from "./datos.js";
import { mapa, pedirPunto, encuadrar, ZONAS, esMovil } from "./mapa.js";

const aptos = () => casos.filter((c) => !c.s && c.c !== "crimen" && c.c !== "desapariciones");
const JUEGOS = {
  donde: ["¿Dónde ocurrió?", "map-pin", "Lee la pista y toca el mapa. Cinco casos, y cuanto más cerca, más puntos."],
  cierto: ["¿Verdad o cuento?", "scale", "¿Pasó de verdad, es una leyenda o fue un engaño? Diez casos."],
  imagen: ["¿Qué misterio es?", "camera", "Una imagen y cuatro títulos. Diez casos."],
};
let capaJuego;
export function salir() { pedirPunto(null); if (capaJuego) { capaJuego.remove(); capaJuego = null; encuadrar(ZONAS.peninsula); } document.body.classList.remove("jugando"); }
export function menu(r) {
  r.innerHTML = `<h1>Ponte a prueba</h1>${Object.entries(JUEGOS).map(([k, [t, i, d]]) => `<a class="juego" href="#/jugar/${k}">${ic(i)}<span><b>${t}</b><small>${d}</small></span><i class="mono">${cuaderno.puntos[k] ? `Récord ${cuaderno.puntos[k]}` : "Nuevo"}</i></a>`).join("")}<p class="pie">Los crímenes y los casos con víctimas no entran en los juegos.</p>`;
}
export function jugar(r, k) { if (!JUEGOS[k]) return menu(r); ({ donde, cierto, imagen })[k](r); }

function final(r, k, puntos, max) {
  salir(); const antes = +cuaderno.puntos[k] || 0, record = puntos > antes;
  if (record) { cuaderno.puntos[k] = puntos; guardar(); }
  document.dispatchEvent(new CustomEvent("hoja", { detail: "alta" }));
  const f = puntos / max;
  r.innerHTML = `<div class="final">${ic("trophy")}<h1>${puntos} de ${max}</h1><p>${f > .8 ? "Podrías escribir tú las fichas." : f > .5 ? "Buen olfato." : "El misterio te ha ganado esta vez."}${record && antes ? " Nuevo récord." : ""}</p><div class="acciones"><button type="button" class="acc" data-otra>${ic("shuffle")}<span>Otra partida</span></button><a class="acc" href="#/jugar">${ic("dices")}<span>Otros juegos</span></a></div></div>`;
  r.querySelector("[data-otra]").onclick = () => jugar(r, k);
}
/** Preguntas de opción: `ops` devuelve [[valor, etiqueta]], `ok` es el valor correcto. */
function preguntas(r, k, lista, dibujo, ops, ok) {
  let n = 0, p = 0;
  const pon = () => {
    if (n >= lista.length) return final(r, k, p, lista.length);
    const c = lista[n], o = ops(c);
    r.innerHTML = `<div class="marcador mono"><a href="#/jugar">${ic("x")}Salir</a><span>${n + 1}/${lista.length}</span><span>${p} aciertos</span></div>${dibujo(c)}<div class="opciones">${o.map(([v, t]) => `<button type="button" data-o="${esc(v)}">${esc(t)}</button>`).join("")}</div><div class="solucion"></div>`;
    r.querySelector(".opciones").onclick = (e) => {
      const b = e.target.closest("[data-o]"); if (!b || b.disabled) return;
      const bien = b.dataset.o === ok(c); if (bien) p++;
      r.querySelectorAll("[data-o]").forEach((x) => { x.disabled = true; if (x.dataset.o === ok(c)) x.classList.add("bien"); else if (x === b) x.classList.add("mal"); });
      const s = r.querySelector(".solucion");
      s.innerHTML = `<p><b>${bien ? "Correcto." : "No."}</b> ${esc(c.t)} ${ver(c.v)}</p><p>${esc(c.S)}</p><button type="button" class="btn ancho">${n < lista.length - 1 ? "Siguiente" : "Ver resultado"}</button>`;
      s.querySelector("button").onclick = () => { n++; pon(); r.closest("#panel").scrollTop = 0; };
      s.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
  };
  pon();
}
const GRUPO = { doc: "real", exp: "real", abi: "real", ley: "leyenda", fra: "engaño" };
function cierto(r) {
  const a = aptos().filter((c) => GRUPO[c.v]), g = (x, n) => barajar(a.filter((c) => GRUPO[c.v] === x)).slice(0, n);
  preguntas(r, "cierto", barajar([...g("real", 4), ...g("leyenda", 3), ...g("engaño", 3)]), (c) => `<h1>${esc(c.t)}</h1><p class="gancho">${esc(c.H)}</p><p>${esc(c.C)}</p>`,
    () => [["real", "Ocurrió de verdad"], ["leyenda", "Es una leyenda"], ["engaño", "Fue un engaño o un mito inventado"]], (c) => GRUPO[c.v]);
}
function imagen(r) {
  const a = aptos().filter((c) => c.i.length && !c.i[0].ctx);
  preguntas(r, "imagen", barajar(a).slice(0, 10), (c) => `<div class="foto-j"><img data-f="${propia(c)}" src="${esc(foto(c.i[0], 500))}" alt="Imagen del caso"></div>`,
    (c) => barajar([c, ...barajar(a.filter((o) => o !== c && o.i[0].f !== c.i[0].f)).sort((x, y) => (y.c === c.c) - (x.c === c.c)).slice(0, 3)]).map((o) => [o.id, o.t]), (c) => c.id);
}
function donde(r) {
  // Solo casos con lugar concreto. Se quitan del texto el municipio, la provincia y la comunidad para no dar la respuesta.
  const l = barajar(aptos().filter((c) => c.pr !== "z")).slice(0, 5); let n = 0, p = 0;
  document.body.classList.add("jugando");
  const tapa = (c) => [c.m, c.p, c.ca, ...c.m.split(/[\s-]+/).filter((x) => x.length > 4)].reduce((s, x) => s.replace(new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "▇▇▇"), `${c.t}. ${c.H}`);
  capaJuego = L.layerGroup().addTo(mapa);
  const pon = () => {
    if (n >= l.length) return final(r, "donde", p, l.length * 20);
    const c = l[n]; capaJuego.clearLayers(); encuadrar(ZONAS[c.ca === "Canarias" ? "canarias" : c.ca === "Baleares" ? "baleares" : "peninsula"]);
    document.dispatchEvent(new CustomEvent("hoja", { detail: "baja" }));
    r.innerHTML = `<div class="marcador mono"><a href="#/jugar">${ic("x")}Salir</a><span>${n + 1}/${l.length}</span><span>${p} puntos</span></div><p class="gancho">${esc(tapa(c))}</p><p class="pie">${esMovil() ? "Toca" : "Pulsa"} en el mapa donde creas que ocurrió.</p>`;
    pedirPunto((q) => {
      pedirPunto((_) => {}); const d = km(q, c), g = Math.max(0, Math.round(20 * (1 - d / 350))); p += g;
      L.polyline([[q.lat, q.lon], [c.lat, c.lon]], { className: "traza ambar", dashArray: "3 8" }).addTo(capaJuego);
      L.circleMarker([q.lat, q.lon], { radius: 7, className: "traza lleno ambar", fillOpacity: 1 }).addTo(capaJuego); L.circleMarker([c.lat, c.lon], { radius: 9, className: "traza lleno cian", fillOpacity: 1 }).bindTooltip(esc(c.m), { permanent: true, direction: "top", className: "globo" }).addTo(capaJuego);
      r.innerHTML = `<div class="marcador mono"><span>${n + 1}/${l.length}</span><span>${p} puntos</span></div><h1>${esc(c.m)}, ${esc(c.p)}</h1><p><b class="mono">${num(d)} km</b> de diferencia: <b class="mono">+${g}</b> puntos</p><button type="button" class="btn ancho">${n < l.length - 1 ? "Siguiente" : "Ver resultado"}</button><p>${esc(c.t)} ${ver(c.v)}</p>`;
      r.querySelector("button").onclick = () => { n++; pon(); };
    });
  };
  pon();
}
