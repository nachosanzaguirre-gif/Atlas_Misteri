// Accesibilidad (texto grande, alto contraste, menos movimiento) y lectura en voz alta (speechSynthesis
// del navegador). La audioguía está en audioguia.js.
import { icono } from "./iconos.js";
import { estado, emit, on } from "./store.js";
import { esc, lugar, conSiglo, mayuscula, detalle } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { usuario } from "./usuario.js";
import { audioguiaActiva, textoLocucion } from "./audioguia.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

const voz = window.speechSynthesis;
const OPC = { grande: false, contraste: false, quieto: false, vel: 1, voz: "" };

/** Aplica las preferencias guardadas como clases en <html>. */
function aplicarPreferencias() {
  const o = { ...OPC, ...usuario.leer("accesibilidad", {}) };
  const h = document.documentElement;
  h.classList.toggle("texto-grande", o.grande);
  h.classList.toggle("alto-contraste", o.contraste);
  h.classList.toggle("sin-animacion", o.quieto);
  return o;
}

function vozEsp() {
  const o = { ...OPC, ...usuario.leer("accesibilidad", {}) };
  const voces = voz?.getVoices() || [];
  return voces.find((v) => v.name === o.voz) || voces.find((v) => v.lang === "es-ES") || voces.find((v) => v.lang.startsWith("es")) || null;
}

/** Texto breve de un elemento a partir de los datos de su ficha (sin enlaces ni notas técnicas). */
export function textoFicha(i) {
  const e = estado.datos.elementos[i], T = estado.datos.tablas;
  if (propio.voz) return [e.n + ".", ...propio.voz(e, detalle.datos?.[e.i] || {})].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const partes = [e.n + ".", T.sub[e.s] + " en " + lugar(e, T) + "."];
  if (T.siglo[e.si] !== "Sin fecha") partes.push(mayuscula(conSiglo(T.siglo[e.si])) + ".");
  if (e.d) partes.push(e.d.replace(/Wikidata la describe como:.*$/, "").replace(/[^.]*https?:\/\/\S+/g, "").replace(/Siglo según las categorías de Commons\./, "")
    .replace(/Fecha de inicio registrada en Wikidata: (\d+) \(siglo [IVXL]+\)\./, "Fecha de inicio: $1."));
  if (e.ce && !e.d?.includes(e.ce)) partes.push("Se conserva en " + e.ce + ".");
  if (e.av) partes.push("Los datos de esta ficha no están verificados a mano.");
  return partes.join(" ").replace(/\s+/g, " ").trim();
}

/** Parte un texto en trozos de una o varias frases: algunos navegadores cortan las lecturas largas. */
export function trozos(texto, max = 220) {
  const r = [];
  for (const f of texto.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) || [texto]) {
    if (r.length && (r[r.length - 1] + f).length <= max) r[r.length - 1] += f; else r.push(f);
  }
  return r.map((x) => x.trim()).filter(Boolean);
}

let turnoVoz = 0;
/** Lee un texto por trozos, desde el trozo dado. Se resuelve en true al terminar y en false si se corta o falla. */
export async function leer(texto, desde = 0, alEmpezarTrozo = () => {}) {
  if (!voz) { aviso("Este navegador no puede leer en voz alta"); return false; }
  const turno = ++turnoVoz, partes = trozos(texto);
  voz.cancel();
  const o = { ...OPC, ...usuario.leer("accesibilidad", {}) };
  for (let k = desde; k < partes.length; k++) {
    alEmpezarTrozo(k);
    const bien = await new Promise((ok) => {
      const u = new SpeechSynthesisUtterance(partes[k]);
      u.lang = "es-ES"; u.rate = o.vel; const v = vozEsp(); if (v) u.voice = v;
      u.onend = () => ok(true); u.onerror = () => ok(false);
      voz.speak(u);
    });
    if (!bien || turno !== turnoVoz) return false;
  }
  return true;
}
export const hayVoz = () => !!voz;
export const callar = () => { turnoVoz++; voz?.cancel(); };

