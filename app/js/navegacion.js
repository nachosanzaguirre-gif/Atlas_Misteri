// Barra de secciones: abajo en el móvil, a la izquierda en el escritorio. Las secciones se eligen en atlas/atlas.js: «mapa» y «lista» mueven la persiana y las demás
// hacen lo mismo que su entrada del menú. Las que abren una capa dejan la barra a la vista para cambiar de sección.
import { emit } from "./store.js";
import { estadoPanel, mostrarPestana, pestana, esMovil } from "./ui.js";
import { icono } from "./iconos.js";
import { iniciarMovil, irAInicio, menuAbierto, abrirMenu, cerrarHerramientasMapa } from "./movil.js";
import { ATLAS } from "../atlas/atlas.js";

/** Acción del menú -> id de la capa que abre, cuando no se llaman igual. */
const CAPA = { mis: "mi-atlas", guiada: "ruta-guiada", "rutas-ciudades": "ruta-guiada", cobertura: "estadisticas", exportar: "estadisticas", "mis-rutas": "mi-ruta" };
const secciones = ATLAS.barra.map(([s]) => s).filter((s) => s !== "mapa" && s !== "lista");
const capaDe = (s) => document.getElementById(CAPA[s] || s)?.closest(".capa");

const cerrarCapas = () => { for (const c of [...document.querySelectorAll(".capa")].reverse()) c.querySelector("[data-cerrar]")?.click(); };

export function iniciarNavegacion() {
  const barra = document.getElementById("barra");
  // En el móvil puede haber otra barra (ATLAS.barraMovil), con «inicio» y «menu»
  let puesta;
  const poner = () => {
    const toca = (esMovil() && ATLAS.barraMovil) || ATLAS.barra;
    if (toca === puesta) return;
    puesta = toca;
    barra.innerHTML = toca.map(([s, texto, ico]) => `<button type="button" data-seccion="${s}">${icono(ico)}<span>${texto}</span></button>`).join("");
  };
  poner();
  barra.onclick = (ev) => {
    const s = ev.target.closest("[data-seccion]")?.dataset.seccion;
    if (!s) return;
    // Abrir «Más» no cambia de sección; las herramientas se cierran al elegir una opción del menú.
    if (s !== "menu") cerrarHerramientasMapa();
    if (puesta === ATLAS.barraMovil) {
      ev.stopPropagation();   // el clic no debe cerrar el menú que se acaba de abrir
      const abierto = menuAbierto();
      abrirMenu(false);
      if (s === "menu") { if (!abierto) { cerrarCapas(); abrirMenu(true); } return; }
      if (s === "inicio") { cerrarCapas(); irAInicio(); return; }
      if (s === "mapa") { cerrarCapas(); if (pestana() !== "lista") mostrarPestana("inicio"); estadoPanel("minimo"); return; }
      if (s === "lista") cerrarCapas();
    }
    // Si se vuelve a tocar la sección cuya capa está abierta, se cierra y se vuelve al mapa.
    if (capaDe(s)) {
      capaDe(s).querySelector("[data-cerrar]")?.click();
      if (s !== "mapa") { estadoPanel("minimo"); mostrarPestana("inicio"); return; }
    }
    for (const x of secciones) capaDe(x)?.querySelector("[data-cerrar]")?.click();
    if (s === "mapa") { mostrarPestana("inicio"); estadoPanel("minimo"); }
    else if (s === "lista") { mostrarPestana("lista"); estadoPanel("lleno"); }
    else { estadoPanel("minimo"); emit("accion", s); }
  };
  // El botón marcado sigue a lo que se ve, se abra o se cierre desde donde sea
  const marcar = () => {
    poner();
    const abierta = secciones.find(capaDe), movil = puesta === ATLAS.barraMovil;
    if (abierta) capaDe(abierta).classList.add("con-barra");
    if (movil) for (const c of document.querySelectorAll(".capa.clara")) c.classList.add("con-barra");
    const enMapa = esMovil() ? estadoPanel() === "minimo" || pestana() === "inicio" : pestana() === "inicio";
    let actual = abierta || (enMapa ? "mapa" : "lista");
    if (movil) {
      const hayCapa = document.querySelector(".capa");
      if (menuAbierto() || (hayCapa && !puesta.some(([s]) => s === abierta))) actual = "menu";
      else if (!abierta) actual = estadoPanel() === "minimo" ? "mapa" : pestana() === "inicio" ? "inicio" : "lista";
    }
    for (const b of barra.children) {
      if (b.dataset.seccion === actual) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
  };
  new MutationObserver(marcar).observe(document.body, { childList: true });
  new MutationObserver(marcar).observe(document.getElementById("panel"), { attributes: true, attributeFilter: ["data-estado"] });
  new MutationObserver(marcar).observe(document.querySelector("#panel .contenido"), { attributes: true, subtree: true, attributeFilter: ["class"] });
  new MutationObserver(marcar).observe(document.getElementById("menu"), { attributes: true, attributeFilter: ["class"] });
  document.getElementById("marca").onclick = () => (barra.querySelector("[data-seccion=inicio]") || barra.querySelector("[data-seccion=mapa]")).click();
  addEventListener("resize", marcar);
  iniciarMovil();
  marcar();
}

/** Alto en píxeles de la barra inferior (0 en el escritorio, donde va a la izquierda). */
export const altoBarra = () => !esMovil() ? 0 : document.getElementById("barra").offsetHeight;
