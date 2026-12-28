// Rutas guiadas: se elige una ciudad, comarca o provincia, un siglo y el número de paradas; la app escoge los
// monumentos más próximos entre sí, los ordena y acompaña el recorrido parada a parada con una tarjeta.
// Las de ciudad se hacen a pie. Distancias en línea recta y tiempos estimados, como en el resto de rutas.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, lugar, km, mayuscula, cortaSiglo } from "./data.js";
import { abrirCapa, aviso, esMovil, estadoPanel } from "./ui.js";
import { mapa, lineaPropia } from "./mapa.js";
import { distancia, optimizar, tiempoTexto } from "./rutas.js";
import { guardar, nuevoId } from "./db.js";
import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";

const EDIFICIOS = ATLAS.visitables;
const ALREDEDOR = 6;      // km alrededor de los monumentos de la comarca
const MISMO_SITIO = 0.15; // km: dos fichas del mismo conjunto cuentan como una parada
const SITIO_CIUDAD = 0.03; // km: en una ciudad los edificios están más juntos
const RADIO_CIUDAD = 1.5; // km desde el centro monumental
const MIN_CIUDAD = 4;     // paradas que hacen falta para ofrecer una ciudad
const SIGLOS = new Map([["", `Cualquier ${ATLAS.epoca.una}`], ...ATLAS.epoca.guiada]);
let g = null;             // recorrido en curso: { lista, titulo, pos, aPie }

// ---------- elección de paradas ----------
const esEdificio = (e) => EDIFICIOS.includes(estado.datos.tablas.cat[e.c]) && !e.ce;
function delSiglo(e, s) {
  if (!s) return true;
  const T = estado.datos.tablas;
  return T.sigloPartes[e.si].includes(s) || (s === ATLAS.epoca.anterior && T.sigloNum[e.si] <= T.sigloNum[T.siglo.indexOf(s)]);
}

/** Edificios de cada ciudad a menos de RADIO_CIUDAD de su centro monumental (el edificio con más vecinos).
 *  Quedan fuera los de posición aproximada: a pie, el centro del pueblo no sirve como parada. */
let porCiudad = null;
export function ciudades() {
  if (porCiudad) return porCiudad;
  const E = estado.datos.elementos, dist = (a, b) => km(a.la, a.lo, b.la, b.lo), grupos = new Map(ATLAS.ciudades.map((c) => [c, []]));
  const exactos = E.filter((e) => esEdificio(e) && !/aproximada/.test(e.av || "") && (!e.pc || e.pc === "e"));
  for (const e of exactos) grupos.get(e.m)?.push(e);
  porCiudad = new Map();
  for (const [nombre, propios] of grupos) {
    let mejor = [];
    for (const c of propios) { const l = propios.filter((e) => dist(c, e) <= RADIO_CIUDAD); if (l.length > mejor.length) mejor = l; }
    const sitios = [];
    for (const e of mejor) if (sitios.every((x) => dist(x, e) > SITIO_CIUDAD)) sitios.push(e);
    if (sitios.length >= MIN_CIUDAD) porCiudad.set(nombre, mejor.map((e) => e._i));
  }
  return porCiudad;
}

/** Edificios de una zona ("c<ciudad>", "z<comarca>" o "p<provincia>") y un siglo. */
export function candidatos(donde, siglo) {
  const E = estado.datos.elementos, n = +donde.slice(1);
  if (donde[0] === "c") return (ciudades().get(donde.slice(1)) || []).filter((i) => delSiglo(E[i], siglo));
  const base = E.filter((e) => esEdificio(e) && delSiglo(e, siglo));
  if (donde[0] === "p") return base.filter((e) => e.p === n).map((e) => e._i);
  const nucleo = E.filter((e) => e._z.includes(n));
  return base.filter((e) => e._z.includes(n) || nucleo.some((x) => Math.abs(x.la - e.la) < 0.06 && km(x.la, x.lo, e.la, e.lo) <= ALREDEDOR)).map((e) => e._i);
}

