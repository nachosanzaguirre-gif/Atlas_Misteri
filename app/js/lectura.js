// Modo de lectura (ATLAS.lectura): las fichas como un libro. Un índice de capítulos (temas, épocas y paseos) y, dentro de cada
// uno, las historias enteras una debajo de otra. Recuerda por dónde se iba, el tamaño de la letra y el papel.
// El cuerpo de cada historia lo da propio.leer(e, d, piezas); sin él, la descripción y la introducción de Wikipedia.
// ATLAS.lectura = true, o un objeto con lo que cambie de OPC.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, fechaCorta, conSiglo, mayuscula, lugar, cargarDetalle, FACETAS, valorFaceta } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { icono } from "./iconos.js";
import { usuario } from "./usuario.js";
import { marcar } from "./db.js";
import { abrirVisor } from "./visor.js";
import { piezas, imagenes } from "./detalle.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";
import { pedirIntros, intro, idiomaWiki, recortar, IDIOMAS } from "./wikipedia.js";
import { conEnlaces } from "./ficha.js";

const PALABRAS_MIN = 200;                       // palabras por minuto, para calcular la duración
const PAPELES = [["claro", "Claro"], ["sepia", "Sepia"], ["oscuro", "Oscuro"]];
const LETRAS = [16, 18, 20, 23, 27];
const ajustes = () => ({ letra: 1, papel: document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro", ...usuario.leer("lectura", {}) });
const puntos = () => usuario.leer("lecturaPuntos", {});   // capítulo -> ficha por la que se va
const leida = (e) => !!estado.marcas?.get(e.i)?.leido;
const n = (x) => x.toLocaleString("es");

const OPC = {
  clases: [["temas", "Temas"], ["epocas", "Épocas"], ["paseos", ATLAS.rutas?.titulo || "Rutas"]],   // temas, epocas, lugares y paseos
  lugares: "ca",                                // «lugares»: por comunidad («ca») o por provincia («p»)
  una: "historia", varias: "historias", leida: ["leída", "leídas", "leído entero"],
  lema: "Las historias seguidas, como un libro",
  parte: 120,                                   // un capítulo más largo se divide en partes
  minutos: true,                                // decir cuánto se tarda
  avisos: null,                                 // facetas que se avisan: { faceta: [valores] }; null, todo lo que no sea el primer valor
  ...(ATLAS.lectura === true ? {} : ATLAS.lectura),
};
const MAX_LISTA = 600;                          // fichas que se abren de una vez desde la lista
const CLASES = OPC.clases, orden = new Intl.Collator("es", { sensitivity: "base", numeric: true });
const hechos = new Map();                       // clase -> capítulos: los datos no cambian mientras está abierto

/** Capítulos de una clase: [{ k, n, ico, txt, L, partes }], con las fichas en el orden de lectura. */
function capitulos(clase) {
  if (hechos.has(clase)) return hechos.get(clase);
  const { elementos, tablas: T, rutas } = estado.datos, E = elementos.filter((e) => propio.enLectura?.(e) ?? true);
  const nombre = (a, b) => orden.compare(a.n, b.n), anio = (a, b) => (a.y ?? 9999) - (b.y ?? 9999) || nombre(a, b), pueblo = (a, b) => orden.compare(a.m || "", b.m || "") || nombre(a, b);
  const grupos = (tabla, campo) => { const G = tabla.map(() => []); for (const e of E) G[e[campo]]?.push(e);   // sin lugar conocido, solo entra en los otros capítulos
    return G; };
  let r;
  if (clase === "paseos") {
    const vale = new Set(E), G = new Map();
    for (const e of E) for (const z of e._z) G.set(z, [...(G.get(z) || []), e]);
    r = rutas.map((x) => ({ k: "p:" + (x.id ?? x.z), n: x.n, ico: x.ic || "rutas", txt: x.txt, L: x._p ? x._p.map((i) => elementos[i]).filter((e) => vale.has(e)) : (G.get(x.z) || []).sort((a, b) => (a.o ?? 999) - (b.o ?? 999) || pueblo(a, b)) }));
  } else if (clase === "lugares") {
    const p = OPC.lugares === "p";
    r = grupos(p ? T.prov : T.ccaa, OPC.lugares).map((L, k) => ({ k: "l:" + (p ? T.prov : T.ccaa)[k], n: (p ? T.prov : T.ccaa)[k], ico: "lugar", L: L.sort(p ? pueblo : anio), porPueblo: p })).sort(nombre);
  } else if (clase === "epocas") {
    r = grupos(T.siglo, "si").map((L, k) => ({ k: "e:" + T.siglo[k], n: mayuscula(conSiglo(T.siglo[k])), orden: T.sigloNum[k], ico: "tiempo", L: T.siglo[k] === "Sin fecha" ? [] : L.sort(ATLAS.epoca.lista ? anio : pueblo), porPueblo: !ATLAS.epoca.lista })).sort((a, b) => a.orden - b.orden);
  } else r = grupos(T.cat, "c").map((L, k) => ({ k: "t:" + T.cat[k], n: T.cat[k], ico: ATLAS.iconos?.[T.cat[k]], L: L.sort(anio) }));
  r = r.filter((c) => c.L.length).map((c) => {
    const P = Math.ceil(c.L.length / OPC.parte); if (P < 2) return c;
    const t = Math.ceil(c.L.length / P), dice = (e) => (c.porPueblo ? e.m || e.n : fechaCorta(e, T));
    return { ...c, partes: Array.from({ length: P }, (_, j) => { const L = c.L.slice(j * t, (j + 1) * t); return { k: `${c.k}#${j + 1}`, n: `${c.n} · ${j + 1} de ${P}`, ico: c.ico, L, tramo: [...new Set([dice(L[0]), dice(L.at(-1))])].join(" – ") }; }) };
  });
  hechos.set(clase, r);
  return r;
}
const sueltos = (clase) => capitulos(clase).flatMap((c) => c.partes || [c]);   // lo que se abre en el lector
const buscarCapitulo = (k) => CLASES.flatMap(([c]) => sueltos(c)).find((c) => c.k === k);

const palabras = (e, D) => (propio.voz?.(e, D[e.i] || {}) || [e.d]).filter(Boolean).join(" ").split(/\s+/).length;
const minutos = (c, D) => c.min ??= Math.max(1, Math.round(c.L.reduce((s, e) => s + palabras(e, D), 0) / PALABRAS_MIN));
const duracion = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
/** «22 historias · 8 min» */
const medida = (c, D) => `<span class="num">${n(c.L.length)}</span> ${c.L.length === 1 ? OPC.una : OPC.varias}${OPC.minutos ? ` · <span class="num">${duracion(minutos(c, D))}</span>` : ""}`;

async function pedirDetalle() {
  try { return await cargarDetalle(); } catch { aviso("No se han podido cargar los textos. Comprueba la conexión."); return null; }
}

/** Dónde se dejó la última lectura: { c: capítulo, pos } o null. */
function ultima() {
  const u = usuario.leer("lecturaUltima"), c = u && buscarCapitulo(u);
  if (!c) return null;
  const pos = c.L.findIndex((e) => e.i === puntos()[c.k]);
  return pos < 0 ? null : { c, pos };
}

// ---------- índice ----------
async function abrirIndice() {
  const D = await pedirDetalle(); if (!D) return;
  const { capa, cuerpo } = abrirCapa("lectura", "Leer");
  let clase = usuario.leer("lecturaClase"); if (!CLASES.some(([k]) => k === clase)) clase = CLASES[0][0];
  const abiertas = new Set();
  const pintar = () => {
    const P = puntos(), u = ultima();
    const dentro = (c, t = "") => {
      const l = c.L.filter(leida).length;
      return `${icono(c.ico)}<span><b>${esc(t || c.n)}</b><small>${medida(c, D)}${l ? ` · ${l === c.L.length ? OPC.leida[2] : `<span class="num">${n(l)}</span> ${OPC.leida[l === 1 ? 0 : 1]}`}` : P[c.k] ? " · empezado" : ""}</small>
        <i class="avance" aria-hidden="true"><i style="width:${Math.round(100 * l / c.L.length)}%"></i></i></span>`;
    };
    const boton = (c, t) => `<button type="button" data-k="${esc(c.k)}">${dentro(c, t)}</button>`;
    cuerpo.innerHTML = `<div class="texto indice">
      ${u ? `<button type="button" class="seguir" data-k="${esc(u.c.k)}">${icono("libro")}<span><small>Seguir leyendo</small><b>${esc(u.c.L[u.pos].n)}</b><small>${esc(u.c.n)} · <span class="num">${u.pos + 1} de ${u.c.L.length}</span></small></span>${icono("chevron_right")}</button>` : ""}
      <div class="segmentos" role="group" aria-label="Ordenar los capítulos">${CLASES.map(([k, t]) => `<button type="button" data-clase="${k}" aria-pressed="${k === clase}"${k === clase ? ' class="on"' : ""}>${esc(t)}</button>`).join("")}</div>
      ${OPC.nota ? `<p class="nota-peq">${esc(OPC.nota)}</p>` : ""}
      <div class="caps">${capitulos(clase).map((c) => (c.partes ? `<details data-de="${esc(c.k)}"${abiertas.has(c.k) ? " open" : ""}><summary>${dentro(c)}${icono("abajo")}</summary>${c.partes.map((p) => boton(p, p.tramo)).join("")}</details>` : boton(c))).join("")}</div></div>`;
    for (const x of cuerpo.querySelectorAll("details[data-de]")) x.ontoggle = () => abiertas[x.open ? "add" : "delete"](x.dataset.de);
  };
  cuerpo.onclick = (ev) => {
    const c = ev.target.closest("[data-clase]"), k = ev.target.closest("[data-k]");
    if (c) { clase = c.dataset.clase; usuario.guardar("lecturaClase", clase); pintar(); cuerpo.querySelector(`[data-clase="${clase}"]`).focus(); }
    else if (k) abrirLector(buscarCapitulo(k.dataset.k));
  };
  pintar();
  // Al volver del lector, el avance está al día
  const o = new MutationObserver(() => { if (!capa.isConnected) o.disconnect(); else if (!document.getElementById("lector")) { const y = cuerpo.scrollTop; pintar(); cuerpo.scrollTop = y; } });
  o.observe(document.body, { childList: true });
}

// ---------- lector ----------
/** Imágenes de una ficha: su galería o, si no tiene segunda parte, su foto. */
function fotosDe(e, d) {
  const T = estado.datos.tablas, I = imagenes(e, d);
  return I.length || !e.f ? I : [{ ...e, lic: T.lic[e.l], licu: T.licurl[e.l], l: T.lic[e.l], lu: T.licurl[e.l], p: "" }];
}
function historia(e, D, pos, total) {
  const T = estado.datos.tablas, d = D[e.i] || {}, im = fotosDe(e, d)[0], wiki = !ATLAS.detalle && idiomaWiki(e.wp);
  const F = d.e || [e.wp && { u: e.wp, t: `Wikipedia${IDIOMAS[wiki] || ""}` }, e.u && e.u !== e.wp && { u: e.u, t: T.fuente[e.fu] }].filter(Boolean);
  // Lo que no está documentado se avisa antes de empezar a leer
  const avisos = FACETAS.map((f) => [f, valorFaceta(f, e.x?.[f.id])]).filter(([f, v]) => v && (OPC.avisos ? OPC.avisos[f.id]?.includes(v[0]) : v !== f.valores[0]));
  const notas = [d.uf && "Está pendiente de contrastar con otra.", ...(propio.notasLectura?.(e, d) || []), !ATLAS.detalle && e.av].filter(Boolean);
  const texto = ATLAS.detalle ? "" : (e.d || "").replace(ATLAS.sobraEnTexto || /^$/, "").replace(wiki ? /Wikidata la describe como: .*$/ : /^$/, "").trim() || (wiki ? "" : e.d || "");
  return `<article data-pos="${pos}" id="lee-${pos}">
    <p class="l-donde"><span class="num">${pos + 1}/${total}</span> ${esc([e.fe || mayuscula(fechaCorta(e, T)), ATLAS.lugar ? e.lu || e.m || T.prov[e.p] : lugar(e, T)].join(" · "))}</p>
    <h2 tabindex="-1">${esc(e.n)}</h2>
    ${avisos.map(([f, v]) => `<p class="l-aviso" style="--c:var(--fx-${f.id}-${v[0]})"><b>${esc(v[1])}.</b> ${esc(v[3] || "")}</p>`).join("")}
    ${ATLAS.detalle && e.d ? `<p class="l-gancho">${esc(e.d)}</p>` : ""}
    ${im ? `<figure><button type="button" data-foto="${pos}" aria-label="Ampliar la imagen"><img src="${esc(urlImagen(im, 960))}" alt="${esc(im.p || e.n)}" loading="lazy" decoding="async" crossorigin="anonymous"></button>
      <figcaption>${im.ctx ? `<b>${esc(ATLAS.fotoContexto || "Contexto")}.</b> ` : ""}${im.p ? esc(im.p.replace(/\.$/, "")) + "." : ""} <small>Foto: ${esc(im.a)} · ${im.lu ? `<a href="${esc(im.lu)}" target="_blank" rel="noopener license">${esc(im.l)}</a>` : esc(im.l)}</small></figcaption></figure>` : ""}
    ${propio.leer?.(e, d, piezas) ?? (texto ? `<p>${conEnlaces(texto)}</p>` : "")}
    ${wiki !== "" && wiki !== false ? `<div class="l-wiki" data-wiki="${pos}" lang="${wiki}"></div>` : ""}
    <details class="l-fuentes"><summary>${F.length ? (F.length === 1 ? "Una sola fuente" : `<span class="num">${F.length}</span> fuentes`) : "Sobre estos datos"}</summary>${F.length ? `<ul>${F.map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a></li>`).join("")}</ul>` : `<p>${esc(T.fuente[e.fu])}</p>`}${notas.map((x) => `<p>${esc(x)}</p>`).join("")}</details>
    <p class="l-acc"><button type="button" data-fav="${pos}" aria-pressed="${!!estado.marcas?.get(e.i)?.fav}">${icono("estrella")}Favorit${OPC.leida[0].endsWith("a") ? "a" : "o"}</button><button type="button" data-ficha="${pos}">${icono("lugar")}Ficha y mapa</button></p>
  </article>`;
}

/** Abre un capítulo { k, n, L } por donde se dejó. Sin «k» (una lista filtrada) no guarda el punto. */
async function abrirLector(cap, desde) {
  const D = await pedirDetalle(); if (!D || !cap?.L.length) return;
  const L = cap.L, { capa, cuerpo, cerrar } = abrirCapa("lector", esc(cap.n), { clara: false });
  const sig = cap.k && (() => { const G = CLASES.map(([c]) => sueltos(c)).find((g) => g.some((c) => c.k === cap.k)) || []; return G[G.findIndex((c) => c.k === cap.k) + 1]; })();
  capa.querySelector(".capa-top").insertAdjacentHTML("beforeend", `<button type="button" class="btn plano" data-indice aria-expanded="false" aria-label="${mayuscula(OPC.varias)} de este capítulo"><span class="num" data-n></span>${icono("lista")}</button>
    <button type="button" class="btn plano" data-letra aria-expanded="false" aria-label="Letra y papel"><b aria-hidden="true">Aa</b></button><i class="l-barra" aria-hidden="true"><i></i></i>`);
  cuerpo.insertAdjacentHTML("beforebegin", `<div class="l-panel oculto" data-panel="indice"><ol>${L.map((e, k) => `<li><button type="button" data-ir="${k}">${esc(e.n)}</button></li>`).join("")}</ol></div>
    <div class="l-panel oculto" data-panel="letra"><div class="l-tam"><button type="button" class="btn" data-tam="-1" aria-label="Letra más pequeña">A−</button><button type="button" class="btn" data-tam="1" aria-label="Letra más grande">A+</button></div>
      <div class="segmentos" role="group" aria-label="Papel">${PAPELES.map(([k, t]) => `<button type="button" data-papel="${k}">${t}</button>`).join("")}</div></div>`);
  cuerpo.tabIndex = 0;
  cuerpo.innerHTML = `<div class="l-hoja"><header><h1>${esc(cap.n)}</h1>${cap.txt ? `<p>${esc(cap.txt)}</p>` : ""}${cap.tramo ? `<p>${esc(cap.tramo)}</p>` : ""}<p class="l-med">${medida(cap, D)}</p></header>
    ${L.map((e, k) => historia(e, D, k, L.length)).join("")}
    <footer><p>${cap.k ? "Fin del capítulo" : "Fin de la selección"}</p>${sig ? `<button type="button" class="btn l-sig" data-sig>Siguiente: ${esc(sig.n)}${icono("chevron_right")}</button>` : ""}<button type="button" class="btn plano" data-fin>Volver</button></footer></div>`;
  const A = [...cuerpo.querySelectorAll("article")], barra = capa.querySelector(".l-barra > i"), cuenta = capa.querySelector("[data-n]");
  const panel = (cual) => { for (const p of capa.querySelectorAll(".l-panel")) { const ver = p.dataset.panel === cual && p.classList.contains("oculto"); p.classList.toggle("oculto", !ver); capa.querySelector(`[data-${p.dataset.panel}]`).setAttribute("aria-expanded", ver); if (ver && cual === "indice") p.querySelector("[aria-current]")?.scrollIntoView({ block: "center" }); } };
  let pos = -1, acabado = false;
  // Textos de Wikipedia de lo que está cerca. Al llegar, lo que crece por encima de la vista se compensa para que la lectura no salte
  let espera = 0;
  const traerWiki = () => {
    clearTimeout(espera);
    espera = setTimeout(async () => {
      const k = actual(), cerca = [...cuerpo.querySelectorAll("[data-wiki]")].filter((x) => +x.dataset.wiki >= k - 2 && +x.dataset.wiki <= k + 10);
      if (!cerca.length) return;
      if (cerca.some((x) => intro(L[x.dataset.wiki].wp) === undefined)) await pedirIntros(cerca.map((x) => L[x.dataset.wiki].wp));
      if (!capa.isConnected) return;
      for (const x of cerca) {
        const e = L[x.dataset.wiki], t = intro(e.wp); if (t === undefined || !x.dataset.wiki) continue;   // sin conexión: se reintenta al seguir
        const antes = cuerpo.scrollHeight, arriba = x.offsetTop < cuerpo.scrollTop;
        delete x.dataset.wiki;
        if (t.length >= 40) x.innerHTML = `${recortar(t, 1500).split("\n").map((p) => `<p>${esc(p)}</p>`).join("")}<p class="l-lic" lang="es">Texto de <a href="${esc(e.wp)}" target="_blank" rel="noopener">Wikipedia${IDIOMAS[idiomaWiki(e.wp)]}</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener license">CC BY-SA 4.0</a></p>`;
        if (arriba) cuerpo.scrollTop += cuerpo.scrollHeight - antes;
      }
    }, 200);
  };
  const ir = (k) => { cuerpo.scrollTop = k ? A[k].offsetTop - 8 : 0; seguir(); };
  /** Historia que se está leyendo: la última que empieza por encima del primer tercio de la pantalla. */
  const actual = () => { const y = cuerpo.scrollTop + cuerpo.clientHeight / 3; let a = 0, b = A.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (A[m].offsetTop <= y) a = m; else b = m - 1; } return a; };
  function seguir() {
    barra.style.width = 100 * Math.min(1, cuerpo.scrollTop / Math.max(1, cuerpo.scrollHeight - cuerpo.clientHeight)) + "%";
    traerWiki();
    const k = actual(), fin = cuerpo.scrollTop > 0 && cuerpo.scrollTop + cuerpo.clientHeight > cuerpo.scrollHeight - 40;
    if (cap.k && sig && fin && !acabado) {        // capítulo acabado: la próxima vez se sigue por el siguiente
      const P = puntos(); delete P[cap.k]; P[sig.k] ||= sig.L[0].i;
      usuario.guardar("lecturaPuntos", P); usuario.guardar("lecturaUltima", sig.k); acabado = true; pos = k; cuenta.textContent = `${L.length}/${L.length}`; return;
    }
    if (k === pos && (fin || !acabado)) return;
    acabado = false;
    pos = k; cuenta.textContent = `${k + 1}/${L.length}`;
    capa.querySelector("[data-panel=indice] [aria-current]")?.removeAttribute("aria-current");
    capa.querySelector(`[data-ir="${k}"]`).setAttribute("aria-current", "true");
    if (cap.k) { usuario.guardar("lecturaPuntos", { ...puntos(), [cap.k]: L[k].i }); usuario.guardar("lecturaUltima", cap.k); }
  }
  const poner = (cambio) => {
    const o = { ...ajustes(), ...cambio }, k = Math.max(pos, 0), dy = cuerpo.scrollTop - A[k].offsetTop;
    if (cambio) usuario.guardar("lectura", o);
    capa.dataset.papel = o.papel; capa.style.setProperty("--letra", LETRAS[o.letra] + "px");
    if (cambio && cuerpo.scrollTop > 0) cuerpo.scrollTop = A[k].offsetTop + dy;   // al cambiar la letra no se pierde el sitio
    capa.querySelector('[data-tam="-1"]').disabled = o.letra === 0; capa.querySelector('[data-tam="1"]').disabled = o.letra === LETRAS.length - 1;
    for (const b of capa.querySelectorAll("[data-papel]")) if (b !== capa) { b.classList.toggle("on", b.dataset.papel === o.papel); b.setAttribute("aria-pressed", b.dataset.papel === o.papel); }
  };
  // Leída: cuando su final lleva un par de segundos a la vista. Pasar de largo o saltar con el índice no cuenta
  let antes = new Set();
  const reloj = setInterval(() => {
    if (!capa.isConnected) return clearInterval(reloj);
    if (document.hidden || document.querySelectorAll(".capa").length && [...document.querySelectorAll(".capa")].pop() !== capa) return;
    const a = cuerpo.scrollTop, b = a + cuerpo.clientHeight, ahora = new Set();
    for (let k = Math.max(0, pos - 2); k < Math.min(A.length, pos + 4); k++) { const f = A[k].querySelector(".l-fuentes").offsetTop; if (f > a && f < b) ahora.add(k); }
    for (const k of ahora) if (antes.has(k) && !leida(L[k])) marcar(L[k].i, "leido", Date.now()).catch((e) => console.warn("No se pudo guardar la lectura:", e));
    antes = ahora;
  }, 1200);
  cuerpo.addEventListener("scroll", seguir, { passive: true });
  capa.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) { if (!ev.target.closest(".l-panel")) panel(""); return; }
    const s = b.dataset;
    if ("indice" in s) panel("indice");
    else if ("letra" in s) panel("letra");
    else if (s.tam) poner({ letra: Math.min(LETRAS.length - 1, Math.max(0, ajustes().letra + +s.tam)) });
    else if (s.papel) poner({ papel: s.papel });
    else if (s.ir) { panel(""); ir(+s.ir); A[s.ir].querySelector("h2").focus({ preventScroll: true }); }
    else if (s.foto) { const e = L[s.foto], I = fotosDe(e, D[e.i] || {}); abrirVisor(I[0], I); }
    else if (s.fav) {
      const e = L[s.fav], v = !estado.marcas?.get(e.i)?.fav;
      try { await marcar(e.i, "fav", v); b.setAttribute("aria-pressed", v); } catch { aviso("No se pudo guardar"); }
    }
    else if (s.ficha) { const i = L[s.ficha]._i; cerrar(); document.querySelector("#lectura [data-cerrar]")?.click(); emit("seleccion", { i, origen: "lectura" }); }
    else if ("sig" in s) { cerrar(); abrirLector(sig); }
    else if ("fin" in s) cerrar();
  };
  poner();
  const guardado = desde ?? L.findIndex((e) => e.i === puntos()[cap.k]);
  ir(Math.max(0, guardado));
  cuerpo.focus({ preventScroll: true });
}

