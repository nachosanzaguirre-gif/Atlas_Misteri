// Filtros combinables, recuentos en vivo y estado en la URL (#hash).
import { mostrarPestana } from "./ui.js";
import { estado, emit, on } from "./store.js";
import { normaliza, km, esc, colorCategoria, textoBusqueda, conSiglo, cortaSiglo, mayuscula, FACETAS } from "./data.js";
import { propio } from "../atlas/propio.js";
import { ATLAS } from "../atlas/atlas.js";

/** Estado de los filtros. Conjuntos vacíos = sin restricción. */
export const F = {
  q: "", ca: "", p: "", cats: new Set(), subs: new Set(),
  s1: 0, s2: 0, nd: true,          // rango de siglos (índices en SIGLOS) e incluir «sin fecha»
  z: "", foto: "todos", ver: false, fu: new Set(), vis: false,
  mi: "",                          // marcas del usuario: "" | fav | quiero | visto | novisto | nota | fotos
  km: "",                          // radio en km alrededor de estado.lugar ("" = sin límite)
  adv: "", ico: "",                // advocación e iconografía deducidas, aproximadas (fase 3)
  pr: "", lr: false, cr: "",       // protección, Lista Roja y maestro (Wikidata, fase 3)
  fx: Object.fromEntries(FACETAS.map((x) => [x.id, new Set()])),   // facetas propias del atlas: valores elegidos
  cx: new Set(),                   // casillas propias del atlas (propio.casillas)
};
const CASILLAS = propio.casillas || [];
/** Separador del intervalo de épocas en la URL: los periodos con nombre pueden llevar guion. */
const HASTA = ATLAS.epoca.lista ? "~" : "-";
/** Una ruta va en la URL con su identificador, si lo tiene: su puesto en la lista puede cambiar. */
export const claveRuta = (z) => estado.datos.rutas.find((r) => r.z === +z)?.id ?? String(z);
const deClave = (k) => { const r = estado.datos.rutas.find((x) => x.id === k); return r ? String(r.z) : /^\d+$/.test(k) ? k : ""; };

export const RADIOS = [5, 10, 25, 50];   // km que se pueden elegir alrededor de un lugar

/** ¿Cumple el elemento el filtro de marcas del usuario? (estado.marcas: Map id -> marca) */
function pasaMarca(e) {
  const m = estado.marcas?.get(e.i);
  if (F.mi === "novisto") return !m?.visto;
  if (F.mi === "noleido") return !m?.leido;
  if (F.mi === "nota") return !!m?.nota;
  return !!m?.[F.mi];
}
let SIGLOS = [];                    // índices de tabla.siglo ordenados cronológicamente (sin «Sin fecha»)
let SIN_FECHA = -1;
let POS_SIGLO = [];                 // posiciones en SIGLOS de cada valor de la tabla: dos si la ficha lleva «XII-XIII»
let T, E;
const coll = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Valores por defecto del rango de siglos (todo). */
const rangoCompleto = () => F.s1 === 0 && F.s2 === SIGLOS.length - 1;

export function iniciarFiltros() {
  T = estado.datos.tablas; E = estado.datos.elementos;
  SIGLOS = T.siglo.map((_, i) => i).filter((i) => T.sigloPartes[i].length === 1).sort((a, b) => T.sigloNum[a] - T.sigloNum[b]);
  SIN_FECHA = T.siglo.indexOf("Sin fecha");
  POS_SIGLO = T.sigloPartes.map((p) => p.map((s) => SIGLOS.findIndex((i) => T.siglo[i] === s)));
  F.s1 = 0; F.s2 = SIGLOS.length - 1;
  leerHash();
  construirPanel();
  aplicar();
  window.addEventListener("hashchange", () => { if (location.hash.slice(1) !== hashActual) { leerHash(); aplicar(); } });
  on("vistaMapa", () => { if (F.vis) aplicar(); });
}

