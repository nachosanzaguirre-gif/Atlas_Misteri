// Datos del atlas, estado de los filtros y cuaderno guardado en el dispositivo.
export const CATS = {
  ovni: ["Ovnis", "orbit"], casas: ["Casas y fantasmas", "ghost"], criaturas: ["Criaturas y mitos", "paw-print"],
  brujeria: ["Brujería e Inquisición", "flame"], fe: ["Milagros y reliquias", "church"], crimen: ["Crímenes", "fingerprint"],
  desapariciones: ["Desapariciones", "route"], tesoros: ["Tesoros", "gem"], arqueologia: ["Arqueología", "landmark"],
  historia: ["Enigmas de la historia", "scroll-text"], simbolos: ["Símbolos y templarios", "eye"], leyendas: ["Leyendas", "sparkles"],
  pueblos: ["Pueblos perdidos", "house"], naturaleza: ["Naturaleza insólita", "mountain"], fraudes: ["Fraudes célebres", "drama"],
};
// clave: [nombre, clase de color, explicación]
export const VERS = {
  doc: ["Documentado", "cian", "Ocurrió y hay pruebas. Puede quedar alguna incógnita."],
  exp: ["Explicado", "verde", "Hay una explicación sólida y aceptada."],
  ley: ["Leyenda", "gris", "Relato tradicional o literario. No consta como hecho."],
  fe: ["Cuestión de fe", "claro", "Depende de la creencia. Contamos la historia y los estudios que haya."],
  dis: ["En disputa", "ambar", "Los especialistas no se ponen de acuerdo."],
  abi: ["Sin resolver", "naranja", "Hechos reales sin una respuesta demostrada."],
  fra: ["Fraude o mito falso", "rojo", "Se ha demostrado que es una invención o un engaño."],
};
export const EPOCAS = [["Prehistoria", -1e9, -1200], ["Antigüedad", -1200, 500], ["Edad Media", 500, 1492], ["Siglos XVI y XVII", 1492, 1700],
  ["Siglo XVIII", 1700, 1800], ["Siglo XIX", 1800, 1900], ["Siglo XX", 1900, 2000], ["Siglo XXI", 2000, 1e9]];

export let casos = [], rutas = [], porId = new Map();
export const sinTildes = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export async function cargar() {
  const leer = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
  [casos, rutas] = await Promise.all([leer("/data/casos.json"), leer("/data/rutas.json")]);
  for (const c of casos) {
    porId.set(c.id, c);
    c.tt = sinTildes(c.t);
    c.bus = sinTildes([c.t, c.m, c.p, c.ca, CATS[c.c][0], VERS[c.v][0], c.tags.join(" "), c.H, c.C].join(" "));
  }
}
/** Segunda parte de las fichas (hechos, enlaces, galería). Se pide una sola vez; si falla, la siguiente llamada reintenta. */
export const detalle = { listo: false, espera: null };
export function cargarDetalle() {
  return detalle.espera ||= fetch("/data/detalle.json").then((r) => { if (!r.ok) throw new Error(`detalle: ${r.status}`); return r.json(); }).then((d) => {
    for (const c of casos) { Object.assign(c, d[c.id] || { S: "", P: "", e: [], r: [] }); c.bus += " " + sinTildes(c.S); }
    detalle.listo = true;
  }).catch((e) => { detalle.espera = null; throw e; });
}

/* ---- Filtros ---- */
export const filtro = { q: "", c: new Set(), v: new Set(), ca: "", ep: -1, foto: false, sinSens: false, guardados: false, nuevos: false };
export function filtrar() {
  const ps = sinTildes(filtro.q).split(/\s+/).filter(Boolean);
  const r = casos.filter((c) => (!filtro.c.size || filtro.c.has(c.c)) && (!filtro.v.size || filtro.v.has(c.v)) &&
    (!filtro.ca || c.ca === filtro.ca) && (filtro.ep < 0 || (c.y >= EPOCAS[filtro.ep][1] && c.y < EPOCAS[filtro.ep][2])) &&
    (!filtro.foto || c.i.length) && (!filtro.sinSens || !c.s) && (!filtro.guardados || cuaderno.fav[c.id]) &&
    (!filtro.nuevos || !cuaderno.leido[c.id]) && ps.every((p) => c.bus.includes(p)));
  if (ps.length) { const p = (c) => (ps.every((x) => c.tt.includes(x)) ? 0 : 1); r.sort((a, b) => p(a) - p(b)); }
  return r;
}
export const nFiltros = () => filtro.c.size + filtro.v.size + !!filtro.ca + (filtro.ep >= 0) + filtro.foto + filtro.sinSens + filtro.guardados + filtro.nuevos;
export function limpiarFiltros() {
  Object.assign(filtro, { q: "", ca: "", ep: -1, foto: false, sinSens: false, guardados: false, nuevos: false });
  filtro.c.clear(); filtro.v.clear();
}

