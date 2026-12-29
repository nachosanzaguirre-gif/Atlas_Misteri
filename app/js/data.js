// Carga de datos y utilidades comunes (colores, imágenes de Commons, textos normalizados, distancias).
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

export const COLORES = ATLAS.categorias;
const COLOR_EXTRA = ["#2dd4bf", "#e879f9", "#a3e635", "#f472b6", "#60a5fa", "#fcd34d"];

/** Color de una categoría (por nombre). */
export function colorCategoria(nombre) {
  if (COLORES[nombre]) return COLORES[nombre];
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLOR_EXTRA[h % COLOR_EXTRA.length];
}

/** Texto en minúsculas, sin tildes ni signos: para buscar. */
export function normaliza(s) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();
}

/** Distancia en km entre dos puntos. */
export function km(la1, lo1, la2, lo2) {
  const r = Math.PI / 180, x = (lo2 - lo1) * r * Math.cos(((la1 + la2) / 2) * r), y = (la2 - la1) * r;
  return 6371 * Math.hypot(x, y);
}

// ---------- fotos de WikiBurgos ----------
// Unas pocas fotos proceden de WikiBurgos (Diputación de Burgos, CC BY-SA 3.0) y no están en Commons.
// Se reconocen por el prefijo del nombre y se sirven desde el propio atlas (app/fotos/wikiburgos).
const WB = "WikiBurgos:";
const deWB = (e) => !!e.f && e.f.startsWith(WB);

/** Nombre del sitio de origen de la foto, para los créditos. */
export const sitioFoto = (e) => e.il ? "Ilustración editorial del Atlas" : (deWB(e) ? "WikiBurgos" : "Wikimedia Commons");

// ---------- imágenes de Wikimedia Commons ----------
// Wikimedia solo sirve miniaturas en anchos estándar (mediawiki.org/wiki/Common_thumbnail_sizes);
// cualquier otro ancho pedido directamente se rechaza. Nunca pedimos más que el ancho original.
export const ANCHOS = [120, 250, 330, 500, 960, 1280, 1920];
const BASE = "https://upload.wikimedia.org/wikipedia/commons/";

/** Miniatura guardada con la propia aplicación (app/fotos/<id>.webp): también sirve de repuesto si falla Commons. */
const RESERVA = new Map();
const miniatura = (e) => `fotos/${encodeURIComponent(e.i)}.${e.il ? "svg" : "webp"}`;
export const repuesto = (url) => RESERVA.get(url);

/** URL de la imagen del elemento con al menos 'quiero' px de ancho (o la original si es menor). */
export function urlImagen(e, quiero) {
  if (!e.f) return "";
  if (e.il) return miniatura(e);
  if (!e.mi) return urlRemota(e, quiero);
  if (quiero <= 330) return miniatura(e);
  const u = urlRemota(e, quiero);
  RESERVA.set(u, miniatura(e));
  return u;
}
function urlRemota(e, quiero) {
  if (deWB(e)) return `fotos/wikiburgos/${quiero <= 330 ? "330/" : ""}${encodeURIComponent(e.f.slice(WB.length))}`;
  const f = encodeURIComponent(e.f).replace(/%2C/g, ",").replace(/%28/g, "(").replace(/%29/g, ")");
  const ext = e.f.split(".").pop().toLowerCase();
  const raster = ["jpg", "jpeg", "png", "gif", "webp"].includes(ext);
  let paso = ANCHOS.find((a) => a >= quiero) || ANCHOS[ANCHOS.length - 1];
  if (e.w && paso >= e.w) {
    if (raster && !ATLAS.sinOriginales) return BASE + e.h + "/" + f;            // la original ya es pequeña
    paso = [...ANCHOS].reverse().find((a) => a < e.w) || ANCHOS[0];
  }
  if (ext === "tif" || ext === "tiff") return `${BASE}thumb/${e.h}/${f}/lossy-page1-${paso}px-${f}.jpg`;
  if (ext === "svg") return `${BASE}thumb/${e.h}/${f}/${paso}px-${f}.png`;
  return `${BASE}thumb/${e.h}/${f}/${paso}px-${f}`;
}