// ---------- prueba de cada elemento ----------
let tokens = [];
let distLugar = [], lugarMedido = null;      // km de cada elemento al lugar elegido
function medirLugar() {
  if (!estado.lugar) { F.km = ""; lugarMedido = null; return; }
  if (lugarMedido === estado.lugar) return;
  lugarMedido = estado.lugar;
  distLugar = E.map((e) => km(lugarMedido.la, lugarMedido.lo, e.la, e.lo));
}
/** Cuántos elementos hay a cada distancia del lugar elegido, con el resto de filtros aplicados. */
export function contarRadios(radios) {
  medirLugar();
  const d = E.filter((e) => pasa(e, "km")).map((e) => distLugar[e._i]);
  return radios.map((r) => d.filter((x) => x <= r).length);
}
/** ¿Pasa el elemento todos los filtros, salvo el grupo 'omitir'? */
function pasa(e, omitir) {
  if (F.ca !== "" && omitir !== "lugar" && e.ca !== +F.ca) return false;
  if (F.p !== "" && omitir !== "lugar" && e.p !== +F.p) return false;
  if (F.cats.size && omitir !== "cat" && !F.cats.has(e.c)) return false;
  if (F.subs.size && omitir !== "cat" && omitir !== "sub" && !F.subs.has(e.s)) return false;
  if (omitir !== "siglo") {
    if (e.si === SIN_FECHA) { if (!F.nd) return false; }
    else if (!rangoCompleto()) {
      if (!POS_SIGLO[e.si].some((pos) => pos >= F.s1 && pos <= F.s2)) return false;
    }
  }
  if (F.z !== "" && omitir !== "ruta" && !e._z.includes(+F.z)) return false;
  for (const x of FACETAS) if (F.fx[x.id].size && omitir !== "x." + x.id && !F.fx[x.id].has(String(e.x[x.id]))) return false;
  if (F.cx.size) for (const c of CASILLAS) if (F.cx.has(c.id) && !c.si(e)) return false;
  if (F.foto === "con" && e.sf) return false;
  if (F.foto === "sin" && !e.sf) return false;
  if (F.ver && !e._verif) return false;
  if (F.fu.size && omitir !== "fuente" && !F.fu.has(e.fu)) return false;
  if (F.vis && estado.limitesMapa && !estado.limitesMapa.contains([e.la, e.lo])) return false;
  if (F.km && estado.lugar && omitir !== "km" && distLugar[e._i] > +F.km) return false;
  if (F.mi && !pasaMarca(e)) return false;
  if (F.adv !== "" && omitir !== "adv" && e._adv !== +F.adv) return false;
  if (F.ico !== "" && omitir !== "ico" && !e._ico.includes(+F.ico)) return false;
  if (F.pr !== "" && omitir !== "pr" && (F.pr === "alguna" ? e._pr < 0 : e._pr !== +F.pr)) return false;
  if (F.lr && !e._lr) return false;
  if (F.cr !== "" && omitir !== "cr" && !e._cr.includes(+F.cr)) return false;
  if (tokens.length) textoBusqueda(e, T);
  for (const t of tokens) if (!e._txt.includes(t) && !e._txtd.includes(t)) return false;
  return true;
}

/** Recalcula los resultados, los ordena, actualiza la URL y avisa. */
export function aplicar() {
  const t0 = performance.now();
  medirLugar();
  tokens = normaliza(F.q).split(" ").filter((t) => t.length > 1);
  const res = [];
  for (const e of E) if (pasa(e)) res.push(e._i);
  ordenar(res);
  estado.filtrados = res;
  escribirHash();
  programarPanel();
  emit("resultados", res);
  estado.ultimoFiltrado = performance.now() - t0; // para medir (objetivo < 200 ms)
}

/** Ordena una lista de índices según estado.orden. */
export function ordenar(res) {
  const o = estado.orden;
  if (o === "distancia" && estado.origen) {
    const [la, lo] = estado.origen;
    for (const i of res) E[i]._dist = km(la, lo, E[i].la, E[i].lo);
    res.sort((a, b) => E[a]._dist - E[b]._dist);
  } else if (o === "provincia") res.sort((a, b) => coll.compare(T.prov[E[a].p], T.prov[E[b].p]) || coll.compare(E[a].n, E[b].n));
  else if (o === "siglo") res.sort((a, b) => T.sigloNum[E[a].si] - T.sigloNum[E[b].si] || (E[a].y || 9999) - (E[b].y || 9999) || coll.compare(E[a].n, E[b].n));
  else if (o === "ruta" && F.z !== "" && estado.datos.rutas.find((r) => r.z === +F.z)?._p) {
    const P = estado.datos.rutas.find((r) => r.z === +F.z)._p;
    res.sort((a, b) => P.indexOf(a) - P.indexOf(b));
  } else if (o === "ruta") res.sort((a, b) => coll.compare(T.zona[E[a].z] ?? "~", T.zona[E[b].z] ?? "~") || (E[a].o || 999) - (E[b].o || 999));
  else res.sort((a, b) => rangoNombre()[a] - rangoNombre()[b]);
}