/** Interés de una parada, con lo que se sabe de ella: foto, artículo, protección y datos comprobados. */
const PRINCIPALES = ["Catedral", "Colegiata"];
const interes = (e) => 1 + (PRINCIPALES.includes(estado.datos.tablas.sub[e.s]) ? 3 : 0) + (e.f ? 1.5 : 0) + (e.wp ? 1 : 0) + (e._pr >= 0 ? 0.5 : 0) + (e._verif ? 0.5 : 0);

/** Escoge hasta n paradas próximas entre sí y las devuelve ordenadas. En una ciudad las distancias cuentan a otra escala. */
export function elegir(indices, n, aPie = false) {
  const sitio = aPie ? SITIO_CIUDAD : MISMO_SITIO, escala = aPie ? 0.25 : 1;
  const E = estado.datos.elementos, d = (a, b) => km(E[a].la, E[a].lo, E[b].la, E[b].lo);
  const orden = [...indices].sort((a, b) => interes(E[b]) - interes(E[a]));
  let mejor = null, nota = -Infinity;
  for (const s of orden.slice(0, 120)) {
    const cerca = orden.map((i) => ({ i, c: (d(s, i) + 2 * escala) / interes(E[i]) })).sort((a, b) => a.c - b.c);
    const sel = [];
    for (const { i } of cerca) {
      if (sel.length === n) break;
      if (sel.every((j) => d(i, j) > sitio)) sel.push(i);
    }
    const radio = sel.reduce((t, i) => t + d(s, i), 0) / sel.length;
    const v = sel.reduce((t, i) => t + interes(E[i]), 0) / (radio + 8 * escala);
    if (v > nota) { nota = v; mejor = sel; }
  }
  if (!mejor || mejor.length < 3) return mejor || [];
  // Se empieza por un extremo, para no volver sobre los pasos
  const la = mejor.reduce((t, i) => t + E[i].la, 0) / mejor.length, lo = mejor.reduce((t, i) => t + E[i].lo, 0) / mejor.length;
  const lejos = (i) => km(la, lo, E[i].la, E[i].lo);
  const ini = mejor.reduce((a, b) => (lejos(b) > lejos(a) ? b : a));
  return optimizar([ini, ...mejor.filter((i) => i !== ini)]);
}