/* ---- Cuaderno (solo en este dispositivo) ---- */
const CLAVE = "atlas-misterio";
const VACIO =  { fav: {}, leido: {}, visto: {}, nota: {}, voto: {}, puntos: {}, fondo: "auto", tema: "claro" };
const MAPAS = ["fav", "leido", "visto", "nota", "voto", "puntos"];
const esObjeto = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const validar = (d) => {
  const r = structuredClone(VACIO);
  if (!esObjeto(d)) return r;
  for (const k of MAPAS) if (esObjeto(d[k])) r[k] = d[k];
  if (typeof d.fondo === "string" && ["auto", "ign", "foto", "osm"].includes(d.fondo)) r.fondo = d.fondo;
  if (d.tema === "claro" || d.tema === "oscuro") r.tema = d.tema;
  
  return r;
};
export let cuaderno = validar(null);
try { cuaderno = validar(JSON.parse(localStorage.getItem(CLAVE))); } catch { /* sin almacenamiento: se usa en memoria */ }
export function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(cuaderno)); return true; } catch { return false; } }
/** Aplica el modo claro u oscuro. index.html hace lo mismo antes de pintar, para que no parpadee. */
export function ponerTema() {
  document.documentElement.dataset.tema = cuaderno.tema;
  const meta = document.querySelector("meta[name=theme-color]");
  if (meta) meta.content = cuaderno.tema === "oscuro" ? "#020617" : "#ffffff";
}
export function exportarCuaderno() {
  return { formato: "atlas-cuaderno", atlas: CLAVE, version: 1, creado: new Date().toISOString(), datos: structuredClone(cuaderno) };
}
/** Acepta copias nuevas y cuadernos antiguos sin envoltorio. Por defecto une datos sin borrar. */
export function importar(texto, modo = "unir") {
  const archivo = typeof texto === "string" ? JSON.parse(texto) : texto;
  const d = archivo?.formato === "atlas-cuaderno" ? archivo.datos : archivo; // compatibilidad con copias antiguas
  if (archivo?.formato === "atlas-cuaderno" && (archivo.atlas !== CLAVE || archivo.version !== 1)) throw new Error("La copia pertenece a otro atlas o tiene una versión incompatible.");
  if (!esObjeto(d) || !MAPAS.some(k => esObjeto(d[k]))) throw new Error("El archivo no contiene un cuaderno válido.");
  const entrante = validar(d);
  let siguiente;
  if (modo === "reemplazar") siguiente = entrante;
  else {
    siguiente = validar(cuaderno);
    for (const k of MAPAS) siguiente[k] = { ...siguiente[k], ...entrante[k] };
    siguiente.fondo = entrante.fondo || siguiente.fondo;
    siguiente.tema = entrante.tema || siguiente.tema;
    
  }
  try { localStorage.setItem(CLAVE, JSON.stringify(siguiente)); }
  catch { throw new Error("No hay espacio disponible para guardar la copia. No se ha sustituido el cuaderno actual."); }
  cuaderno = siguiente;
  ponerTema();
  return { favoritos: Object.keys(cuaderno.fav).length, leidos: Object.keys(cuaderno.leido).length, visitados: Object.keys(cuaderno.visto).length, notas: Object.keys(cuaderno.nota).length };
}

/* ---- Utilidades ---- */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
export const ic = (n, cl = "") => `<svg class="ic ${cl}" aria-hidden="true"><use href="/icons/sprite.svg#${n}"/></svg>`;
export const ver = (v) => `<span class="ver ${VERS[v][1]}">${VERS[v][0]}</span>`;
const ANCHOS = [120, 250, 330, 500, 960, 1280, 1920];
/** URL de una imagen de Wikimedia Commons al ancho estándar más cercano (o el original si es más pequeño). */
export function foto(i, ancho) {
  const f = encodeURIComponent(i.f.replace(/ /g, "_")), p = `${i.u[0]}/${i.u}/${f}`;
  const a = ANCHOS.find((x) => x >= ancho) || 1920;
  return a >= i.w ? `https://upload.wikimedia.org/wikipedia/commons/${p}` : `https://thumb.wikimedia.org/wikipedia/commons/thumb/${p}/${a}px-${f}`;
}
export const enlaceFoto = (i) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(i.f.replace(/ /g, "_"))}`;
export function km(a, b) {
  const p = Math.PI / 180, h = Math.sin((b.lat - a.lat) * p / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin((b.lon - a.lon) * p / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const num = (n) => Math.round(n).toLocaleString("es-ES");
export const azar = (a) => a[Math.floor(Math.random() * a.length)];
export function barajar(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** El caso del día es el mismo para todos: depende solo de la fecha local. */
export function casoDelDia(d = new Date()) {
  const l = casos.filter((c) => !c.s && c.i.length), n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  return l[(n * 97) % l.length];
}
let tAviso;
export function aviso(t) {
  const a = document.getElementById("aviso"); a.textContent = t; a.classList.add("on");
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("on"), 3200);
}
/** Si una imagen de Commons falla se reintenta dos veces; después se usa la miniatura propia (data-f) o se oculta. */
document.addEventListener("error", (e) => {
  const i = e.target; if (i.tagName !== "IMG" || i.dataset.f === undefined) return;
  const n = +(i.dataset.n || 0); i.dataset.n = n + 1;
  if (n < 2 && navigator.onLine && i.src.includes("wikimedia")) { const u = i.src; setTimeout(() => { i.src = ""; i.src = u; }, 900 * (n + 1)); }
  else if (i.dataset.f && !i.src.endsWith(i.dataset.f)) i.src = i.dataset.f; else i.classList.add("rota");
}, true);
/** Miniatura propia de la primera imagen, guardada con la aplicación. */
export const propia = (c) => `/fotos/${c.id}.webp`;
export const mini = (c) => `<span class="mini">${ic(CATS[c.c][1])}${c.i[0] ? `<img data-f src="${propia(c)}" alt="" loading="lazy" decoding="async">` : ""}</span>`;
export const fila = (c, extra = "") => `<a class="fila" href="#/caso/${c.id}" data-id="${c.id}">${mini(c)}<span class="txt"><b>${esc(c.t)}</b><small>${esc(c.m)} · ${esc(c.p)}${extra}</small>${ver(c.v)}</span>${cuaderno.leido[c.id] ? ic("check", "leido") : ""}</a>`;