/** Página original del fichero, en Commons o en WikiBurgos. */
export const urlCommons = (e) => deWB(e)
  ? "https://www.wikiburgos.es/wiki/Archivo:" + encodeURIComponent(e.f.slice(WB.length))
  : "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(e.f);

// ---------- carga ----------
/** Descarga y prepara los datos. Añade a cada elemento campos derivados (prefijo _). */
export async function cargarDatos() {
  const [d, rutas, adv, wx] = await Promise.all([
    fetch("data/elementos.json").then((r) => r.json()),
    fetch("data/rutas.json").then((r) => r.json()),
    // Advocación e iconografía deducidas (fase 3); si faltara, la app funciona sin ellas
    fetch("data/advocacion.json").then((r) => r.json()).catch(() => null),
    // Protección, Lista Roja y maestros de Wikidata (fase 3)
    fetch("data/wikidata_extra.json").then((r) => r.json()).catch(() => null),
  ]);
  const T = d.tablas, SIN_FECHA = 9999;
  // Valor para ordenar: el siglo en romanos («XII» → 12) o el año («1980», «Años 80 (1980)» → 1980)
  const ordSiglo = (s) => {
    if (/\d/.test(s)) return +(s.match(/\d{3,4}/) || s.match(/\d+/))[0];
    const romanos = { I: 1, V: 5, X: 10, L: 50, C: 100 };
    let n = 0, prev = 0;
    for (const ch of [...s].reverse()) { const v = romanos[ch] || 0; n += v < prev ? -v : v; prev = Math.max(prev, v); }
    return n || SIN_FECHA; // «Sin fecha» al final
  };
  // Con «epoca.lista», los periodos tienen nombre propio y van en ese orden
  const LISTA = ATLAS.epoca.lista;
  // Una ficha puede llevar dos siglos seguidos («XII-XIII»): cuenta en los dos y se ordena entre ambos
  T.sigloPartes = T.siglo.map((s) => (s === "Sin fecha" ? [] : LISTA ? [s] : s.split("-")));
  T.sigloNum = T.siglo.map((s, i) => {
    if (LISTA) return LISTA.includes(s) ? LISTA.indexOf(s) : SIN_FECHA;
    const p = T.sigloPartes[i].map(ordSiglo); return p.length ? p.reduce((a, b) => a + b, 0) / p.length : SIN_FECHA; });
  d.elementos.forEach((e, i) => {
    e._i = i;
    e._col = MARCA ? `var(--fx-${MARCA.id}-${e.x[MARCA.id]})` : colorCategoria(T.cat[e.c]);
    e._hex = MARCA ? colorFaceta(MARCA, e.x[MARCA.id]) : e._col;   // para donde no valen las variables de CSS
    e._z = e.z !== undefined ? [e.z] : [];   // rutas y zonas a las que pertenece
    e._verif = !e.av;
    e._adv = adv ? adv.a[i] : -1;          // índice en T.adv, -1 si no se deduce
    e._ico = adv ? adv.i[i] : [];          // índices en T.ico
    const x = wx?.e[e.i];                  // datos extra de Wikidata
    e._pr = x?.p ?? -1; e._prl = x?.pl || []; e._lr = x?.lr || ""; e._cr = x?.c || [];
  });
  T.pr = wx ? wx.pr : []; T.cr = wx ? wx.cr : [];
  T.adv = adv ? adv.adv : []; T.ico = adv ? adv.ico : [];
  detalle.elementos = d.elementos;
  // Rutas con sus paradas escritas (p: identificadores): una ficha puede estar en varias
  const porId = new Map(d.elementos.map((e) => [e.i, e]));
  for (const r of rutas) {
    if (!r.p) continue;
    const P = r.p.map((id) => porId.get(id)).filter(Boolean);
    r._p = P.map((e) => e._i);
    for (const e of P) if (!e._z.includes(r.z)) e._z.push(r.z);
    r.g ||= P.map((e) => [e.la, e.lo]);
    r.km ??= P.reduce((s, e, k) => s + (k ? km(P[k - 1].la, P[k - 1].lo, e.la, e.lo) : 0), 0);
  }
  return { tablas: T, elementos: d.elementos, rutas, version: d.version, generado: d.generado };
}