/** Tiempo andando sin contar las visitas: 4,5 km/h y un 30 % más que en línea recta. */
const tiempoAPie = (d) => { const m = Math.max(1, Math.round((d * 1.3 / 4.5) * 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };

// ---------- pantalla para elegir ----------
function abrir(porCiudades = false) {
  const T = estado.datos.tablas, E = estado.datos.elementos;
  const { cuerpo, cerrar } = abrirCapa("ruta-guiada", porCiudades ? "Rutas por ciudades" : "Ruta guiada");
  const comarcas = estado.datos.rutas.map((r) => [r.z, r.n]).sort((a, b) => a[1].localeCompare(b[1], "es"));
  const conEdificio = new Set(E.filter(esEdificio).map((e) => e.p));
  const provincias = T.prov.map((n, k) => [k, n]).filter(([k]) => conEdificio.has(k)).sort((a, b) => a[1].localeCompare(b[1], "es"));
  const op = (pre, l) => l.map(([k, n]) => `<option value="${pre}${esc(k)}">${esc(n)}</option>`).join("");
  cuerpo.innerHTML = `<form class="texto form-guiada">
    <p class="nota-peq">${porCiudades ? `Elige una ciudad para recorrer su ${ATLAS.tema} a pie.` : "Elige dónde y de qué época."} El atlas escoge ${ATLAS.varios} próximos entre sí, los ordena y te acompaña parada a parada.</p>
    <div class="rejilla-form">
      <label>Ciudad, comarca o provincia <select name="donde" class="campo"><optgroup label="Ciudades, a pie">${op("c", [...ciudades().keys()].map((c) => [c, c]))}</optgroup><optgroup label="Comarcas">${op("z", comarcas)}</optgroup><optgroup label="Provincias">${op("p", provincias)}</optgroup></select></label>
      <label>${mayuscula(ATLAS.epoca.una)} <select name="siglo" class="campo">${[...SIGLOS].map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
      <label>Paradas <select name="n" class="campo"><option>5</option><option selected>8</option><option>12</option></select></label>
    </div>
    <div data-res aria-live="polite"></div></form>`;
  const f = cuerpo.querySelector("form"), res = cuerpo.querySelector("[data-res]");
  const ant = usuario.leer("guiada", null);
  if (ant) for (const k of ["donde", "siglo", "n"]) if ([...f[k].options].some((o) => o.value === ant[k])) f[k].value = ant[k];
  // Al abrir por ciudades se conserva la última elegida; si no la hay, se empieza por la que más edificios tiene
  if (porCiudades && f.donde.value[0] !== "c") {
    f.siglo.value = "";
    f.donde.value = "c" + [...ciudades()].reduce((a, b) => (b[1].length > a[1].length ? b : a))[0];
  }
  if (!ant && !porCiudades) f.donde.value = (f.donde.querySelector('option[value^="z"]') || f.donde.options[0])?.value || "";
  let lista = [], titulo = "", aPie = false;
  const pintar = () => {
    const donde = f.donde.value, siglo = f.siglo.value;
    const cand = candidatos(donde, siglo);
    aPie = donde[0] === "c";
    lista = elegir(cand, +f.n.value, aPie);
    titulo = f.donde.selectedOptions[0].textContent + (siglo ? ` · ${SIGLOS.get(siglo)}` : "");
    const d = distancia(lista), sinSiglo = siglo ? candidatos(donde, "").filter((i) => T.siglo[E[i].si] === "Sin fecha").length : 0;
    const nota = sinSiglo ? `<p class="nota-peq">Hay ${sinSiglo} ${ATLAS.varios} más en la ${aPie ? "ciudad" : "zona"} sin ${ATLAS.epoca.una} conocido, que no entran en la ruta.</p>` : "";
    if (lista.length < 2) { res.innerHTML = `<p class="vacio">No hay bastantes ${ATLAS.varios} de esa época en la zona. Prueba con otro ${ATLAS.epoca.una}${aPie ? "" : " o con la provincia entera"}.</p>${nota}`; return; }
    res.innerHTML = `<p class="num resumen-ruta">${lista.length} paradas de ${cand.length} ${ATLAS.varios} · ${d.toFixed(aPie ? 1 : 0)} km en línea recta · ≈ ${aPie ? `${tiempoAPie(d)} andando, sin las visitas` : `${tiempoTexto(d)} en coche`}</p>
      <div class="acciones-ruta"><button type="button" class="btn on" data-a="empezar">Empezar el recorrido</button>
        <button type="button" class="btn" data-a="guardar">Guardar en mis rutas</button></div>
      <ol class="itinerario">${lista.map((i, k) => { const e = E[i]; return `<li><button type="button" data-k="${k}">
        ${e.f ? `<img loading="lazy" src="${urlImagen(e, 120)}" crossorigin="anonymous" alt="">` : '<span class="sin"></span>'}
        <span><b>${k + 1}. ${esc(e.n)}</b><small>${esc(resumen(e))}</small></span></button></li>`; }).join("")}</ol>${nota}`;
  };
  f.onsubmit = (ev) => ev.preventDefault();
  f.onchange = () => { usuario.guardar("guiada", { donde: f.donde.value, siglo: f.siglo.value, n: f.n.value }); pintar(); };
  res.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.a === "guardar") {
      await guardar("rutas", { id: nuevoId(), nombre: titulo, items: lista.map((i) => E[i].i), cambio: Date.now() });
      emit("datosUsuario"); aviso("Guardada en Menú › Mis rutas");
    } else { cerrar(); empezar({ lista, titulo, aPie, pos: +(b.dataset.k || 0) }); }
  };
  pintar();
}

const resumen = (e) => {
  const T = estado.datos.tablas;
  return [T.sub[e.s], lugar(e, T), T.siglo[e.si] !== "Sin fecha" && cortaSiglo(T.siglo[e.si])].filter(Boolean).join(" · ");
};

