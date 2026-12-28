// Compatibilidad con lo que usaban los atlas anteriores a la plantilla: direcciones «#/caso/…» y cuaderno en localStorage.
import { estado, emit } from "./store.js";
import { usuario } from "./usuario.js";
import { importarCuaderno } from "./db.js";
import { ATLAS } from "../atlas/atlas.js";

/** «#/caso/x» → «#e=x» y «#/ruta/x» → «#z=x». El resto son acciones del menú: se devuelven aparte. */
const ACCIONES = { casos: "lista", rutas: "rutas", tiempo: "tiempo", jugar: "quiz", cuaderno: "mis", cronicas: "cronicas", noche: "cronicas", datos: "estadisticas", cerca: "cerca", acerca: "acerca", azar: "azar" };
export function traducir(hash) {
  const m = /^#\/([^/]*)\/?(.*)$/.exec(hash); if (!m) return null;
  const v = decodeURIComponent(m[2]);
  if (m[1] === "caso" && v) return { hash: "#e=" + encodeURIComponent(v) };
  if (m[1] === "ruta" && v === "mia") return { hash: "", accion: "ruta-favoritos" };
  if (m[1] === "ruta" && v) return { hash: "#z=" + encodeURIComponent(v), ruta: v };
  return { hash: "", accion: ACCIONES[m[1]], juego: m[1] === "jugar" ? v : "" };
}
export function irA(t) {
  if (t.ruta) { const r = estado.datos.rutas.find((x) => x.id === t.ruta); if (r) emit("elegirRuta", r.z); }
  else if (t.accion === "quiz" && t.juego) emit("juego", t.juego);
  else if (t.accion === "lista") document.querySelector("#barra [data-seccion=lista]")?.click();
  else if (t.accion) emit("accion", t.accion);
}

/** Pasa una sola vez el cuaderno antiguo (favoritos, lecturas, visitas, notas, votos y récords) a «Mi atlas». No borra el original. */
export async function heredarCuaderno() {
  if (!ATLAS.cuadernoAnterior || usuario.leer("cuadernoHeredado", false)) return;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(ATLAS.cuadernoAnterior)); } catch { /* sin almacenamiento o dañado */ }
  if (d && typeof d === "object") {
    await importarCuaderno(d);
    if (d.tema === "oscuro") usuario.guardar("temaElegido", "oscuro");
    if (d.calor && typeof d.calor === "object") usuario.guardar("calor", { on: !!d.calor.on, puntos: d.calor.puntos !== false, modo: d.calor.modo === "densidad" ? "casos" : d.calor.modo });
  }
  usuario.guardar("cuadernoHeredado", true);
}