/** Puesto de cada elemento en orden alfabético (se calcula una vez: comparar con Intl.Collator miles de veces es lento). */
let rango = null;
function rangoNombre() {
  if (rango) return rango;
  if (T.ordenNombre?.length === E.length) {      // ya viene calculado en los datos
    rango = new Int32Array(E.length);
    T.ordenNombre.forEach((i, k) => { rango[i] = k; });
    return rango;
  }
  const clave = E.map((e) => e.n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
  const orden = E.map((_, i) => i).sort((a, b) => (clave[a] < clave[b] ? -1 : clave[a] > clave[b] ? 1 : a - b));
  rango = new Int32Array(E.length);
  orden.forEach((i, k) => { rango[i] = k; });
  return rango;
}

/** Cambia un filtro desde otro módulo (buscador, rutas…). */
export function fijar(cambios) {
  Object.assign(F, cambios);
  if ("ca" in cambios && !("p" in cambios) && F.p !== "" && cambios.ca !== "" && provCa.get(+F.p) !== +cambios.ca) F.p = "";
  // Ir a una provincia, un municipio o una ruta deja sin sentido el radio alrededor de otro lugar
  if (!("km" in cambios) && (cambios.ca || cambios.p || cambios.z)) F.km = "";
  if ("p" in cambios && F.p !== "") F.ca = String(provCa.get(+F.p));
  aplicar();
  if ("ca" in cambios || "p" in cambios) emit("encuadrar");
}

/** Quita todos los filtros. */
export function limpiar() {
  Object.assign(F, { q: "", ca: "", p: "", z: "", foto: "todos", ver: false, vis: false, km: "", mi: "", adv: "", ico: "", pr: "", lr: false, cr: "", nd: true, s1: 0, s2: SIGLOS.length - 1 });
  F.cats.clear(); F.subs.clear(); F.fu.clear(); F.cx.clear();
  for (const x of FACETAS) F.fx[x.id].clear();
  document.getElementById("busqueda").value = "";
  aplicar();
  emit("rutaElegida", null);
}

/** Número de filtros activos (para la pestaña). */
export function numActivos() {
  return [F.q, F.ca !== "" || F.p !== "", F.cats.size || F.subs.size, !rangoCompleto() || !F.nd, F.z !== "", F.foto !== "todos", F.ver, F.fu.size, F.vis, F.km, F.mi, F.adv !== "", F.ico !== "", F.pr !== "", F.lr, F.cr !== "", ...FACETAS.map((x) => F.fx[x.id].size), F.cx.size]
    .filter(Boolean).length;
}

// ---------- URL ----------
let hashActual = "";
function escribirHash() {
  const p = new URLSearchParams();
  if (F.q) p.set("q", F.q);
  if (F.ca !== "") p.set("ca", F.ca);
  if (F.p !== "") p.set("p", F.p);
  if (F.cats.size) p.set("c", [...F.cats].join(","));
  if (F.subs.size) p.set("s", [...F.subs].join(","));
  if (!rangoCompleto()) p.set("sg", T.siglo[SIGLOS[F.s1]] + HASTA + T.siglo[SIGLOS[F.s2]]);
  if (!F.nd) p.set("nd", "0");
  if (F.z !== "") p.set("z", claveRuta(F.z));
  for (const x of FACETAS) if (F.fx[x.id].size) p.set("x." + x.id, [...F.fx[x.id]].join(","));
  if (F.cx.size) p.set("cx", [...F.cx].join(","));
  if (F.foto !== "todos") p.set("foto", F.foto);
  if (F.ver) p.set("ver", "1");
  if (F.fu.size) p.set("fu", [...F.fu].join(","));
  if (F.vis) p.set("vis", "1");
  // El radio va en la URL con su lugar, salvo que el lugar sea la ubicación del usuario
  if (F.km && estado.lugar && !estado.lugar.yo) p.set("km", [F.km, estado.lugar.la.toFixed(4), estado.lugar.lo.toFixed(4), estado.lugar.n].join(","));
  if (F.mi) p.set("mi", F.mi);
  if (F.adv !== "") p.set("adv", F.adv);
  if (F.ico !== "") p.set("ico", F.ico);
  if (F.pr !== "") p.set("pr", F.pr);
  if (F.lr) p.set("lr", "1");
  if (F.cr !== "") p.set("cr", F.cr);
  if (estado.seleccion !== null) p.set("e", E[estado.seleccion].i);
  hashActual = p.toString();
  history.replaceState(history.state, "", hashActual ? "#" + hashActual : location.pathname + location.search);
}
export const actualizarHash = escribirHash;

function leerHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const lista = (k) => new Set((p.get(k) || "").split(",").filter((x) => x !== "").map(Number));
  F.q = p.get("q") || ""; F.ca = p.get("ca") ?? ""; F.p = p.get("p") ?? "";
  F.cats = lista("c"); F.subs = lista("s"); F.fu = lista("fu");
  for (const x of FACETAS) F.fx[x.id] = new Set((p.get("x." + x.id) || "").split(",").filter((k) => x.valores.some((v) => String(v[0]) === k)));
  F.cx = new Set((p.get("cx") || "").split(",").filter((k) => CASILLAS.some((c) => c.id === k)));
  F.z = deClave(p.get("z") ?? ""); F.foto = p.get("foto") || "todos"; F.ver = p.get("ver") === "1"; F.vis = p.get("vis") === "1"; F.mi = p.get("mi") || "";
  F.adv = p.get("adv") ?? ""; F.ico = p.get("ico") ?? "";
  F.pr = p.get("pr") ?? ""; F.lr = p.get("lr") === "1"; F.cr = p.get("cr") ?? "";
  F.nd = p.get("nd") !== "0";
  const [r, la, lo, ...n] = (p.get("km") || "").split(",");
  F.km = RADIOS.includes(+r) && la && lo && isFinite(la) && isFinite(lo) ? r : "";
  if (F.km) {
    estado.lugar = { n: n.join(",") || "este punto del mapa", sub: "", la: +la, lo: +lo };
    estado.origen = [+la, +lo]; estado.orden = "distancia"; document.getElementById("orden").value = "distancia";
    setTimeout(() => emit("lugarDeUrl"), 0);
  }
  const sg = (p.get("sg") || "").split(HASTA);
  const pos = (nombre) => SIGLOS.findIndex((i) => T.siglo[i] === nombre);
  F.s1 = sg.length === 2 && pos(sg[0]) >= 0 ? pos(sg[0]) : 0;
  F.s2 = sg.length === 2 && pos(sg[1]) >= 0 ? pos(sg[1]) : SIGLOS.length - 1;
  const busq = document.getElementById("busqueda");
  if (busq) busq.value = F.q;
  const id = p.get("e");
  estado.pendienteAbrir = id ? E.findIndex((e) => e.i === id) : -1;
  if (F.z !== "") setTimeout(() => emit("rutaElegida", +F.z), 0);
}

