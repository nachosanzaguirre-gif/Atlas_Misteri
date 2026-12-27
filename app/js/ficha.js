// Ficha de un caso: galería, relato, hechos, esquema, recorrido, fuentes y cuaderno personal.
import { CATS, VERS, casos, cuaderno, guardar, porId, rutas, esc, ic, ver, foto, propia, enlaceFoto, km, num, fila, aviso } from "./datos.js";
import { trazar, irA } from "./mapa.js";
import { ESQUEMAS, activarCuadrado } from "./esquemas.js";

const PREC = { e: "Punto exacto o casi exacto", m: "Punto aproximado dentro del municipio", z: "Punto orientativo: la zona es amplia o el lugar exacto no se conoce" };
const VOTOS = [["creo", "Hay algo más"], ["dudo", "No lo tengo claro"], ["no", "Tiene explicación"]];
export const nav = (c) => `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lon}`;

/** Resume las alertas de revisión existentes sin convertir el número de enlaces en una nota de fiabilidad. */
// Revisión individual por afirmaciones: se carga aparte y no bloquea la ficha si falta el JSON.
let revisionesCache;
function cargarRevisiones() {
  if (!revisionesCache) revisionesCache = fetch("/data/revision_documental.json?rev=1").then(r => r.ok ? r.json() : null)
    .then(d => new Map((d?.revisiones || []).map(x => [String(x.id), x])))
    .catch(() => new Map());
  return revisionesCache;
}
const TIPOS_REVISION = { hecho_documentado: "Hecho documentado", testimonio: "Testimonio", testimonio_y_actuacion_judicial: "Testimonio y actuación judicial", actuacion_judicial: "Actuación judicial", atribucion: "Atribución", datacion: "Datación", localizacion: "Localización", interpretacion: "Interpretación", hipotesis_alternativa: "Hipótesis alternativa", pendiente: "Pendiente" };
function htmlRevision(r) {
  if (!r?.afirmaciones?.length) return "";
  const filas = r.afirmaciones.map(a => {
    const tipo = TIPOS_REVISION[a.tipo] || String(a.tipo || "Afirmación").replaceAll("_", " ");
    const estado = String(a.estado || "pendiente").replaceAll("_", " ");
    const fuentes = (a.fuentes || []).filter(u => /^https?:\/\//i.test(u)).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">Fuente ${i + 1}</a>`).join(" · ");
    return `<article class="revision-afirmacion"><div class="revision-meta"><span>${esc(tipo)}</span><b>${esc(estado)}</b></div><p class="revision-texto">${esc(a.texto)}</p>${a.base ? `<p><b>Base de la revisión:</b> ${esc(a.base)}</p>` : ""}${a.limite ? `<p class="revision-limite"><b>Límite:</b> ${esc(a.limite)}</p>` : ""}${fuentes ? `<p class="revision-fuentes">${fuentes}</p>` : `<p class="revision-fuentes">Sin fuente enlazada en esta afirmación.</p>`}</article>`;
  }).join("");
  return `<section class="revision-documental"><h2>Revisión individual de afirmaciones</h2><p class="revision-nota">${esc(r.nota || "Revisión editorial específica. No sustituye la consulta de las fuentes ni convierte automáticamente una afirmación en hecho probado.")}</p>${filas}</section>`;
}
function conectarRevision(root, id) {
  cargarRevisiones().then(m => {
    const slot = [...root.querySelectorAll("[data-revision-slot]")].find(x => x.dataset.revisionSlot === String(id));
    if (slot) slot.outerHTML = htmlRevision(m.get(String(id)));
  });
}

function lecturaDocumental(c) {
  const alertas = [];
  if (c.sc) alertas.push("Pendiente de cotejo: el resumen aún no se ha comparado con el documento original.");
  if (c.rv) alertas.push("Contraste pendiente: algunas cifras del texto no aparecen en la referencia de Wikipedia enlazada.");
  if (c.uf) alertas.push("Fuente única localizada: conviene buscar otras investigaciones o documentos independientes.");
  if (c.fd) alertas.push("Fuentes por reforzar: la información localizada procede de prensa, turismo o páginas divulgativas.");
  const n = (c.w ? 1 : 0) + (c.e?.length || 0);
  return `<section class="lectura-doc"><h2>Lectura documental</h2>
  <p><b>${n} ${n === 1 ? "referencia enlazada" : "referencias enlazadas"}</b> en esta ficha (${c.w ? "incluye Wikipedia" : "sin enlace a Wikipedia"}${c.e?.length ? `; ${c.e.length} adicional${c.e.length === 1 ? "" : "es"}` : ""}).</p>
  ${alertas.length ? `<ul class="alertas-doc">${alertas.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="estado-doc">No constan alertas automáticas de revisión para esta ficha. Esto no equivale a una verificación independiente de todas sus afirmaciones.</p>`}
  <p class="pie">Los enlaces indican dónde ampliar la información, no que las fuentes sean independientes ni que respalden por igual todos los detalles. El apartado «Lo que se sabe» resume el contraste editorial; los testimonios, hipótesis e interpretaciones deben leerse según lo que expresamente se indica en el texto.</p></section>`;
}

function galeria(c) {
  if (!c.i.length) return `<div class="portada vacia">${ic(CATS[c.c][1])}<span>${c.s ? "Sin imágenes, por respeto a las víctimas" : "No hemos encontrado una imagen libre"}</span></div>`;
  return `${c.i.length > 1 ? `<div class="puntos"><span class="mono" id="n-foto">1/${c.i.length}</span></div>` : ""}<div class="galeria" tabindex="0" aria-label="Imágenes">${c.i.map((i, n) => `<figure><button type="button" data-foto="${n}" aria-label="Ampliar imagen ${n + 1}"><img data-f="${n ? "" : propia(c)}" src="${esc(foto(i, 500))}" alt="${esc(i.p || c.t)}" ${n ? 'loading="lazy"' : ""} decoding="async"></button><figcaption>${i.ctx ? "<b>Contexto.</b> " : ""}${esc(i.p)}<small>${esc(i.a)} · ${esc(i.l)}</small></figcaption></figure>`).join("")}</div>`;
}

export function pintarFicha(raiz, id) {
  const c = porId.get(id);
  if (!c) { raiz.innerHTML = `<p class="cargando">Ese expediente no existe. <a href="#/casos">Ver todos los casos</a></p>`; return; }
  if (!cuaderno.leido[id]) { cuaderno.leido[id] = Date.now(); guardar(); }
  const cerca = casos.filter((o) => o !== c).map((o) => [km(c, o), o]).sort((a, b) => a[0] - b[0]).slice(0, 4);
  const enRutas = rutas.filter((r) => r.p.includes(id)), e = ESQUEMAS[id], v = VERS[c.v];
  const b = (k, i, t, on) => `<button type="button" data-a="${k}" class="acc${on ? " on" : ""}" aria-pressed="${!!on}">${ic(i)}<span>${t}</span></button>`;
  raiz.innerHTML = `<article class="ficha" data-id="${id}">
  <div class="cab"><button type="button" class="volver" data-a="volver">${ic("chevron-left")}Volver</button><a class="cat" href="#/casos" data-cat="${c.c}">${ic(CATS[c.c][1])}${CATS[c.c][0]}</a></div>
  <h1>${esc(c.t)}</h1>
  <p class="meta">${ic("map-pin")}${esc(c.m)}${c.m === c.p ? "" : `, ${esc(c.p)}`} <span class="mono">${esc(c.f)}</span></p>
  ${galeria(c)}
  <p class="gancho">${esc(c.H)}</p>
  <div class="dictamen ${v[1]}"><b>${v[0]}</b><span>${v[2]}</span></div>
  ${c.s ? `<p class="nota-s">${ic("info")}Este caso tiene víctimas reales. No aparece en los juegos ni en la noche de historias.</p>` : ""}
  <div class="acciones">${b("fav", "heart", "Guardar", cuaderno.fav[id])}${b("visto", "footprints", "Estuve aquí", cuaderno.visto[id])}${b("oir", "volume-2", "Escuchar")}${b("compartir", "share-2", "Compartir")}<a class="acc" href="${nav(c)}" target="_blank" rel="noopener">${ic("navigation")}<span>Cómo llegar</span></a></div>
  <section><h2>Lo que se cuenta</h2><p>${esc(c.C)}</p></section>
  <section class="hechos"><h2>Lo que se sabe</h2><p>${esc(c.S)}</p></section>
  <section class="abierto"><h2>Para seguir pensando</h2><p>${esc(c.P)}</p></section>
  ${e ? `<section class="esquema"><h2>Esquema: ${e[0]}</h2>${e[1]}${e[2] ? `<p class="pie">${e[2]}</p>` : ""}<p class="pie">Dibujo propio del atlas, sin escala.</p></section>` : ""}
  ${c.z ? `<section class="trazo"><h2>${esc(c.z.t)}</h2><button type="button" class="btn" data-a="trazo">${ic("route")}Ver en el mapa</button>${c.z.n ? `<p class="pie">${esc(c.z.n)}</p>` : ""}</section>` : ""}
  <section><h2>¿Tú qué piensas?</h2><div class="votos">${VOTOS.map(([k, t]) => `<button type="button" data-voto="${k}" aria-pressed="${cuaderno.voto[id] === k}">${t}</button>`).join("")}</div>
  <label class="nota">Tus notas<textarea rows="2" placeholder="Solo se guardan en este dispositivo">${esc(cuaderno.nota[id])}</textarea></label></section>
  <section><h2>Fuentes y enlaces</h2><ul class="fuentes">
  ${c.w ? `<li><a href="https://es.wikipedia.org/wiki/${encodeURIComponent(c.w.replace(/ /g, "_"))}" target="_blank" rel="noopener">Wikipedia: ${esc(c.w)}${ic("external-link")}</a></li>` : ""}
  ${c.e.map((x) => `<li><a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}${ic("external-link")}</a></li>`).join("")}
  <li><a href="https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(c.w || c.t)}" target="_blank" rel="noopener">Más imágenes en Commons${ic("external-link")}</a></li></ul>
  <p class="pie">${PREC[c.pr]}. <span class="mono">${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}</span></p></section>
  ${lecturaDocumental(c)}
        <div data-revision-slot="${esc(id)}"></div>
  ${enRutas.length ? `<section><h2>En ruta</h2>${enRutas.map((r) => `<a class="chip" href="#/ruta/${r.id}">${ic(r.ic)}${esc(r.t)}</a>`).join("")}</section>` : ""}
  <section><h2>Expedientes parecidos</h2>${c.r.map((x) => fila(porId.get(x))).join("")}</section>
  <section><h2>Cerca de aquí</h2>${cerca.map(([d, o]) => fila(o, ` · <span class="mono">${d < 1 ? "menos de 1" : num(d)} km</span>`)).join("")}</section>
  </article>`;
  conectarRevision(raiz, id);
  raiz.onclick = (ev) => clic(ev, c, raiz);
  raiz.querySelector("textarea").onchange = (ev) => { const t = ev.target.value.trim(); if (t) cuaderno.nota[id] = t; else delete cuaderno.nota[id]; guardar(); aviso("Nota guardada"); };
  const g = raiz.querySelector(".galeria");
  if (g) g.onscroll = () => { const n = raiz.querySelector("#n-foto"); if (n) n.textContent = `${Math.round(g.scrollLeft / g.clientWidth) + 1}/${c.i.length}`; };
  activarCuadrado(raiz);
  irA(id);
}

async function clic(ev, c, raiz) {
  const f = ev.target.closest("[data-foto]"); if (f) return abrirVisor(c, +f.dataset.foto);
  const vo = ev.target.closest("[data-voto]");
  if (vo) {
    if (cuaderno.voto[c.id] === vo.dataset.voto) delete cuaderno.voto[c.id]; else cuaderno.voto[c.id] = vo.dataset.voto;
    guardar(); raiz.querySelectorAll("[data-voto]").forEach((b) => b.setAttribute("aria-pressed", cuaderno.voto[c.id] === b.dataset.voto)); return;
  }
  const b = ev.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a;
  if (a === "volver") { if (history.length > 1) history.back(); else location.hash = "#/"; }
  if (a === "fav" || a === "visto") {
    if (cuaderno[a][c.id]) delete cuaderno[a][c.id]; else cuaderno[a][c.id] = Date.now();
    const on = !!cuaderno[a][c.id]; guardar(); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    aviso(a === "fav" ? (on ? "Guardado en tu cuaderno" : "Quitado del cuaderno") : on ? "Sello conseguido" : "Sello retirado");
  }
  if (a === "trazo") { trazar(c.z); document.dispatchEvent(new CustomEvent("hoja", { detail: "baja" })); }
  if (a === "compartir") {
    const url = `${location.origin}/caso/${c.id}.html`;
    if (navigator.share) { try { await navigator.share({ title: c.t, text: c.H, url }); } catch { /* cancelado */ } }
    else { try { await navigator.clipboard.writeText(url); aviso("Enlace copiado"); } catch { prompt("Copia el enlace:", url); } }
  }
  if (a === "oir") {
    const sonando = leyendo();
    callar(); b.classList.toggle("on", !sonando); b.querySelector("span").textContent = sonando ? "Escuchar" : "Parar";
    if (!sonando) leer(textoVoz(c), () => { b.classList.remove("on"); b.querySelector("span").textContent = "Escuchar"; });
  }
}

/* ---- Voz del propio dispositivo ---- */
let turno = 0, activo = false;
export const textoVoz = (c) => [c.t + ".", c.H, "Lo que se cuenta.", c.C, "Lo que se sabe.", c.S, c.P];
export const leyendo = () => activo;
export function callar() { turno++; activo = false; window.speechSynthesis?.cancel(); }
export function leer(partes, fin) {
  if (!("speechSynthesis" in window)) { aviso("Este navegador no puede leer en voz alta."); fin?.(); return; }
  const mio = ++turno, voz = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("es")).sort((a, b) => (b.lang === "es-ES") - (a.lang === "es-ES"))[0];
  // Frase a frase: algunos móviles cortan los textos largos
  const frases = partes.flatMap((p) => p.match(/[^.!?…]+[.!?…»]*\s*/g) || [p]);
  activo = true;
  const sigue = (n) => {
    if (mio !== turno) return;
    if (n >= frases.length) { activo = false; fin?.(); return; }
    const u = new SpeechSynthesisUtterance(frases[n]); u.lang = "es-ES"; u.rate = .95; if (voz) u.voice = voz;
    u.onend = () => sigue(n + 1); u.onerror = (e) => { if (mio === turno) { activo = false; if (e.error !== "canceled" && e.error !== "interrupted") aviso("No se ha podido leer en voz alta."); fin?.(); } };
    speechSynthesis.speak(u);
  };
  sigue(0);
}

