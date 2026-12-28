// Estado central de la aplicación y bus de eventos.
// Los módulos no se llaman entre sí directamente: leen el estado de aquí y se avisan con emit/on.
// Así las funciones de las fases 2 y 3 pueden engancharse sin tocar las de la fase 1.

const oyentes = new Map();

export const estado = {
  datos: null,          // { tablas, elementos, rutas } — ver data.js
  filtrados: [],        // índices de elementos que pasan los filtros, en el orden de la lista
  seleccion: null,      // índice del elemento abierto en la ficha
  orden: "nombre",      // orden de la lista
  origen: null,         // [lat, lon] para ordenar por distancia («Cerca de mí»)
  lugar: null,          // { n, sub, la, lo, yo } punto elegido para «qué hay cerca» — ver lugares.js
  limitesMapa: null,    // L.LatLngBounds visibles (para el filtro «solo lo visible»)
};

/** Suscribe una función a un evento. Devuelve la función para darse de baja. */
export function on(evento, fn) {
  if (!oyentes.has(evento)) oyentes.set(evento, new Set());
  oyentes.get(evento).add(fn);
  return () => oyentes.get(evento).delete(fn);
}

/** Lanza un evento con un dato opcional. Los errores de un oyente no paran a los demás. */
export function emit(evento, dato) {
  for (const fn of oyentes.get(evento) || []) {
    try { fn(dato); } catch (e) { console.error(`[${evento}]`, e); }
  }
}

// Eventos usados:
//  "datos"        datos cargados
//  "filtros"      el usuario cambió un filtro (antes de recalcular)
//  "resultados"   nueva lista de filtrados
//  "seleccion"    { i, origen } se abre un elemento (origen: "mapa" | "lista" | "busqueda" | …)
//  "rutaElegida"  índice de zona o null
//  "vistaMapa"    el mapa se movió (para «solo lo visible»)
//  "tema"         "oscuro" | "claro" (claro por defecto)