// ---------- panel de filtros ----------
const provCa = new Map();   // provincia -> comunidad
let el;                     // contenedor

function construirPanel() {
  for (const e of E) provCa.set(e.p, e.ca);
  el = document.getElementById("v-filtros");
  el.innerHTML = `
  <div class="filtros">
    <div class="f-cab"><h1>Filtros</h1><button class="enlace" id="f-limpiar">Quitar todos</button>
      <button class="btn" id="f-verlista">Ver <b class="num" id="f-cuenta"></b></button></div>
    <div class="grupo"><h3>Lugar</h3>
      <div class="fila-sel">
        <label class="sr" for="f-ca">Comunidad autónoma</label><select id="f-ca"></select>
        <label class="sr" for="f-p">Provincia</label><select id="f-p"></select>
      </div>
      <label class="sr" for="f-km">Distancia al lugar buscado</label><select id="f-km" style="margin-top:6px"></select>
      <p class="nota-peq" id="f-km-nota">Para filtrar por distancia, busca antes un pueblo o toca «Cerca de mí».</p></div>
    <div class="grupo"><h3>Categoría <button class="btn chico plano" id="f-cat-todas">Todas</button></h3><div class="casillas" id="f-cats"></div></div>
    ${FACETAS.map((x) => `<div class="grupo"><h3>${esc(x.titulo)}</h3><div class="casillas" id="f-x-${x.id}" data-fx="${x.id}"></div></div>`).join("")}
    <div class="grupo"><h3>Época</h3>
      <div class="tiempo"><div class="barras" id="f-barras" aria-hidden="true"></div>
        <div class="doble"><div class="pista"></div>
          <label class="sr" for="f-s1">Desde el ${ATLAS.epoca.una}</label><input type="range" id="f-s1" min="0" step="1">
          <label class="sr" for="f-s2">Hasta el ${ATLAS.epoca.una}</label><input type="range" id="f-s2" min="0" step="1"></div>
        <div class="etiquetas-siglo"><span id="f-sl1"></span><span id="f-sl2"></span></div>
      </div>
      <label class="interruptor"><input type="checkbox" id="f-nd"> Incluir elementos sin fecha <span class="num" id="f-ndn" style="color:var(--m)"></span></label>
    </div>
    <div class="grupo"><h3>Ruta o comarca</h3><label class="sr" for="f-z">Ruta o comarca</label><select id="f-z"></select>
      <p class="nota-peq">Las rutas se dibujan en el mapa; las comarcas y agrupaciones solo filtran.</p></div>
    <div class="grupo"><h3>Foto</h3><div class="segmentos" id="f-foto">
      <button data-v="todos">Todos</button><button data-v="con">Con foto</button><button data-v="sin">Sin foto</button></div></div>
    <div class="grupo"><h3>Fiabilidad y fuente</h3>
      <label class="interruptor"${estado.datos.elementos.some((e) => e.av) ? "" : " hidden"}><input type="checkbox" id="f-ver"> Solo verificados (sin avisos) <span class="num" id="f-vern" style="color:var(--m)"></span></label>
      <div class="casillas" id="f-fu"></div></div>
    ${CASILLAS.length ? `<div class="grupo"><h3>${esc(propio.tituloCasillas || "Más filtros")}</h3>${CASILLAS.map((c) => `<label class="interruptor"><input type="checkbox" data-cx="${c.id}"> ${esc(c.texto)} <span class="num" style="color:var(--m)"></span></label>`).join("")}</div>` : ""}
    <div class="grupo"><h3>Mapa</h3><label class="interruptor"><input type="checkbox" id="f-vis"> Solo lo visible en el mapa</label></div>
    <div class="grupo"><h3>Mis marcas</h3><select id="f-mi" aria-label="Mis marcas">
      <option value="">Todas</option><option value="fav">★ Favoritos</option><option value="quiero">Quiero ir</option>
      <option value="visto">Ya visitados</option><option value="novisto">Aún no visitados</option>${ATLAS.niveles ? '<option value="noleido">Sin leer</option><option value="leido">Ya leídos</option>' : ""}<option value="nota">Con nota</option><option value="fotos">Con mis fotos</option></select></div>
    <div class="grupo"${T.adv.length ? "" : " hidden"}><h3>Advocación e iconografía <span class="aprox">aproximadas</span></h3>
      <label class="sr" for="f-adv">Advocación</label><select id="f-adv"></select>
      <label class="sr" for="f-ico">Iconografía</label><select id="f-ico" style="margin-top:6px"></select>
      <p class="nota-peq">Deducidas del nombre del ${ATLAS.uno} y del de su foto: pueden fallar. La iconografía solo se conoce en pocos elementos.</p></div>
    <div class="grupo"${T.pr.length ? "" : " hidden"}><h3>Patrimonio <span class="nota-peq">(Wikidata)</span></h3>
      <label class="sr" for="f-pr">Protección</label><select id="f-pr"></select>
      <label class="interruptor" style="margin-top:6px"><input type="checkbox" id="f-lr"> Solo en la Lista Roja de Hispania Nostra <span class="num" id="f-lrn" style="color:var(--m)"></span></label>
      <label class="sr" for="f-cr">Maestro o autor</label><select id="f-cr" style="margin-top:6px"></select></div>
  </div>`;
  const $ = (id) => document.getElementById(id);
  $("f-limpiar").onclick = limpiar;
  $("f-verlista").onclick = () => mostrarPestana("lista");
  $("f-cat-todas").onclick = () => { F.cats.clear(); F.subs.clear(); aplicar(); };
  $("f-ca").onchange = (ev) => { F.ca = ev.target.value; if (F.p !== "" && F.ca !== "" && provCa.get(+F.p) !== +F.ca) F.p = ""; aplicar(); emit("encuadrar"); };
  $("f-p").onchange = (ev) => { F.p = ev.target.value; if (F.p !== "") F.ca = String(provCa.get(+F.p)); aplicar(); emit("encuadrar"); };
  $("f-km").onchange = (ev) => emit("elegirRadio", ev.target.value);
  el.addEventListener("change", (ev) => {
    const { fx, cx } = ev.target.dataset;
    if (fx) { if (ev.target.checked) F.fx[fx].add(ev.target.value); else F.fx[fx].delete(ev.target.value); aplicar(); }
    else if (cx) { if (ev.target.checked) F.cx.add(cx); else F.cx.delete(cx); aplicar(); }
  });
  const s1 = $("f-s1"), s2 = $("f-s2");
  s1.max = s2.max = SIGLOS.length - 1;
  const rango = () => {
    let a = +s1.value, b = +s2.value;
    if (a > b) [a, b] = [b, a];
    F.s1 = a; F.s2 = b; aplicar();
  };
  s1.oninput = s2.oninput = rango;
  $("f-nd").onchange = (ev) => { F.nd = ev.target.checked; aplicar(); };
  // Elegir en el desplegable es lo mismo que elegir la ruta en el mapa o en el menú (dibujo, vista y tarjeta)
  $("f-z").onchange = (ev) => { if (ev.target.value === "") { F.z = ""; aplicar(); emit("rutaElegida", null); } else emit("elegirRuta", +ev.target.value); };
  $("f-foto").onclick = (ev) => { const v = ev.target.dataset.v; if (v) { F.foto = v; aplicar(); } };
  $("f-ver").onchange = (ev) => { F.ver = ev.target.checked; aplicar(); };
  $("f-vis").onchange = (ev) => { F.vis = ev.target.checked; aplicar(); };
  $("f-mi").onchange = (ev) => { F.mi = ev.target.value; aplicar(); };
  $("f-adv").onchange = (ev) => { F.adv = ev.target.value; aplicar(); };
  $("f-ico").onchange = (ev) => { F.ico = ev.target.value; aplicar(); };
  $("f-pr").onchange = (ev) => { F.pr = ev.target.value; aplicar(); };
  $("f-lr").onchange = (ev) => { F.lr = ev.target.checked; aplicar(); };
  $("f-cr").onchange = (ev) => { F.cr = ev.target.value; aplicar(); };
  on("marcas", () => { if (F.mi) aplicar(); });
  // Casillas de categorías y fuentes: delegación de eventos
  $("f-cats").onchange = (ev) => {
    const t = ev.target;
    if (t.dataset.cat !== undefined) {
      const c = +t.dataset.cat;
      if (t.checked) F.cats.add(c); else { F.cats.delete(c); for (const s of [...F.subs]) if (subCat.get(s) === c) F.subs.delete(s); }
    } else if (t.dataset.sub !== undefined) {
      const s = +t.dataset.sub;
      if (t.checked) { F.subs.add(s); F.cats.add(subCat.get(s)); } else F.subs.delete(s);
    }
    aplicar();
  };
  $("f-fu").onchange = (ev) => { const v = +ev.target.dataset.fu; if (ev.target.checked) F.fu.add(v); else F.fu.delete(v); aplicar(); };
}