/* ---- Visor a pantalla completa ---- */
function abrirVisor(c, n) {
  const v = document.getElementById("visor"), previo = document.activeElement;
  const cerrar = () => { v.hidden = true; document.removeEventListener("keydown", tecla); previo?.focus(); };
  const pon = (k) => {
    n = (k + c.i.length) % c.i.length; const i = c.i[n];
    v.innerHTML = `<button type="button" class="x" aria-label="Cerrar">${ic("x")}</button><img data-f src="${esc(foto(i, 1280))}" alt="${esc(i.p || c.t)}">
    ${c.i.length > 1 ? `<button type="button" class="ant" aria-label="Anterior">${ic("chevron-left")}</button><button type="button" class="sig" aria-label="Siguiente">${ic("chevron-right")}</button>` : ""}
    <p>${esc(i.p)}<small>${esc(i.a)} · ${i.lu ? `<a href="${esc(i.lu)}" target="_blank" rel="noopener">${esc(i.l)}</a>` : esc(i.l)} · <a href="${enlaceFoto(i)}" target="_blank" rel="noopener">Original en Wikimedia Commons</a></small></p>`;
    v.querySelector(".x").onclick = cerrar;
    if (c.i.length > 1) { v.querySelector(".ant").onclick = () => pon(n - 1); v.querySelector(".sig").onclick = () => pon(n + 1); }
  };
  const tecla = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); cerrar(); } if (e.key === "ArrowLeft") pon(n - 1); if (e.key === "ArrowRight") pon(n + 1); };
  let x0 = null;
  v.ontouchstart = (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; };
  v.ontouchend = (e) => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) pon(n + (d < 0 ? 1 : -1)); };
  v.onclick = (e) => { if (e.target === v) cerrar(); };
  pon(n); v.hidden = false; v.querySelector(".x").focus(); document.addEventListener("keydown", tecla);
}
