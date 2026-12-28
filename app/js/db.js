// Datos del usuario en IndexedDB: marcas (favorito, quiero ir, visitado, nota), rutas propias,
// diario de viaje y fotos propias. Todo se queda en el navegador; se puede exportar e importar en JSON.
import { estado, emit } from "./store.js";

import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";

const NOMBRE = ATLAS.id, VERSION = 1;
export const ALMACENES = ["marcas", "rutas", "diario", "fotos"];
let db = null;

/** Abre (o crea) la base de datos. */
function abrir() {
  if (db) return Promise.resolve(db);
  return new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const a of ALMACENES) if (!d.objectStoreNames.contains(a)) d.createObjectStore(a, { keyPath: "id" });
    };
    r.onsuccess = () => { db = r.result; ok(db); };
    r.onerror = () => mal(r.error);
  });
}

/** Ejecuta una operación en un almacén y devuelve su resultado. */
async function op(almacen, modo, fn) {
  const d = await abrir();
  return new Promise((ok, mal) => {
    const tx = d.transaction(almacen, modo);
    const req = fn(tx.objectStore(almacen));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = () => mal(tx.error);
    tx.onabort = () => mal(tx.error);     // sin espacio, el navegador anula la operación al final
  });
}

export const leer = (a, id) => op(a, "readonly", (s) => s.get(id));
export const todos = (a) => op(a, "readonly", (s) => s.getAll());
export const guardar = (a, obj) => op(a, "readwrite", (s) => s.put(obj));
export const borrar = (a, id) => op(a, "readwrite", (s) => s.delete(id));
export const vaciar = (a) => op(a, "readwrite", (s) => s.clear());

/** Identificador corto y único. */
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- marcas ----------
/** Carga las marcas en memoria (estado.marcas: Map id del elemento -> marca). */
export async function cargarMarcas() {
  estado.marcas = new Map();
  try {
    for (const m of await todos("marcas")) estado.marcas.set(m.id, m);
  } catch (e) { console.warn("IndexedDB no disponible:", e); }
  emit("marcas");
}

/** Cambia una marca de un elemento: campo = fav | quiero | visto | nota | fotos (identificadores de sus fotos propias). */
export async function marcar(idElem, campo, valor) {
  const m = { ...(estado.marcas.get(idElem) || { id: idElem }) };
  m[campo] = valor;
  if (campo === "visto") m.fechaVisto = valor ? new Date().toISOString().slice(0, 10) : undefined;
  m.cambio = Date.now();
  const vacia = !m.fav && !m.quiero && !m.visto && !m.nota && !m.leido && !m.voto && !m.fotos?.length;
  // Persistir primero: si IndexedDB falla, no dejamos el estado en memoria fingiendo que se guardó.
  if (vacia) { await borrar("marcas", idElem); estado.marcas.delete(idElem); }
  else { await guardar("marcas", m); estado.marcas.set(idElem, m); }
  emit("marcas", idElem);
  return m;
}

// ---------- copia de seguridad ----------
const aDataURL = (blob) => new Promise((ok, mal) => {
  const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error || new Error("No se pudo leer una foto"));
  r.readAsDataURL(blob);
});
const deDataURL = async (u) => {
  if (typeof u !== "string" || !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(u)) throw new Error("Una foto de la copia no tiene un formato válido.");
  const r = await fetch(u); if (!r.ok) throw new Error("No se pudo recuperar una foto de la copia.");
  return r.blob();
};

/** Devuelve todos los datos del usuario. La copia incluye fotos propias y metadatos de versión. */
export async function exportarTodo() {
  const copia = { formato: ATLAS.copia + "-backup", app: ATLAS.copia, version: 2, fecha: new Date().toISOString(), almacenes: {} };
  for (const a of ALMACENES) {
    const filas = await todos(a);
    copia.almacenes[a] = a === "fotos"
      ? await Promise.all(filas.map(async (f) => ({ ...f, blob: await aDataURL(f.blob) })))
      : filas;
  }
  return copia;
}

function validarCopia(copia) {
  if (!copia || typeof copia !== "object" || copia.app !== ATLAS.copia) throw new Error(`El fichero no es una copia del ${ATLAS.nombre}`);
  const datos = copia.almacenes || copia; // compatibilidad con el formato anterior, versión 1
  if (copia.formato && copia.formato !== ATLAS.copia + "-backup") throw new Error("Formato de copia desconocido.");
  if (copia.version && ![1, 2].includes(copia.version)) throw new Error("Esta versión de copia no es compatible.");
  const preparados = {};
  for (const a of ALMACENES) {
    const filas = datos[a];
    if (!Array.isArray(filas)) throw new Error(`La copia está incompleta: falta el almacén «${a}».`);
    const ids = new Set();
    for (const f of filas) {
      if (!f || typeof f !== "object" || typeof f.id !== "string" || !f.id.trim() || ids.has(f.id)) throw new Error(`Hay registros inválidos o duplicados en «${a}».`);
      ids.add(f.id);
    }
    preparados[a] = filas;
  }
  return preparados;
}