const subCat = new Map();   // subcategoría -> categoría

/** Recuentos por grupo con el resto de filtros aplicados. */
function contar(omitir, clave) {
  const n = new Map();
  for (const e of E) if (pasa(e, omitir)) n.set(e[clave], (n.get(e[clave]) || 0) + 1);
  return n;
}

/** Los recuentos del panel de filtros cuestan: se calculan al momento solo si el panel está a la vista;
 * si no, cuando el navegador está libre o al abrir la pestaña (lo que llegue antes). */
let panelPendiente = false;
function programarPanel() {
  const $ = (id) => document.getElementById(id);
  if ($("f-cuenta")) $("f-cuenta").textContent = estado.filtrados.length.toLocaleString("es");
  $("n-fil").textContent = numActivos() || "";
  if (document.getElementById("v-filtros")?.classList.contains("activa")) { panelPendiente = false; actualizarPanel(); return; }
  if (panelPendiente) return;
  panelPendiente = true;
  const hecho = () => { if (panelPendiente) { panelPendiente = false; actualizarPanel(); } };
  if (window.requestIdleCallback) requestIdleCallback(hecho, { timeout: 1500 }); else setTimeout(hecho, 300);
}
/** Pone al día el panel ya (al abrir la pestaña de filtros). */
export function panelAlDia() { if (panelPendiente) { panelPendiente = false; actualizarPanel(); } }

