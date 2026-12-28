// Datos del usuario guardados en el navegador.
// Fase 1: preferencias (tema, capa del mapa, ajustes del pase) en localStorage.
// Favoritos, visitados, notas, diario y fotos propias van a IndexedDB (db.js).

import { ATLAS } from "../atlas/atlas.js";

const PREFIJO = ATLAS.id + ":";

export const usuario = {
  /** Lee un valor guardado (o 'defecto'). */
  leer(clave, defecto = null) {
    try {
      const v = localStorage.getItem(PREFIJO + clave);
      return v === null ? defecto : JSON.parse(v);
    } catch { return defecto; }
  },
  /** Guarda un valor (se ignora si el navegador no deja, p. ej. en modo privado estricto). */
  guardar(clave, valor) {
    try { localStorage.setItem(PREFIJO + clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
  },
};
