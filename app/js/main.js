// Arranque, navegación por la dirección (#/…), panel deslizante y filtros.
import { CATS, VERS, EPOCAS, cargar, cargarDetalle, detalle, casos, filtro, filtrar, nFiltros, limpiarFiltros, azar, esc, ic, aviso } from "./datos.js";
import { iniciarMapa, mapa, pintar, borrarTrazo, resaltar, encuadrar, ZONAS, esMovil } from "./mapa.js";
import { pintarFicha, callar } from "./ficha.js";
import * as V from "./vistas.js";
import * as J from "./juegos.js";

const $ = (s) => document.querySelector(s), cont = $("#contenido"), panel = $("#panel");

/* ---- Panel: columna en el ordenador, hoja con tres alturas en el móvil ---- */
const ALTURAS = ["baja", "media", "alta"];
function hoja(x) { document.body.dataset.hoja = x; panel.style.transform = ""; if (x === "baja") panel.scrollTop = 0; }
document.addEventListener("hoja", (e) => hoja(e.detail));
{
  let y0 = null, dy = 0, t0 = 0, desdeAsa = false;
  const base = () => new DOMMatrix(getComputedStyle(panel).transform).m42; let b = 0;
  panel.addEventListener("touchstart", (e) => { if (!esMovil() || e.target.closest(".galeria")) { y0 = null; return; } desdeAsa = !!e.target.closest("#asa"); y0 = e.touches[0].clientY; b = base(); dy = 0; t0 = Date.now(); }, { passive: true });
  panel.addEventListener("touchmove", (e) => {
    if (y0 === null) return; dy = e.touches[0].clientY - y0;
    const alta = document.body.dataset.hoja === "alta";
    if (!desdeAsa && alta && (panel.scrollTop > 0 || dy < 0)) { y0 = null; return; }
    if (e.cancelable) e.preventDefault(); panel.classList.add("arrastra"); panel.style.transform = `translateY(${Math.max(0, b + dy)}px)`;
  }, { passive: false });
  const fin = () => {
    if (y0 === null) return; y0 = null; panel.classList.remove("arrastra");
    const n = ALTURAS.indexOf(document.body.dataset.hoja), rapido = Date.now() - t0 < 300;
    if (Math.abs(dy) < 40) return hoja(ALTURAS[n]);
    const paso = Math.abs(dy) > innerHeight * .4 && !rapido ? 2 : 1;
    hoja(ALTURAS[Math.max(0, Math.min(2, n + (dy < 0 ? paso : -paso)))]);
  };
  panel.addEventListener("touchend", fin); panel.addEventListener("touchcancel", fin);
  $("#asa").onclick = () => hoja(document.body.dataset.hoja === "alta" ? "baja" : ALTURAS[ALTURAS.indexOf(document.body.dataset.hoja) + 1]);
}