const ESCUCHAR = `${icono("voz")}Escuchar`;

export function iniciarAccesibilidad() {
  aplicarPreferencias();
  on("accion", (a) => {
    if (a === "accesibilidad") abrirAjustes();
  });
  // Botón «Escuchar» en cada ficha
  on("fichaPintada", ({ i, cont }) => {
    cont.closest(".ficha").querySelector(".ficha-voz")?.remove();
    const b = document.createElement("button");
    b.className = "btn acc ficha-voz"; b.type = "button";
    b.innerHTML = ESCUCHAR; b.setAttribute("aria-label", "Leer la ficha en voz alta");
    b.onclick = () => {
      if (b.dataset.leyendo) { delete b.dataset.leyendo; b.innerHTML = ESCUCHAR; callar(); return; }
      b.dataset.leyendo = 1; b.innerHTML = "■ Parar";
      textoLocucion(i).then((t) => (b.dataset.leyendo ? leer(t.texto) : false)).then(() => { delete b.dataset.leyendo; b.innerHTML = ESCUCHAR; });
    };
    cont.closest(".ficha").querySelector(".mis-marcas").after(b);
  });
  on("seleccion", () => { if (!audioguiaActiva()) callar(); });
}

function abrirAjustes() {
  const o = aplicarPreferencias();
  const { cuerpo } = abrirCapa("accesibilidad", "Accesibilidad");
  const voces = (voz?.getVoices() || []).filter((v) => v.lang.startsWith("es"));
  cuerpo.innerHTML = `<div class="texto ajustes">
    <label class="interruptor"><input type="checkbox" data-k="grande"${o.grande ? " checked" : ""}> Texto grande</label>
    <label class="interruptor"><input type="checkbox" data-k="contraste"${o.contraste ? " checked" : ""}> Alto contraste</label>
    <label class="interruptor"><input type="checkbox" data-k="quieto"${o.quieto ? " checked" : ""}> Reducir animaciones</label>
    <h3>Lectura en voz alta</h3>
    ${voz ? `<label>Voz <select data-k="voz"><option value="">Automática (español)</option>${voces.map((v) => `<option${v.name === o.voz ? " selected" : ""}>${esc(v.name)}</option>`).join("")}</select></label>
    <label>Velocidad <input type="range" min="0.6" max="1.6" step="0.1" value="${o.vel}" data-k="vel"> <span class="num" data-v="vel">${o.vel}</span></label>
    <p><button class="btn chico" data-a="probar">Probar la voz</button></p>
    <p class="nota-peq">La voz es la del sistema: en el móvil puede que tengas que instalar la voz en español en los ajustes del teléfono.</p>`
    : '<p>Este navegador no tiene lectura en voz alta.</p>'}
    <h3>Audioguía</h3>
    <p>Elige qué recorrer y mira el título y el texto de cada parada antes de escucharla.</p>
    <p><button class="btn" data-a="audioguia">🎧 Abrir la audioguía</button></p></div>`;
  cuerpo.onchange = cuerpo.oninput = (ev) => {
    const k = ev.target.dataset.k; if (!k) return;
    const p = { ...OPC, ...usuario.leer("accesibilidad", {}) };
    p[k] = ev.target.type === "checkbox" ? ev.target.checked : k === "vel" ? +ev.target.value : ev.target.value;
    usuario.guardar("accesibilidad", p); aplicarPreferencias();
    if (k === "vel") cuerpo.querySelector('[data-v="vel"]').textContent = p.vel;
  };
  cuerpo.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "probar") leer(`Hola. Esta es la voz con la que se leerán las fichas del ${ATLAS.nombre}.`);
    else if (a === "audioguia") { document.getElementById("accesibilidad")?.remove(); emit("accion", "audioguia"); }
  };
}
