// Planificador de escapada de un día: desde un punto de partida, elige monumentos cercanos que quepan
// en las horas disponibles (tiempo de coche estimado + tiempo de visita), con horario y perfil de altitud.
// El tiempo de coche es una ESTIMACIÓN (línea recta × 1,3 a 60 km/h): no se usa ningún servicio de rutas,
// porque los servidores públicos gratuitos (OSRM / FOSSGIS) no garantizan su uso desde una web pública.
import { estado, emit, on } from "./store.js";
import { esc, km, urlImagen, lugar } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { mapa, lineaPropia } from "./mapa.js";
import { gpx } from "./exportar.js";
import { guardar, nuevoId } from "./db.js";
import { imprimirCuaderno } from "./imprimir.js";
import { altitudes, svgPerfil, kmAcumulados } from "./perfil.js";
import { ATLAS } from "../atlas/atlas.js";

const FACTOR = 1.3, KMH = 60;
const minutos = (kmRecta) => (kmRecta * FACTOR / KMH) * 60;
const hora = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;

export function iniciarPlanificador() {
  on("accion", (a) => { if (a === "escapada") abrir(); });
}

/** Calcula el itinerario. Devuelve { paradas: [{ i, llegada, salida, km }], kmTotal, vuelta }. */
export function planificar(origen, { horas, visita, inicio, volver, soloFoto, usarFiltros }) {
  const E = estado.datos.elementos;
  const base = usarFiltros ? estado.filtrados : E.map((e) => e._i);
  const presupuesto = horas * 60;
  // Candidatos razonables: los que caben ida y vuelta
  let cand = base.filter((i) => (!soloFoto || E[i].f) && 2 * minutos(km(origen[0], origen[1], E[i].la, E[i].lo)) + visita <= presupuesto);
  const paradas = []; let pos = origen, t = 0, kmTot = 0;
  const usados = new Set();
  while (true) {
    let mejor = -1, mejorCoste = Infinity;
    for (const i of cand) {
      if (usados.has(i)) continue;
      const d = km(pos[0], pos[1], E[i].la, E[i].lo), m = minutos(d);
      const vuelta = volver ? minutos(km(E[i].la, E[i].lo, origen[0], origen[1])) : 0;
      if (t + m + visita + vuelta > presupuesto) continue;
      // Preferimos lo cercano; ligera ventaja para lo verificado y con foto
      const coste = m * (E[i]._verif ? 1 : 1.15) * (E[i].f ? 1 : 1.3);
      if (coste < mejorCoste) { mejorCoste = coste; mejor = i; }
    }
    if (mejor < 0) break;
    const d = km(pos[0], pos[1], E[mejor].la, E[mejor].lo);
    t += minutos(d); kmTot += d;
    // Lo que está en el mismo sitio (a menos de 300 m) se visita en la misma parada
    const junto = cand.filter((j) => j !== mejor && !usados.has(j) && km(E[mejor].la, E[mejor].lo, E[j].la, E[j].lo) < 0.3);
    junto.forEach((j) => usados.add(j));
    paradas.push({ i: mejor, junto, llegada: inicio + t, salida: inicio + t + visita, km: d });
    t += visita; usados.add(mejor); pos = [E[mejor].la, E[mejor].lo];
    // Cuando ya hay paradas, solo seguimos con las cercanas al punto actual (evita saltos largos)
    cand = cand.filter((i) => km(pos[0], pos[1], E[i].la, E[i].lo) < 60);
  }
  const kmVuelta = volver && paradas.length ? km(pos[0], pos[1], origen[0], origen[1]) : 0;
  return { paradas, kmTotal: kmTot + kmVuelta, kmVuelta, fin: inicio + t + minutos(kmVuelta) };
}

function abrir() {
  const { cuerpo, cerrar } = abrirCapa("escapada", "Planificar una escapada de un día");
  const sel = estado.seleccion;
  cuerpo.innerHTML = `<form class="texto form-escapada">
    <fieldset><legend>Salida</legend>
      <label><input type="radio" name="origen" value="gps" checked> Mi ubicación</label>
      <label><input type="radio" name="origen" value="mapa"> Centro del mapa</label>
      ${sel !== null ? `<label><input type="radio" name="origen" value="sel"> ${esc(estado.datos.elementos[sel].n)}</label>` : ""}
    </fieldset>
    <div class="rejilla-form">
      <label>Hora de salida <input type="time" name="inicio" value="09:00" class="campo"></label>
      <label>Horas disponibles <input type="range" name="horas" min="2" max="12" value="8"> <span class="num" data-v="horas">8 h</span></label>
      <label>Minutos en cada sitio <input type="range" name="visita" min="10" max="90" step="5" value="30"> <span class="num" data-v="visita">30 min</span></label>
    </div>
    <label class="interruptor"><input type="checkbox" name="volver" checked> Volver al punto de salida</label>
    <label class="interruptor"><input type="checkbox" name="soloFoto" checked> Solo ${ATLAS.varios} con foto</label>
    <label class="interruptor"><input type="checkbox" name="usarFiltros"> Respetar los filtros actuales (${estado.filtrados.length.toLocaleString("es")} elementos)</label>
    <p><button class="btn" type="submit">Planificar</button></p>
    <p class="nota-peq">Los tiempos de coche son una estimación (distancia en línea recta × ${String(FACTOR).replace(".", ",")} a ${KMH} km/h), no una ruta por carretera. Para la ruta real, usa «Abrir en Google Maps».</p>
    <div data-res></div></form>`;
  const f = cuerpo.querySelector("form");
  f.oninput = (ev) => { const v = f.querySelector(`[data-v="${ev.target.name}"]`); if (v) v.textContent = ev.target.value + (ev.target.name === "horas" ? " h" : " min"); };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(f), modo = fd.get("origen");
    let origen;
    if (modo === "sel") origen = [estado.datos.elementos[sel].la, estado.datos.elementos[sel].lo];
    else if (modo === "mapa") { const c = mapa.getCenter(); origen = [c.lat, c.lng]; }
    else {
      try { origen = await new Promise((ok, mal) => navigator.geolocation.getCurrentPosition((p) => ok([p.coords.latitude, p.coords.longitude]), mal, { timeout: 15000, maximumAge: 300000 })); }
      catch { aviso("No se pudo obtener tu ubicación: uso el centro del mapa"); const c = mapa.getCenter(); origen = [c.lat, c.lng]; }
    }
    const [hh, mm] = (fd.get("inicio") || "09:00").split(":").map(Number);
    const op = { horas: +fd.get("horas"), visita: +fd.get("visita"), inicio: hh * 60 + mm, volver: !!fd.get("volver"), soloFoto: !!fd.get("soloFoto"), usarFiltros: !!fd.get("usarFiltros") };
    resultado(f.querySelector("[data-res]"), origen, planificar(origen, op), op, cerrar);
  };
}