/* ---- Navegación ---- */
const memoria = new Map(); let actual = "";
function pagina() {
  const h = location.hash.replace(/^#\/?/, ""), [a, b] = h.split("/").map(decodeURIComponent);
  if (actual !== h) memoria.set(actual, panel.scrollTop);
  actual = h; document.body.dataset.vista = a || 'inicio'; callar(); J.salir(); borrarTrazo(); resaltar(null); cont.onclick = cont.onchange = null; document.body.classList.remove("de-noche"); cerrarFiltros();
  if (a === "azar") { const l = filtrar(); location.replace(`#/caso/${azar(l.length ? l : casos).id}`); return; }
  const alto = { "": "baja", caso: "media", ruta: "media", rutas: "media", cerca: "media" }[a || ""] || "alta";
  const v = { casos: () => V.listado(cont), caso: () => pintarFicha(cont, b), rutas: () => V.listaRutas(cont), ruta: () => V.ruta(cont, b), tiempo: () => V.tiempo(cont), jugar: () => (b ? J.jugar(cont, b) : J.menu(cont)), cuaderno: () => V.cuadernoV(cont), noche: () => V.noche(cont), cerca: () => V.cerca(cont), acerca: () => V.acerca(cont) }[a] || (() => V.portada(cont));
  if (!(a === "jugar" && b === "donde")) hoja(alto);
  if (!detalle.listo && (a === "caso" || (a === "jugar" && b))) {
    cont.innerHTML = `<p class="cargando">Abriendo el expediente…</p>`;
    cargarDetalle().then(() => { if (actual === h) pagina(); }, () => { if (actual === h) cont.innerHTML = `<p class="cargando">No se ha podido abrir el expediente. Comprueba la conexión y <a href="">vuelve a cargar</a>.</p>`; });
  } else v();
  document.querySelectorAll("#nav a").forEach((x) => { const on = x.dataset.v === ({ caso: "casos", ruta: "rutas", noche: "mapa", cerca: "mapa", acerca: "mapa" }[a] || a || "mapa"); x.classList.toggle("on", on); if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
  document.title = `${cont.querySelector("h1")?.textContent || "Inicio"} · Atlas del misterio`;
  panel.scrollTop = ["casos", "tiempo", "rutas", "cuaderno"].includes(h) ? memoria.get(h) || 0 : 0;
}

/* ---- Filtros ---- */
const cerrarFiltros = () => { $("#filtros").hidden = true; $("#b-filtros").setAttribute("aria-expanded", "false"); };
function abrirFiltros() {
  const chip = (g, k, t, on, cl = "") => `<button type="button" class="chip ${cl}" data-g="${g}" data-k="${k}" aria-pressed="${on}">${t}</button>`;
  const cas = [...new Set(casos.map((c) => c.ca))].sort((a, b) => a.localeCompare(b, "es"));
  $("#filtros").innerHTML = `<div class="f-cab"><h2>Filtros</h2><button type="button" data-limpiar>Limpiar</button><button type="button" class="x" aria-label="Cerrar">${ic("x")}</button></div>
  <h3>Categoría</h3><div class="chips">${Object.entries(CATS).map(([k, [t, i]]) => chip("c", k, ic(i) + t, filtro.c.has(k))).join("")}</div>
  <h3>Cuánto se sabe</h3><div class="chips">${Object.entries(VERS).map(([k, [t, cl]]) => chip("v", k, `<i class="pto ${cl}"></i>${t}`, filtro.v.has(k))).join("")}</div>
  <div class="dos"><label>Comunidad<select data-s="ca"><option value="">Todas</option>${cas.map((c) => `<option${filtro.ca === c ? " selected" : ""}>${c}</option>`).join("")}</select></label><label>Época<select data-s="ep"><option value="-1">Todas</option>${EPOCAS.map((e, i) => `<option value="${i}"${filtro.ep === i ? " selected" : ""}>${e[0]}</option>`).join("")}</select></label></div>
  ${[["foto", "Solo con imagen"], ["nuevos", "Solo los que no he leído"], ["guardados", "Solo mis guardados"], ["sinSens", "Ocultar casos con víctimas"]].map(([k, t]) => `<label class="tog"><input type="checkbox" data-b="${k}"${filtro[k] ? " checked" : ""}><i></i>${t}</label>`).join("")}
  <button type="button" class="btn ancho" data-ver></button>`;
  $("#filtros").hidden = false; $("#b-filtros").setAttribute("aria-expanded", "true"); contar();
}
const contar = () => { const b = $("#filtros [data-ver]"); if (b) { const n = filtrar().length; b.textContent = `Ver ${n} ${n === 1 ? "caso" : "casos"}`; } };
/** Aplica los filtros al mapa y a la vista que se esté mostrando. */
function aplicar(ajustar = true) {
  const l = filtrar(), n = nFiltros(); pintar(l); contar();
  $("#n-filtros").hidden = !n; $("#n-filtros").textContent = n;
  if (actual === "casos") V.listado(cont); if (actual === "tiempo") V.tiempo(cont);
  if (ajustar && l.length && (n || filtro.q)) encuadrar(l.map((c) => [c.lat, c.lon]), 9);
}
$("#filtros").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.g) { const s = filtro[b.dataset.g]; if (s.has(b.dataset.k)) s.delete(b.dataset.k); else s.add(b.dataset.k); b.setAttribute("aria-pressed", s.has(b.dataset.k)); aplicar(); }
  if (b.classList.contains("x")) cerrarFiltros();
  if ("limpiar" in b.dataset) { limpiarFiltros(); $("#q").value = ""; aplicar(); abrirFiltros(); }
  if ("ver" in b.dataset) { cerrarFiltros(); if (actual !== "casos") location.hash = "#/casos"; }
});
$("#filtros").addEventListener("change", (e) => {
  const d = e.target.dataset; if (d.s === "ca") filtro.ca = e.target.value; if (d.s === "ep") filtro.ep = +e.target.value; if (d.b) filtro[d.b] = e.target.checked; aplicar();
});
$("#b-filtros").onclick = () => ($("#filtros").hidden ? abrirFiltros() : cerrarFiltros());
let tq; $("#q").oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { filtro.q = e.target.value.trim(); if (actual !== "casos" && filtro.q) location.hash = "#/casos"; aplicar(); }, 200); };
$("#q").onkeydown = (e) => { if (e.key === "Enter") { e.target.blur(); clearTimeout(tq); filtro.q = e.target.value.trim(); if (actual !== "casos") location.hash = "#/casos"; aplicar(); } };

