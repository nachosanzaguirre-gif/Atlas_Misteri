// Navegación del móvil para los atlas con ATLAS.barraMovil: «Inicio» y «Más» en la barra, botón atrás del teléfono y aviso de filtros puestos.
import { estado, emit, on } from "./store.js";
import { estadoPanel, mostrarPestana, pestana, volver, esMovil } from "./ui.js";
import { actualizarHash, limpiar, numActivos, F } from "./filtros.js";
import { icono } from "./iconos.js";
import { ATLAS } from "../atlas/atlas.js";
import { parar as pararViaje } from "./viaje.js";

const $ = (id) => document.getElementById(id);
const capas = () => [...document.querySelectorAll(".capa")];
export const menuAbierto = () => !$("menu").classList.contains("oculto");
export function abrirMenu(ver) {
  $("menu").classList.toggle("oculto", !ver); $("b-menu").setAttribute("aria-expanded", ver);
  if (ver) $("menu").scrollTop = 0;
}

/** Cajas de herramientas del mapa (calor, capas históricas): se cierran con su propio botón. */
const cajas = () => ["calor-ctl", "historia"].map($).filter(Boolean);
const cerrarCajas = () => cajas().forEach((c) => c.querySelector('[data-cerrar-calor], [data-k="cerrar"], [data-a="cerrar"]')?.click());
/** Cierra los paneles independientes del mapa y detiene cualquier seguimiento GPS activo. */
export function cerrarHerramientasMapa() {
  cerrarCajas();
  if ($("viaje")) pararViaje();
}
const EN_MAPA = new Set(["calor", "historia", "expansion", "viaje"]);

/** Portada a la vista, desde arriba. */
export function irAInicio() {
  mostrarPestana("inicio"); estadoPanel("lleno");
  document.querySelector("#panel .contenido").scrollTop = 0;
}

/* ---------- botón atrás del teléfono ----------
   Cada paso hacia dentro (lista, ficha, sección abierta…) añade una entrada al historial, así que «atrás» deshace un paso
   y solo sale de la aplicación desde el inicio. La dirección sigue siendo la que escriben los filtros. */
let nivel = 0, sinHacer = 0, espera = 0;
const enInicio = () => pestana() === "inicio" && estadoPanel() !== "minimo";
/** Pasos que hay desde el inicio hasta lo que se ve. */
function hondura() {
  const v = pestana();
  return (enInicio() ? 0 : 1) + (v === "ficha" || v === "filtros" ? 1 : 0) + capas().length + (menuAbierto() ? 1 : 0) + (cajas().length ? 1 : 0) + ($("viaje") ? 1 : 0);
}
/** Deshace un paso. */
function paso() {
  const capa = capas().pop(), v = pestana();
  if (menuAbierto()) return abrirMenu(false);
  if (capa) {
    const b = capa.querySelector("[data-cerrar]");
    if (b) b.click(); else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return;
  }
  if (v === "ficha" || v === "filtros") {
    if (estadoPanel() === "minimo") estadoPanel("medio"); else volver();
    return;
  }
  if ($("viaje")) { pararViaje(); return; }
  if (cajas().length) return cerrarCajas();
  if (!enInicio()) irAInicio();
}
/** Iguala el historial con lo que se ve. */
function cuadrar() {
  clearTimeout(espera);
  espera = setTimeout(() => {
    if (!esMovil() || sinHacer) return;
    const h = hondura();
    for (; nivel < h; nivel++) history.pushState({ nav: nivel + 1 }, "", location.href);
    if (nivel > h) { sinHacer = 1; const d = h - nivel; nivel = h; history.go(d); }
  }, 60);
}
function iniciarAtras() {
  history.replaceState({ nav: 0 }, "", location.href);
  addEventListener("popstate", (ev) => {
    const a = ev.state?.nav;
    if (a === undefined) { nivel = 0; sinHacer = 0; history.replaceState({ nav: 0 }, "", location.href); return cuadrar(); }   // enlace normal (#…)
    if (sinHacer) { sinHacer = 0; actualizarHash(); return cuadrar(); }
    const pasos = nivel - a;
    nivel = a;
    if (pasos > 0) { if (hondura()) for (let k = 0; k < pasos; k++) paso(); else { history.back(); return; } }
    actualizarHash();
    cuadrar();
  });
}

/* ---------- menú «Más» ---------- */
function prepararMenu() {
  const menu = $("menu"), fijas = new Set(ATLAS.barraMovil.map(([s]) => s));
  // Las secciones que no caben en la barra, arriba y en grande
  const cab = document.createElement("div");
  cab.className = "menu-secciones";
  cab.innerHTML = ATLAS.barra.filter(([s]) => !fijas.has(s)).map(([s, t, i]) => `<button type="button" data-accion="${s}">${icono(i)}<span>${t}</span></button>`).join("");
  menu.prepend(cab);
  const act = document.createElement("button");
  act.type = "button"; act.className = "solo-movil"; act.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></svg>Buscar actualizaciones`;
  act.onclick = () => { abrirMenu(false); $("b-actualizar").click(); };
  menu.querySelector(".menu-version").before(act);
}

/* ---------- aviso de filtros: cuántas fichas se ven y cómo volver a verlas todas ---------- */
function iniciarAviso() {
  const b = document.createElement("button");
  b.id = "aviso-filtros"; b.type = "button"; b.hidden = true;
  document.body.appendChild(b);
  b.onclick = () => { limpiar(); };
  on("resultados", (res) => {
    b.hidden = !numActivos() || (F.z !== "" && numActivos() === 1);   // un paseo elegido ya tiene su tarjeta
    b.innerHTML = `<span><b class="num">${res.length}</b> de <span class="num">${estado.datos.elementos.length}</span></span><u>Ver todos</u>`;
    b.setAttribute("aria-label", `Se ven ${res.length} de ${estado.datos.elementos.length}. Quitar los filtros y ver todos`);
  });
}

export function iniciarMovil() {
  if (!ATLAS.barraMovil) return;
  document.documentElement.classList.add("nav-movil");
  // Las herramientas del mapa se abren con el mapa a la vista y de una en una
  on("accion", (a) => {
    if (!EN_MAPA.has(a)) cerrarHerramientasMapa();
    if (esMovil() && EN_MAPA.has(a) && a !== "viaje") {
      if (pestana() !== "lista") mostrarPestana("inicio");
      estadoPanel("minimo");
    }
  });
  $("menu").addEventListener("click", (ev) => {
    if (ev.target.closest("button[data-accion]")) cerrarHerramientasMapa();
  }, true);
  prepararMenu(); iniciarAviso(); iniciarAtras();
  if (esMovil() && !estado.hashInicial) {   // se abre con el mapa y la portada a medias
    estadoPanel("medio"); emit("vistaInicial");
    // La primera vez que se pasa al mapa, si nadie lo ha movido, el mapa se vuelve a centrar en toda la pantalla
    const o = new MutationObserver(() => { if (estadoPanel() !== "minimo") return; o.disconnect(); if (pestana() === "inicio") emit("vistaInicial"); });
    o.observe($("panel"), { attributes: true, attributeFilter: ["data-estado"] });
    $("mapa").addEventListener("pointerdown", () => o.disconnect(), { once: true });
  }
  for (const [n, o] of [[document.body, { childList: true }], [$("panel"), { attributes: true, attributeFilter: ["data-estado"] }], [$("menu"), { attributes: true, attributeFilter: ["class"] }],
    [document.querySelector("#panel .contenido"), { attributes: true, subtree: true, attributeFilter: ["class"] }]]) new MutationObserver(cuadrar).observe(n, o);
}