// ---------- recorrido parada a parada ----------
/** Empieza un recorrido con una lista de índices ya ordenada. */
export function empezar({ lista, titulo, pos = 0, aPie = false }) {
  if (!lista?.length) return;
  terminar();
  const E = estado.datos.elementos;
  g = { lista, titulo, pos, aPie };
  lineaPropia(lista.map((i) => [E[i].la, E[i].lo]), { ajustar: false, nombre: titulo, km: distancia(lista) });
  const d = document.createElement("section");
  d.id = "guiada"; d.setAttribute("aria-label", "Ruta guiada");
  document.body.appendChild(d);
  document.body.classList.add("en-guiada");
  if (esMovil()) estadoPanel("minimo");
  d.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "ant") ir(g.pos - 1);
    else if (a === "sig") { if (g.pos === g.lista.length - 1) { terminar(); aviso("Fin de la ruta"); } else ir(g.pos + 1); }
    else if (a === "ficha") emit("seleccion", { i: g.lista[g.pos], origen: "guiada" });
    else if (a === "audio") { const { lista: l, titulo: t, pos: p } = g; terminar(); emit("audioguia", { lista: l.slice(p), titulo: t }); }
    else if (a === "salir") terminar();
  };
  ir(pos);
}

const tramo = (d) => (g.aPie && d < 1 ? `${Math.round(d * 100) * 10} m` : `${d.toFixed(1)} km`);

function ir(pos) {
  const E = estado.datos.elementos, ult = g.lista.length - 1;
  g.pos = Math.max(0, Math.min(ult, pos));
  const e = E[g.lista[g.pos]], sig = E[g.lista[g.pos + 1]];
  // De la descripción sobra lo que la tarjeta ya dice (tipo, lugar y siglo) y los enlaces
  const texto = (e.d || "").replace(/\s*([A-ZÁÉÍÓÚ][^.:]*: )?https?:\/\/\S+/g, "")
    .replace(ATLAS.sobraEnTexto, "").replace(/Fecha de inicio registrada en Wikidata: [^.]*\.\s*/, "").trim();
  document.getElementById("guiada").innerHTML = `
    <div class="gu-cab"><small><span class="num">Parada ${g.pos + 1} de ${ult + 1}</span> · ${esc(g.titulo)}</small>
      <button class="btn chico plano" data-a="salir" aria-label="Terminar la ruta guiada">✕</button></div>
    <div class="gu-cuerpo" aria-live="polite">${e.f ? `<img src="${urlImagen(e, 250)}" crossorigin="anonymous" alt="">` : ""}
      <div><h3>${esc(e.n)}</h3><p>${esc(resumen(e))}</p>${texto ? `<p class="gu-texto">${esc(texto)}</p>` : ""}</div></div>
    <div class="gu-acc"><button class="btn chico" data-a="ficha">Ver ficha</button>
      <a class="btn chico" href="https://www.google.com/maps/dir/?api=1&destination=${e.la},${e.lo}${g.aPie ? "&travelmode=walking" : ""}" target="_blank" rel="noopener">Cómo llegar</a>
      <button class="btn chico plano" data-a="audio">🎧 Escuchar</button></div>
    <div class="gu-nav"><button class="btn" data-a="ant"${g.pos ? "" : " disabled"} aria-label="Parada anterior">‹ Anterior</button>
      <button class="btn on" data-a="sig">${sig ? `Siguiente · <span class="num">${tramo(km(e.la, e.lo, sig.la, sig.lo))}</span> ›` : "Terminar"}</button></div>`;
  mapa.flyTo([e.la, e.lo], g.aPie ? 16 : Math.max(12, Math.min(15, mapa.getZoom())), { duration: 1.2 });
}

export function terminar() {
  if (!g) return;
  g = null;
  document.getElementById("guiada")?.remove();
  document.body.classList.remove("en-guiada");
  lineaPropia(null);
}

export function iniciarGuiada() {
  on("accion", (a) => { if (a === "guiada") abrir(); if (a === "rutas-ciudades") abrir(true); });
  on("recorrido", empezar);
}