function actualizarPanel() {
  if (!el) return;
  const $ = (id) => document.getElementById(id);
  const total = estado.filtrados.length;
  $("f-cuenta").textContent = total.toLocaleString("es");
  document.getElementById("n-fil").textContent = numActivos() || "";
  // Lugar
  const nCa = contar("lugar", "ca"), nP = new Map();
  for (const e of E) if (pasa(e, "lugar") && (F.ca === "" || e.ca === +F.ca)) nP.set(e.p, (nP.get(e.p) || 0) + 1);
  const opciones = (tabla, cuentas, valor, todas) => `<option value="">${todas}</option>` + [...tabla.keys()]
    .filter((i) => cuentas.has(i) || String(i) === valor)
    .sort((a, b) => coll.compare(tabla[a], tabla[b]))
    .map((i) => `<option value="${i}"${String(i) === valor ? " selected" : ""}>${esc(tabla[i])} (${cuentas.get(i) || 0})</option>`).join("");
  $("f-ca").innerHTML = opciones(T.ccaa, nCa, F.ca, "Todas las comunidades");
  $("f-p").innerHTML = opciones(T.prov, nP, F.p, "Todas las provincias");
  // Distancia al lugar buscado
  const l = estado.lugar, nKm = l ? contarRadios(RADIOS) : [];
  $("f-km").disabled = !l; $("f-km-nota").hidden = !!l;
  $("f-km").innerHTML = `<option value="">${l ? "A cualquier distancia de " + esc(l.n) : "A cualquier distancia"}</option>` +
    (l ? RADIOS.map((r, k) => `<option value="${r}"${String(r) === F.km ? " selected" : ""}>A menos de ${r} km (${nKm[k]})</option>`).join("") : "");
  for (const x of FACETAS) {
    const n = new Map();
    for (const e of E) if (pasa(e, "x." + x.id)) n.set(String(e.x[x.id]), (n.get(String(e.x[x.id])) || 0) + 1);
    $("f-x-" + x.id).innerHTML = x.valores.map(([k, nombre]) => `<label class="casilla${n.get(String(k)) ? "" : " cero"}"><input type="checkbox" data-fx="${x.id}" value="${k}"${F.fx[x.id].has(String(k)) ? " checked" : ""}>
      <span class="pt" style="background:var(--fx-${x.id}-${k})"></span>${esc(nombre)}<span class="n">${n.get(String(k)) || 0}</span></label>`).join("");
  }
  for (const c of CASILLAS) {
    const i = el.querySelector(`[data-cx="${c.id}"]`);
    i.checked = F.cx.has(c.id); i.parentElement.querySelector(".num").textContent = i.checked ? "" : `(${E.reduce((s, e) => s + (c.si(e) && pasa(e) ? 1 : 0), 0)})`;
  }
  // Categorías y subcategorías (dependientes)
  const nC = contar("cat", "c"), nS = contar("sub", "s");
  if (!subCat.size) for (const e of E) subCat.set(e.s, e.c);
  const cats = [...T.cat.keys()].sort((a, b) => (nC.get(b) || 0) - (nC.get(a) || 0));
  let h = "";
  for (const c of cats) {
    const n = nC.get(c) || 0;
    h += `<label class="casilla${n ? "" : " cero"}"><input type="checkbox" data-cat="${c}"${F.cats.has(c) ? " checked" : ""}>
      <span class="pt" style="background:${colorCategoria(T.cat[c])}"></span>${esc(T.cat[c])}<span class="n">${n}</span></label>`;
    if (F.cats.has(c) && T.sub.length) {
      const subs = [...subCat.keys()].filter((s) => subCat.get(s) === c && T.sub[s] !== T.cat[c]).sort((a, b) => (nS.get(b) || 0) - (nS.get(a) || 0));
      for (const s of subs) {
        const m = nS.get(s) || 0;
        h += `<label class="casilla sub${m ? "" : " cero"}"><input type="checkbox" data-sub="${s}"${F.subs.has(s) ? " checked" : ""}>${esc(T.sub[s])}<span class="n">${m}</span></label>`;
      }
    }
  }
  $("f-cats").innerHTML = h;
  // Línea del tiempo
  const nSi = contar("siglo", "si");
  // Las fichas con dos siglos cuentan en las dos barras
  const porSiglo = SIGLOS.map(() => 0);
  for (const [si, n] of nSi) for (const pos of POS_SIGLO[si]) porSiglo[pos] += n;
  const max = Math.max(1, ...porSiglo);
  $("f-barras").innerHTML = SIGLOS.map((i, k) => `<div class="${k >= F.s1 && k <= F.s2 ? "in" : ""}" style="height:${Math.max(2, 100 * Math.sqrt(porSiglo[k] / max))}%" title="${mayuscula(conSiglo(T.siglo[i]))}: ${porSiglo[k]}"></div>`).join("");
  $("f-s1").value = F.s1; $("f-s2").value = F.s2;
  $("f-sl1").textContent = cortaSiglo(T.siglo[SIGLOS[F.s1]]); $("f-sl2").textContent = cortaSiglo(T.siglo[SIGLOS[F.s2]]);
  $("f-nd").checked = F.nd; $("f-ndn").textContent = `(${nSi.get(SIN_FECHA) || 0})`;
  // Rutas
  const nZ = new Map();
  for (const e of E) if (e._z.length && pasa(e, "ruta")) for (const z of e._z) nZ.set(z, (nZ.get(z) || 0) + 1);
  const zonas = [...T.zona.keys()].filter((z) => nZ.has(z) || String(z) === F.z).sort((a, b) => coll.compare(T.zona[a], T.zona[b]));
  // Dos grupos: rutas con trazado (se dibujan en el mapa) y comarcas o agrupaciones (solo filtran)
  const conTrazado = new Set(estado.datos.rutas.map((r) => r.z));
  const opcZ = (z) => `<option value="${z}"${String(z) === F.z ? " selected" : ""}>${esc(T.zona[z])} (${nZ.get(z) || 0})</option>`;
  $("f-z").innerHTML = `<option value="">Todas</option>` +
    `<optgroup label="Rutas (se dibujan en el mapa)">${zonas.filter((z) => conTrazado.has(z)).map(opcZ).join("")}</optgroup>` +
    (zonas.some((z) => !conTrazado.has(z)) ? `<optgroup label="Comarcas y agrupaciones (solo filtran)">${zonas.filter((z) => !conTrazado.has(z)).map(opcZ).join("")}</optgroup>` : "");
  // Foto, verificados, fuente, visible
  for (const b of $("f-foto").children) b.classList.toggle("on", b.dataset.v === F.foto);
  $("f-ver").checked = F.ver; $("f-vis").checked = F.vis; $("f-mi").value = F.mi;
  let ver = 0; for (const e of E) if (e._verif && pasa(e)) ver++;
  $("f-vern").textContent = F.ver ? "" : `(${ver})`;
  // Advocación e iconografía (recuentos con los demás filtros)
  const nA = new Map(), nI = new Map();
  for (const e of E) {
    if (e._adv >= 0 && pasa(e, "adv")) nA.set(e._adv, (nA.get(e._adv) || 0) + 1);
    if (e._ico.length && pasa(e, "ico")) for (const k of e._ico) nI.set(k, (nI.get(k) || 0) + 1);
  }
  const opc = (tabla, n, sel) => [...tabla.keys()].filter((k) => n.get(k) || String(k) === sel).sort((a, b) => (n.get(b) || 0) - (n.get(a) || 0))
    .map((k) => `<option value="${k}"${String(k) === sel ? " selected" : ""}>${esc(tabla[k])} (${n.get(k) || 0})</option>`).join("");
  $("f-adv").innerHTML = `<option value="">Todas las advocaciones</option>` + opc(T.adv || [], nA, F.adv);
  $("f-ico").innerHTML = `<option value="">Toda la iconografía</option>` + opc(T.ico || [], nI, F.ico);
  // Patrimonio (Wikidata)
  const nPr = new Map(), nCr = new Map(); let nPa = 0, nL = 0;
  for (const e of E) {
    if (e._pr >= 0 && pasa(e, "pr")) { nPr.set(e._pr, (nPr.get(e._pr) || 0) + 1); nPa++; }
    if (e._cr.length && pasa(e, "cr")) for (const k of e._cr) nCr.set(k, (nCr.get(k) || 0) + 1);
    if (e._lr && pasa(e)) nL++;
  }
  $("f-pr").innerHTML = `<option value="">Cualquier protección o ninguna</option><option value="alguna"${F.pr === "alguna" ? " selected" : ""}>Con alguna protección (${nPa})</option>` +
    (T.pr || []).map((t, k) => `<option value="${k}"${String(k) === F.pr ? " selected" : ""}>${esc(t)} (${nPr.get(k) || 0})</option>`).join("");
  $("f-lr").checked = F.lr; $("f-lrn").textContent = `(${nL})`;
  $("f-cr").innerHTML = `<option value="">Cualquier maestro o autor</option>` + opc(T.cr || [], nCr, F.cr);
  const nF = contar("fuente", "fu");
  $("f-fu").innerHTML = [...T.fuente.keys()].map((f) => `<label class="casilla${nF.get(f) ? "" : " cero"}"><input type="checkbox" data-fu="${f}"${F.fu.has(f) ? " checked" : ""}>${esc(T.fuente[f])}<span class="n">${nF.get(f) || 0}</span></label>`).join("");
}