// Atajos que ponen un filtro: categorías y colores de la portada, categoría de la ficha y chips del listado
panel.addEventListener("click", (e) => {
  const c = e.target.closest("[data-cat]"), v = e.target.closest("[data-ver]:not(#filtros *)"), q = e.target.closest("[data-quita]");
  if (c || (v && v.dataset.ver)) { e.preventDefault(); limpiarFiltros(); $("#q").value = ""; if (c) filtro.c.add(c.dataset.cat); else filtro.v.add(v.dataset.ver); if (actual !== "casos") location.hash = "#/casos"; aplicar(); }
  if (q) { const [g, k] = q.dataset.quita.split(":"); if (g === "todo") { limpiarFiltros(); $("#q").value = ""; } else filtro[g].delete(k); aplicar(); }
});

/* ---- Botones del mapa ---- */
$("#marca").onclick = () => { if (location.hash && location.hash !== "#/") location.hash = "#/"; else { encuadrar(ZONAS.peninsula); hoja("baja"); } };
$("#b-azar").onclick = () => { if (location.hash === "#/azar") pagina(); else location.hash = "#/azar"; };
$("#b-cerca").onclick = () => { if (location.hash === "#/cerca") pagina(); else location.hash = "#/cerca"; };
$("#b-capas").onclick = () => { const c = $("#capas"); c.hidden = !c.hidden; $("#b-capas").setAttribute("aria-expanded", !c.hidden); };
document.querySelectorAll(".isla").forEach((b) => { b.onclick = () => { if (esMovil()) hoja("baja"); encuadrar(ZONAS[b.dataset.z]); }; });
document.querySelectorAll("#nav a").forEach((a) => a.addEventListener("click", () => { if (a.getAttribute("href") === (location.hash || "#/")) pagina(); }));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if (!$("#filtros").hidden) { cerrarFiltros(); $("#b-filtros").focus(); } else $("#capas").hidden = true; }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
});

/* ---- Arranque ---- */
try {
  await cargar();
  await iniciarMapa((id) => { if (location.hash === `#/caso/${id}`) hoja("media"); else location.hash = `#/caso/${id}`; });
  hoja("baja"); pintar(casos); pagina(); addEventListener("hashchange", pagina);
  cargarDetalle().then(() => { if (filtro.q) aplicar(false); }, () => {});
  mapa.on("click", () => { $("#capas").hidden = true; if (esMovil() && !document.body.classList.contains("apuntando")) hoja("baja"); });
  addEventListener("resize", () => mapa.invalidateSize());
} catch (e) {
  console.error(e); cont.innerHTML = `<p class="cargando">No se han podido abrir los expedientes. Comprueba la conexión y <a href="">vuelve a cargar</a>.<br><small>${esc(e.message)}</small></p>`;
}
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  const habiaControl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (habiaControl) location.reload(); });
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((reg) => {
    reg.update();
    document.getElementById("b-actualizar")?.addEventListener("click", async () => {
      aviso("Comprobando si hay una versión nueva…");
      try { await reg.update(); setTimeout(() => { if (!reg.installing && !reg.waiting) aviso("El atlas ya está actualizado."); }, 1800); }
      catch { aviso("No se pudo comprobar la actualización. Revisa la conexión."); }
    });
  }).catch((e) => console.warn("No se pudo comprobar la actualización:", e));
}
addEventListener("offline", () => aviso("Sin conexión: las fichas siguen disponibles; algunas imágenes y mapas, no."));