/** Importación atómica: valida y prepara todos los almacenes antes de modificar IndexedDB. */
export async function importarTodo(copia, modo = "unir") {
  if (!["unir", "reemplazar"].includes(modo)) throw new Error("Modo de restauración no válido.");
  const entrada = validarCopia(copia), preparados = {};
  for (const a of ALMACENES) {
    preparados[a] = a === "fotos"
      ? await Promise.all(entrada[a].map(async (f) => ({ ...f, blob: await deDataURL(f.blob) })))
      : entrada[a].map(f => structuredClone(f));
  }
  if (modo === "unir") {
    for (const a of ALMACENES) {
      const actuales = await todos(a), porId = new Map(actuales.map(f => [f.id, f]));
      for (const f of preparados[a]) {
        if (a === "marcas") {
          const anterior = porId.get(f.id);
          const fotos = [...new Set([...(anterior?.fotos || []), ...(f.fotos || [])])];
          porId.set(f.id, { ...anterior, ...f, ...(fotos.length ? { fotos } : {}) });
        } else if (a === "rutas" || a === "diario") {
          const anterior = porId.get(f.id);
          // En una unión, conservar la versión local si es igual o más reciente.
          if (!anterior || (Number(f.cambio) || 0) > (Number(anterior.cambio) || 0)) porId.set(f.id, f);
        } else if (!porId.has(f.id)) {
          // Las fotos son inmutables por ID; no sustituir una foto local en caso de colisión.
          porId.set(f.id, f);
        }
      }
      preparados[a] = [...porId.values()];
    }
  }
  // No se aceptan copias que dejen entradas o marcas apuntando a fotos inexistentes.
  // Se valida el estado final (también en modo unir) antes de abrir la transacción.
  const idsFotos = new Set(preparados.fotos.map(f => f.id));
  for (const [almacen, filas] of [["marcas", preparados.marcas], ["diario", preparados.diario]]) {
    for (const fila of filas) {
      if (fila.fotos === undefined) continue;
      if (!Array.isArray(fila.fotos) || fila.fotos.some(id => typeof id !== "string" || !idsFotos.has(id))) {
        throw new Error(`La copia contiene referencias a fotografías inexistentes en «${almacen}».`);
      }
    }
  }
  const d = await abrir();
  await new Promise((ok, mal) => {
    const tx = d.transaction(ALMACENES, "readwrite");
    for (const a of ALMACENES) {
      const s = tx.objectStore(a);
      if (modo === "reemplazar") s.clear();
      for (const f of preparados[a]) s.put(f);
    }
    tx.oncomplete = ok;
    tx.onerror = () => mal(tx.error || new Error("Falló la restauración."));
    tx.onabort = () => mal(tx.error || new Error("La restauración se canceló; IndexedDB no aplicó la transacción."));
  });
  await cargarMarcas();
  emit("datosUsuario");
  return Object.fromEntries(ALMACENES.map(a => [a, preparados[a].length]));
}

// ---------- cuaderno de los atlas anteriores a la plantilla ----------
/** ¿Es una copia del cuaderno antiguo de este atlas? Devuelve sus datos, o null. */
export function cuadernoDeCopia(d) {
  if (!ATLAS.cuadernoAnterior || !d || typeof d !== "object" || Array.isArray(d)) return null;
  if (d.formato === "atlas-cuaderno" && (d.atlas !== ATLAS.cuadernoAnterior || d.version !== 1)) return null;
  const datos = d.formato === "atlas-cuaderno" ? d.datos : d.formato || d.almacenes ? null : d;
  return datos && ["fav", "leido", "visto", "nota", "voto", "puntos"].some((k) => datos[k] && typeof datos[k] === "object" && !Array.isArray(datos[k])) ? datos : null;
}
/** Une un cuaderno antiguo con las marcas actuales (o las sustituye). Lo que ya hay en este dispositivo no se pierde al unir. */
export async function importarCuaderno(datos, modo = "unir") {
  const nuevas = new Map(modo === "unir" ? [...estado.marcas ?? []].map(([k, m]) => [k, { ...m }]) : []);
  const de = (id) => { if (!nuevas.has(id)) nuevas.set(id, { id, cambio: Date.now() }); return nuevas.get(id); };
  const lista = (k) => Object.entries(datos[k] && typeof datos[k] === "object" ? datos[k] : {}).filter(([id, v]) => id && v);
  for (const [id, v] of lista("fav")) { const m = de(id); m.fav = true; if (typeof v === "number") m.cambio = v; }
  for (const [id, v] of lista("leido")) de(id).leido ||= typeof v === "number" ? v : Date.now();
  for (const [id, v] of lista("visto")) { const m = de(id); if (!m.visto) { m.visto = true; m.fechaVisto = new Date(typeof v === "number" ? v : Date.now()).toISOString().slice(0, 10); } }
  for (const [id, v] of lista("nota")) { const m = de(id); if (typeof v === "string" && !m.nota?.includes(v)) m.nota = m.nota ? m.nota + "\n" + v : v; }
  for (const [id, v] of lista("voto")) if (typeof v === "string") de(id).voto ||= v;
  const d = await abrir();
  await new Promise((ok, mal) => {
    const tx = d.transaction("marcas", "readwrite"), s = tx.objectStore("marcas");
    if (modo === "reemplazar") s.clear();
    for (const m of nuevas.values()) s.put(m);
    tx.oncomplete = ok; tx.onerror = tx.onabort = () => mal(tx.error || new Error("No se pudo guardar el cuaderno."));
  });
  const P = modo === "unir" ? usuario.leer("records", {}) : {};
  for (const [k, v] of lista("puntos")) if (+v > (+P[ATLAS.juegoAnterior?.[k] || k] || 0)) P[ATLAS.juegoAnterior?.[k] || k] = +v;
  usuario.guardar("records", P);
  await cargarMarcas();
  emit("datosUsuario");
  return nuevas.size;
}