function resultado(c, origen, plan, op, cerrar) {
  const { elementos: E, tablas: T } = estado.datos, P = plan.paradas;
  if (!P.length) { c.innerHTML = `<p class="vacio">No cabe ningún ${ATLAS.uno} con esas condiciones. Prueba con más horas o cambia el punto de salida.</p>`; lineaPropia(null); return; }
  const idx = P.map((p) => p.i), todos = P.flatMap((p) => [p.i, ...p.junto]);
  const linea = [origen, ...idx.map((i) => [E[i].la, E[i].lo]), ...(op.volver ? [origen] : [])];
  c.innerHTML = `<h3>Itinerario: ${P.length} paradas${todos.length > P.length ? ` (${todos.length} ${ATLAS.varios})` : ""}</h3>
    <p class="num">${hora(op.inicio)} → ${hora(plan.fin)} · ≈ ${(plan.kmTotal * FACTOR).toFixed(0)} km por carretera (estimado)</p>
    <ol class="itinerario">${P.map((p) => { const e = E[p.i]; return `<li><button type="button" data-i="${p.i}">
      ${e.f ? `<img src="${urlImagen(e, 120)}" crossorigin="anonymous" alt="">` : '<span class="sin"></span>'}
      <span><b>${esc(e.n)}</b><small>${esc(lugar(e, T))}</small><small class="num">${hora(p.llegada)}–${hora(p.salida)} · ${(p.km * FACTOR).toFixed(0)} km antes</small>
      ${p.junto.length ? `<small>En el mismo sitio: ${p.junto.map((j) => esc(E[j].n)).join(" · ")}</small>` : ""}</span></button></li>`; }).join("")}
      ${op.volver ? `<li class="vuelta num">Vuelta: ${(plan.kmVuelta * FACTOR).toFixed(0)} km · llegada ${hora(plan.fin)}</li>` : ""}</ol>
    <div class="acciones-ruta">
      <button type="button" class="btn chico" data-a="mapa">Ver en el mapa</button>
      <button type="button" class="btn chico" data-a="maps">Abrir en Google Maps</button>
      <button type="button" class="btn chico" data-a="guardar">Guardar en mis rutas</button>
      <button type="button" class="btn chico plano" data-a="pase">▶ Pase</button>
      <button type="button" class="btn chico plano" data-a="gpx">GPX</button>
      <button type="button" class="btn chico plano" data-a="cuaderno">Cuaderno</button>
    </div>
    <div data-perfil><p class="nota-peq">Calculando el perfil de altitud…</p></div>`;
  lineaPropia(linea, { ajustar: false, nombre: "Escapada" });
  altitudes(linea).then((d) => { const ac = kmAcumulados(linea); c.querySelector("[data-perfil]").innerHTML = svgPerfil(d, idx.map((i, k) => ({ d: ac[k + 1], nombre: E[i].n }))); })
    .catch((e) => { c.querySelector("[data-perfil]").innerHTML = `<p class="nota-peq">Sin perfil de altitud: ${esc(e.message)}</p>`; });
  c.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const nombre = `Escapada ${new Date().toLocaleDateString("es")}`;
    if (b.dataset.i) { cerrar(); emit("seleccion", { i: +b.dataset.i, origen: "escapada" }); }
    else if (b.dataset.a === "mapa") { cerrar(); lineaPropia(linea, { nombre: "Escapada" }); }
    else if (b.dataset.a === "maps") {
      const p = (x) => `${x[0]},${x[1]}`, pts = linea.slice(1, op.volver ? -1 : undefined);
      const destino = op.volver ? origen : pts[pts.length - 1], medio = (op.volver ? pts : pts.slice(0, -1)).slice(0, 9);
      window.open(`https://www.google.com/maps/dir/?api=1&origin=${p(origen)}&destination=${p(destino)}&travelmode=driving${medio.length ? "&waypoints=" + medio.map(p).join("|") : ""}`, "_blank", "noopener");
    } else if (b.dataset.a === "guardar") { await guardar("rutas", { id: nuevoId(), nombre, items: todos.map((i) => E[i].i), cambio: Date.now() }); aviso("Guardada en Menú › Mis rutas"); }
    else if (b.dataset.a === "pase") { cerrar(); emit("pase", { lista: todos }); }
    else if (b.dataset.a === "gpx") gpx(idx, nombre, true);
    else if (b.dataset.a === "cuaderno") imprimirCuaderno(nombre, todos, c.querySelector("[data-perfil]").innerHTML);
  };
}
