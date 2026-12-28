// «Qué hay cerca» (con flecha de dirección y distancia), «Relacionados» en cada ficha, y «Mi pueblo».
import { estado, emit, on } from "./store.js";
import { esc, km, urlImagen, normaliza, lugar } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";

/** Rumbo en grados (0 = norte, 90 = este) de A hacia B. */
export function rumbo(la1, lo1, la2, lo2) {
  const r = Math.PI / 180, y = Math.sin((lo2 - lo1) * r) * Math.cos(la2 * r);
  const x = Math.cos(la1 * r) * Math.sin(la2 * r) - Math.sin(la1 * r) * Math.cos(la2 * r) * Math.cos((lo2 - lo1) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
const PUNTOS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
export const cardinal = (g) => PUNTOS[Math.round(g / 45) % 8];
export const flecha = (g) => `<svg class="flecha" viewBox="0 0 24 24" style="transform:rotate(${g.toFixed(0)}deg)" aria-hidden="true"><path d="M12 3l5 14-5-3-5 3z" fill="currentColor"/></svg>`;
export const distTxt = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(d < 10 ? 1 : 0).replace(".", ",")} km`);

/** Los n elementos más cercanos a un punto (excluye 'sin'). Devuelve [{ i, d, g }]. */
export function cercanos(la, lo, n = 8, sin = -1, filtro = () => true) {
  const E = estado.datos.elementos, r = [];
  for (const e of E) {
    if (e._i === sin || !filtro(e)) continue;
    const d = km(la, lo, e.la, e.lo);
    if (r.length < n || d < r[r.length - 1].d) {
      r.push({ i: e._i, d }); r.sort((a, b) => a.d - b.d); if (r.length > n) r.pop();
    }
  }
  return r.map((x) => ({ ...x, g: rumbo(la, lo, E[x.i].la, E[x.i].lo) }));
}

/** Cuenta todos los elementos dentro de un radio, sin truncar el resultado a un número máximo de candidatos. */
export function contarEnRadio(la, lo, radio = 25, sin = -1, filtro = () => true) {
  let total = 0;
  for (const e of estado.datos.elementos) {
    if (e._i === sin || !filtro(e)) continue;
    if (km(la, lo, e.la, e.lo) <= radio) total++;
  }
  return total;
}

/** Relacionados: misma subcategoría y siglo, preferentemente cerca; y los de su misma ruta. */
export function relacionados(i, n = 8) {
  const E = estado.datos.elementos, e = E[i];
  const puntos = [];
  for (const o of E) {
    if (o._i === i || !o.f) continue;
    let p = 0;
    if (o.s === e.s) p += 3; else if (o.c === e.c) p += 1;
    if (o.si === e.si && estado.datos.tablas.siglo[e.si] !== "Sin fecha") p += 2;
    if (o._z.some((z) => e._z.includes(z))) p += 2;
    if (o.m && o.m === e.m) p += 1;
    if (p < 4) continue;
    const d = km(e.la, e.lo, o.la, o.lo);
    puntos.push({ i: o._i, d, p: p - Math.min(3, d / 60) });
  }
  return puntos.sort((a, b) => b.p - a.p || a.d - b.d).slice(0, n);
}

export function iniciarCerca() {
  on("fichaPintada", ({ i, cont }) => {
    let c = cont.closest(".cuerpo").querySelector(".ficha-cerca");
    if (!c) { c = document.createElement("div"); c.className = "ficha-cerca"; cont.closest(".cuerpo").querySelector(".ficha-despues").prepend(c); }
    pintarFicha(i, c);
  });
  on("accion", (a) => { if (a === "mi-pueblo") abrirMiPueblo(); });
}

function tira(lista, conDir) {
  const E = estado.datos.elementos, T = estado.datos.tablas;
  return `<div class="tira">${lista.map((x) => { const e = E[x.i]; return `<button class="tira-item" data-i="${x.i}" title="${esc(e.n)}">
      ${e.f ? `<img loading="lazy" crossorigin="anonymous" src="${urlImagen(e, 250)}" alt="">` : '<span class="sin"></span>'}
      <span class="tira-n">${esc(e.n)}</span>
      <span class="tira-d num">${conDir ? flecha(x.g) + " " : ""}${distTxt(x.d)}${conDir ? " " + cardinal(x.g) : ""}</span>
      <span class="tira-s">${esc(T.sub[e.s])}</span></button>`; }).join("")}</div>`;
}

function pintarFicha(i, c) {
  const e = estado.datos.elementos[i];
  const cerca = cercanos(e.la, e.lo, 10, i), rel = relacionados(i);
  c.innerHTML = `<h3 class="sub">Qué hay cerca</h3>${tira(cerca, true)}
    ${rel.length ? `<h3 class="sub">Relacionados</h3>${tira(rel, false)}` : ""}`;
  c.onclick = (ev) => { const b = ev.target.closest("[data-i]"); if (b) emit("seleccion", { i: +b.dataset.i, origen: "cerca" }); };
}

// ---------- Mi pueblo ----------
function municipios() {
  const m = new Map();
  for (const e of estado.datos.elementos) if (e.m) {
    const k = e.m + "|" + e.p, x = m.get(k) || { nom: e.m, p: e.p, n: 0, la: 0, lo: 0 };
    x.n++; x.la += e.la; x.lo += e.lo; m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, la: x.la / x.n, lo: x.lo / x.n, t: normaliza(x.nom) }));
}

function abrirMiPueblo() {
  const T = estado.datos.tablas, M = municipios();
  const { cuerpo, cerrar } = abrirCapa("mi-pueblo", "Mi pueblo");
  const guardado = usuario.leer("miPueblo", null);
  cuerpo.innerHTML = `<div class="texto">
    <div class="fila-ctl"><input class="campo" list="lista-munis" placeholder="Escribe tu pueblo o ciudad…" aria-label="Municipio" data-q>
      <datalist id="lista-munis">${M.sort((a, b) => a.nom.localeCompare(b.nom, "es")).map((x) => `<option value="${esc(x.nom)} (${esc(T.prov[x.p])})">`).join("")}</datalist>
      <button class="btn chico" data-gps>Usar mi ubicación</button></div>
    <p class="nota-peq">Si tu pueblo no tiene ningún ${ATLAS.uno} en el atlas, usa tu ubicación: verás los más cercanos.</p>
    <div data-res></div></div>`;
  const res = cuerpo.querySelector("[data-res]");
  const mostrar = (nombre, la, lo, p) => {
    usuario.guardar("miPueblo", { nombre, la, lo, p });
    const E = estado.datos.elementos;
    const propios = p !== undefined ? E.filter((e) => e.m === nombre && e.p === p).map((e) => e._i) : [];
    const cerca = cercanos(la, lo, 24, -1, (e) => !(e.m === nombre && e.p === p)).filter((x) => x.d < 40);
    const radio = contarEnRadio(la, lo, 25);
    res.innerHTML = `<h2>${esc(nombre)}</h2>
      <div class="cifras4"><div><b class="num grande">${propios.length}</b><span>en el municipio</span></div>
        <div><b class="num grande">${radio}</b><span>a menos de 25 km</span></div>
        <div><b class="num grande">${cerca[0] ? distTxt(cerca[0].d) : "—"}</b><span>el siguiente más cercano</span></div></div>
      ${propios.length ? `<h3>En ${esc(nombre)}</h3>${tira(propios.map((i) => ({ i, d: km(la, lo, E[i].la, E[i].lo), g: rumbo(la, lo, E[i].la, E[i].lo) })), false)}` : ""}
      <h3>Alrededor (hasta 40 km)</h3>${cerca.length ? tira(cerca, true) : '<p class="vacio">No hay nada a menos de 40 km.</p>'}
      <p class="acciones-ruta"><button class="btn chico" data-a="pase">▶ Pase de todo</button> <button class="btn chico plano" data-a="mapa">Ver en el mapa</button></p>`;
    const todos = [...propios, ...cerca.map((x) => x.i)];
    res.onclick = (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.i) { cerrar(); emit("seleccion", { i: +b.dataset.i, origen: "pueblo" }); }
      else if (b.dataset.a === "pase") { cerrar(); emit("pase", { lista: todos }); }
      else if (b.dataset.a === "mapa") { cerrar(); emit("verPunto", { la, lo, z: 11 }); }
    };
  };
  cuerpo.querySelector("[data-q]").onchange = (ev) => {
    const q = normaliza(ev.target.value.replace(/\s*\(.*\)\s*$/, "")), prov = (ev.target.value.match(/\(([^)]+)\)\s*$/) || [])[1];
    const x = M.find((m) => m.t === q && (!prov || T.prov[m.p] === prov)) || M.find((m) => m.t.startsWith(q));
    if (x) mostrar(x.nom, x.la, x.lo, x.p); else aviso("No encuentro ese municipio en el atlas");
  };
  cuerpo.querySelector("[data-gps]").onclick = () => navigator.geolocation?.getCurrentPosition(
    (p) => {
      const { latitude: la, longitude: lo } = p.coords;
      const x = M.reduce((a, b) => (km(la, lo, b.la, b.lo) < km(la, lo, a.la, a.lo) ? b : a));
      if (km(la, lo, x.la, x.lo) < 3) mostrar(x.nom, x.la, x.lo, x.p); else mostrar("Mi ubicación", la, lo);
    }, () => aviso("No se pudo obtener tu ubicación"), { timeout: 15000, maximumAge: 300000 });
  if (guardado) mostrar(guardado.nombre, guardado.la, guardado.lo, guardado.p);
}