/** Lee lo que hay en la lista, con sus filtros y en su orden. */
const leerLista = () => {
  const { elementos: E } = estado.datos, L = estado.filtrados.slice(0, MAX_LISTA).map((i) => E[i]);
  if (!L.length) return aviso("No hay fichas que leer con estos filtros");
  if (estado.filtrados.length > MAX_LISTA) aviso(`Se abren los ${MAX_LISTA} primeros. Usa los filtros para elegir otros.`, 5000);
  abrirLector({ n: L.length === E.length ? `Todos los ${ATLAS.varios}` : "Tu selección", L });
};

export function iniciarLectura() {
  if (!ATLAS.lectura) return;
  on("accion", (a) => {
    if (a === "lectura") abrirIndice();
    else if (a === "leer-lista") leerLista();
    else if (a === "leer-seguir") { const u = ultima(); if (u) abrirLector(u.c); else abrirIndice(); }
  });
  // Entrada destacada en la portada, que ofrece seguir por donde se iba
  const portada = () => {
    const cifras = document.querySelector("#v-inicio .cifras-p"); if (!cifras) return;
    document.getElementById("p-leer")?.remove();
    const u = ultima();
    cifras.insertAdjacentHTML("afterend", `<div id="p-leer"><button type="button" class="seguir" data-accion="${u ? "leer-seguir" : "lectura"}">${icono("libro")}<span><b>${u ? "Seguir leyendo" : "Leer el atlas"}</b><small>${u ? `${esc(u.c.L[u.pos].n)} · ${esc(u.c.n)}` : esc(OPC.lema)}</small></span>${icono("chevron_right")}</button>${u ? `<button type="button" class="btn plano" data-accion="lectura">Todos los capítulos</button>` : ""}</div>`);
  };
  on("datos", portada);
  new MutationObserver((M) => { if (M.some((m) => [...m.removedNodes].some((x) => x.id === "lector"))) portada(); }).observe(document.body, { childList: true });
  const acc = document.querySelector("#v-lista .resumen .acciones");
  acc.insertAdjacentHTML("afterbegin", `<button type="button" class="btn chico" id="b-leer" title="Leer estas fichas seguidas">${icono("libro")}Leer</button>`);
  document.getElementById("b-leer").onclick = leerLista;
}