// ---------- segunda parte de las fichas (atlas con «detalle: true») ----------
let esperaDetalle = null;
/** Textos largos, fuentes y galería de cada ficha, por su identificador. Se piden una vez; si fallan, la siguiente llamada reintenta. */
export function cargarDetalle() {
  if (!ATLAS.detalle) return Promise.resolve({});
  return esperaDetalle ||= fetch("data/detalle.json").then((r) => { if (!r.ok) throw new Error("detalle: " + r.status); return r.json(); }).then((d) => {
    detalle.datos = d;
    for (const e of detalle.elementos || []) e._txt = undefined;   // el buscador también mira estos textos
    return d;
  }).catch((e) => { esperaDetalle = null; throw e; });
}
export const detalle = { datos: null, elementos: null };

/** Texto normalizado para buscar (nombre, lugar, tipo y descripción). Se calcula la primera vez que hace falta
 * o en reposo tras el arranque, para no retrasar la primera pintura. */
export function textoBusqueda(e, T) {
  if (e._txt === undefined) {
    e._txt = normaliza([e.n, e.m, T.prov[e.p], T.ccaa[e.ca], T.sub[e.s], e.ce, e.lu, ...(e.tg || []), ...textoFacetas(e)].join(" "));
    e._txtd = normaliza([e.d, propio.buscar?.(e, detalle.datos?.[e.i])].filter(Boolean).join(" "));
  }
  return e;
}

/** Cede el turno al navegador (para trocear trabajo largo sin bloquear la página). */
export const cederTurno = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((ok) => setTimeout(ok, 0)));

/** Prepara en lotes pequeños los textos de búsqueda de todos los elementos, cuando el navegador está libre. */
export async function prepararTextosEnReposo(E, T) {
  const reposo = (cb) => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(() => cb({ timeRemaining: () => 8 }), 50));
  let k = 0;
  while (k < E.length) {
    await new Promise((ok) => reposo((d) => {
      const fin = performance.now() + Math.max(6, Math.min(d.timeRemaining(), 12));
      while (k < E.length && performance.now() < fin) textoBusqueda(E[k++], T);
      ok();
    }));
  }
}

// ---------- facetas: clasificaciones propias de un atlas (gravedad, justicia…), en atlas.js ----------
export const FACETAS = ATLAS.facetas || [];
/** La faceta que da color a los marcadores; sin ella, lo da la categoría. */
export const MARCA = FACETAS.find((f) => f.marcador);
export const valorFaceta = (f, clave) => f.valores.find((v) => String(v[0]) === String(clave));
/** Color de un valor en un tema («claro» u «oscuro»). */
export const colorFaceta = (f, clave, tema = "claro") => { const c = valorFaceta(f, clave)?.[2] || "#64748b"; return typeof c === "string" ? c : c[tema === "oscuro" ? 1 : 0]; };
const textoFacetas = (e) => FACETAS.map((f) => valorFaceta(f, e.x?.[f.id])?.[1]);

/** «siglo XII» o, si la fuente duda entre dos seguidos, «siglos XII-XIII». Los periodos con nombre van tal cual. */
export const conSiglo = (s) => ATLAS.epoca.lista ? s : `${s.includes("-") ? ATLAS.epoca.varias : ATLAS.epoca.una} ${s}`;

/** Época en corto: «s. XII», el nombre del periodo o, si los datos lo llevan, el año. */
export const cortaSiglo = (s) => (ATLAS.epoca.lista ? s : `${ATLAS.epoca.corta} ${s}`);
export const textoAnio = (y) => (y < 0 ? `${-y} a. C.` : String(y));
export const fechaCorta = (e, T) => ATLAS.epoca.lista && e.y !== undefined ? textoAnio(e.y) : T.siglo[e.si] === "Sin fecha" ? "sin fecha" : cortaSiglo(T.siglo[e.si]);
/** ¿Puede salir en juegos, relatos y selecciones automáticas? Los datos lo niegan con nj: 1. */
export const paraJugar = (e) => !e.nj;

/** Texto «Municipio, Provincia (Comunidad)». */
export function lugar(e, T) {
  const p = T.prov[e.p], ca = T.ccaa[e.ca];
  return [e.m && e.m !== p ? e.m : null, p, ca && ca !== p ? ca : null].filter(Boolean).join(", ");
}

/** Escapa texto para insertarlo como HTML. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Primera letra en mayúscula. */
export const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
