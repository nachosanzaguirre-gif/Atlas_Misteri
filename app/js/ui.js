// Infraestructura de interfaz: panel deslizable, pestañas, menú, tema, avisos breves y capas a pantalla completa.
import { emit, on } from "./store.js";
import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";

const panel = () => document.getElementById("panel");

/** Cambia la vista del panel ("inicio" | "lista" | "filtros" | "ficha"). */
let anterior = "lista", hojaAnterior = "";
export function mostrarPestana(nombre) {
  if (nombre === "filtros") import("./filtros.js").then((m) => m.panelAlDia());
  const ahora = pestana();
  if (ahora !== nombre && ahora !== "ficha" && ahora !== "filtros") { anterior = ahora; hojaAnterior = estadoPanel(); }
  for (const t of VISTAS) document.getElementById("v-" + t).classList.toggle("activa", t === nombre);
  document.getElementById("t-filtros").setAttribute("aria-selected", nombre === "filtros");
}
const VISTAS = ["inicio", "lista", "filtros", "ficha"];
/** Vista abierta ahora en el panel. */
export const pestana = () => VISTAS.find((t) => document.getElementById("v-" + t).classList.contains("activa"));
/** Vuelve de la ficha o de los filtros a la vista de la que se venía. */
export const volver = () => { mostrarPestana(anterior); if (hojaAnterior && esMovil() && ATLAS.barraMovil) estadoPanel(hojaAnterior); };

/** Posición de la persiana inferior en el móvil: "minimo" | "medio" | "lleno". */
export function estadoPanel(e) {
  if (e) panel().dataset.estado = e;
  return panel().dataset.estado;
}

/** Aviso breve en pantalla. */
export function aviso(texto, ms = 2600) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());   // uno cada vez
  const d = document.createElement("div");
  d.className = "toast"; d.setAttribute("role", "status"); d.textContent = texto;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), ms);
}

/** Crea una capa modal a pantalla completa. Devuelve { capa, cuerpo, cerrar }. */
export function abrirCapa(id, titulo, { clara = true } = {}) {
  const previo = document.activeElement;
  document.getElementById(id)?.remove();
  const capa = document.createElement("div");
  capa.id = id; capa.className = "capa" + (clara ? " clara" : "");
  capa.setAttribute("role", "dialog"); capa.setAttribute("aria-label", titulo);
  capa.setAttribute("aria-modal", "true");
  capa.innerHTML = `<div class="capa-top"><h2>${titulo}</h2><button class="btn plano" data-cerrar aria-label="Cerrar">✕</button></div><div class="capa-cuerpo"></div>`;
  document.body.appendChild(capa);

  const superior = () => capa === [...document.querySelectorAll(".capa")].pop();
  const enfocables = () => [...capa.querySelectorAll('a[href], area[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, object, embed, [contenteditable="true"], [tabindex]:not([tabindex="-1"])')]
    .filter((e) => !e.hidden && e.getAttribute("aria-hidden") !== "true" && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  let cerrada = false, observador;
  const restaurarFoco = () => {
    const siguiente = [...document.querySelectorAll(".capa")].pop();
    if (previo?.isConnected && (!siguiente || siguiente.contains(previo))) previo.focus();
    else siguiente?.querySelector("[data-cerrar]")?.focus();
  };
  const limpiar = () => {
    if (cerrada) return;
    cerrada = true;
    document.removeEventListener("keydown", teclado);
    document.removeEventListener("focusin", vigilarFoco, true);
    observador?.disconnect();
    restaurarFoco();
  };
  const cerrar = () => { if (!cerrada) { capa.remove(); limpiar(); } };
  const teclado = (ev) => {
    if (!superior()) return;
    if (ev.key === "Escape") { ev.preventDefault(); cerrar(); return; }
    if (ev.key !== "Tab") return;
    const elementos = enfocables();
    if (!elementos.length) { ev.preventDefault(); capa.querySelector("[data-cerrar]")?.focus(); return; }
    const primero = elementos[0], ultimo = elementos[elementos.length - 1];
    if (ev.shiftKey && (document.activeElement === primero || !capa.contains(document.activeElement))) {
      ev.preventDefault(); ultimo.focus();
    } else if (!ev.shiftKey && (document.activeElement === ultimo || !capa.contains(document.activeElement))) {
      ev.preventDefault(); primero.focus();
    }
  };
  const vigilarFoco = (ev) => {
    if (!superior() || capa.contains(ev.target)) return;
    (enfocables()[0] || capa.querySelector("[data-cerrar]"))?.focus();
  };
  document.addEventListener("keydown", teclado);
  document.addEventListener("focusin", vigilarFoco, true);
  observador = new MutationObserver(() => { if (!capa.isConnected) limpiar(); });
  observador.observe(document.body, { childList: true });
  capa.querySelector("[data-cerrar]").onclick = cerrar;
  capa.querySelector("[data-cerrar]").focus();
  return { capa, cuerpo: capa.querySelector(".capa-cuerpo"), cerrar };
}

/** ¿Se ve la aplicación con la persiana inferior (móvil)? */
export const esMovil = () => window.innerWidth < 900;

/** Alto en píxeles de cada posición de la persiana (los mismos valores que en app.css). */
function alturas() {
  const H = window.innerHeight, barra = esMovil() ? document.getElementById("barra").offsetHeight : 0;
  return { minimo: 118, medio: H * 0.52, lleno: H - 68 - barra };
}
const ORDEN = ["minimo", "medio", "lleno"];

/** Persiana inferior del móvil. Se mueve arrastrando el asa, tirando del contenido hacia
 *  abajo cuando está arriba del todo, o con el botón de la flecha. Al soltar va a la posición más próxima según el impulso. */
function iniciarPersiana() {
  const p = panel(), cab = document.getElementById("hoja-cab"), boton = document.getElementById("b-hoja");
  const cont = p.querySelector(".contenido");
  let g = null, frenarClic = false;
  const zoom = () => parseFloat(getComputedStyle(p).getPropertyValue("--z")) || 1;   // «Texto grande» amplía el panel
  const empezar = (y) => { g = { y0: y, h0: p.getBoundingClientRect().height, desde: estadoPanel(), z: zoom(), puntos: [[performance.now(), y]], activo: false }; };
  const mover = (y) => {
    if (!g.activo) { g.activo = true; p.classList.add("arrastrando"); }
    const a = alturas();
    g.h = Math.max(a.minimo, Math.min(a.lleno, g.h0 + g.y0 - y));
    p.style.height = g.h / g.z + "px";
    g.puntos.push([performance.now(), y]);
    if (g.puntos.length > 6) g.puntos.shift();
  };
  const soltar = () => {
    const s = g; g = null;
    if (!s?.activo) return false;
    const [t1, y1] = s.puntos[s.puntos.length - 1], [t0, y0] = s.puntos[0];
    const parado = performance.now() - t1 > 90;
    const v = parado ? 0 : (y1 - y0) / Math.max(1, t1 - t0);      // px/ms, positivo hacia abajo
    const a = alturas(), meta = s.h - v * 220, dy = y1 - s.y0;
    let fin = ORDEN.reduce((m, k) => (Math.abs(a[k] - meta) < Math.abs(a[m] - meta) ? k : m));
    // Un gesto claro siempre cambia de posición, aunque sea corto
    if (fin === s.desde && (Math.abs(dy) > 45 || (Math.abs(v) > 0.3 && Math.abs(dy) > 12)))
      fin = ORDEN[Math.max(0, Math.min(2, ORDEN.indexOf(s.desde) + (dy < 0 ? 1 : -1)))];
    p.classList.remove("arrastrando");
    void p.offsetHeight;                                          // para que la animación parta de donde se soltó
    p.style.height = "";
    estadoPanel(fin);
    return true;
  };

  let id = null;
  cab.addEventListener("pointerdown", (ev) => { if (esMovil() && ev.button === 0 && id === null) { id = ev.pointerId; frenarClic = false; empezar(ev.clientY); } });
  cab.addEventListener("pointermove", (ev) => {
    if (!g || ev.pointerId !== id) return;
    if (!g.activo && Math.abs(ev.clientY - g.y0) < 6) return;
    if (!g.activo) { try { cab.setPointerCapture(id); } catch { /* el dedo ya se levantó */ } }
    mover(ev.clientY);
  });
  const fin = (ev) => { if (ev.pointerId !== id) return; id = null; if (soltar()) { frenarClic = true; setTimeout(() => { frenarClic = false; }, 80); } };
  cab.addEventListener("pointerup", fin); cab.addEventListener("pointercancel", fin);
  cab.addEventListener("click", (ev) => { if (frenarClic) { frenarClic = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
  boton.onclick = () => estadoPanel(estadoPanel() === "minimo" ? "medio" : "minimo");

  // Contenido: si está arriba del todo, tirar hacia abajo baja la persiana en vez de desplazar
  let t = null;
  cont.addEventListener("touchstart", (ev) => {
    t = null;
    if (!esMovil() || ev.touches.length !== 1 || ev.target.closest("input[type=range], select, textarea")) return;
    t = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, caja: ev.target.closest("#lista") || cont, modo: "" };
  }, { passive: true });
  cont.addEventListener("touchmove", (ev) => {
    if (!t) return;
    const { clientX: x, clientY: y } = ev.touches[0], dx = x - t.x, dy = y - t.y;
    if (!t.modo) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      t.modo = dy > 0 && dy > Math.abs(dx) && t.caja.scrollTop <= 0 && ev.cancelable ? "persiana" : "normal";
      if (t.modo === "persiana") empezar(y);
    }
    if (t.modo === "persiana") { ev.preventDefault(); mover(y); }
  }, { passive: false });
  const finToque = () => { if (t?.modo === "persiana") soltar(); t = null; };
  cont.addEventListener("touchend", finToque); cont.addEventListener("touchcancel", finToque);

  // El resto de la página se coloca según la posición de la persiana
  const reflejar = () => {
    const e = estadoPanel();
    document.documentElement.dataset.hoja = e;
    boton.setAttribute("aria-expanded", e !== "minimo");
    boton.setAttribute("aria-label", e === "minimo" ? "Subir el panel" : "Bajar el panel");
  };
  new MutationObserver(reflejar).observe(p, { attributes: true, attributeFilter: ["data-estado"] });
  reflejar();
}

export function iniciarUI() {
  // Filtros: el botón de arriba los abre y los cierra
  document.getElementById("t-filtros").onclick = () => {
    if (pestana() === "filtros" && estadoPanel() !== "minimo") { volver(); return; }
    mostrarPestana("filtros");
    if (estadoPanel() !== "lleno") estadoPanel("lleno");
  };
  iniciarPersiana();
  // Menú
  const menu = document.getElementById("menu"), bMenu = document.getElementById("b-menu");
  bMenu.onclick = (ev) => { ev.stopPropagation(); const v = menu.classList.toggle("oculto"); bMenu.setAttribute("aria-expanded", !v); };
  document.addEventListener("click", (ev) => {
    if (!menu.contains(ev.target)) { menu.classList.add("oculto"); bMenu.setAttribute("aria-expanded", false); }
    const capas = document.getElementById("capas");
    if (!capas.contains(ev.target) && !ev.target.closest("#b-capas")) capas.classList.add("oculto");
  });
  menu.onclick = (ev) => {
    const b = ev.target.closest("button[data-accion]");
    if (!b) return;
    menu.classList.add("oculto");
    bMenu.setAttribute("aria-expanded", "false");
    emit("accion", b.dataset.accion);
  };
  document.getElementById("b-capas").onclick = () => {
    const c = document.getElementById("capas"); c.classList.toggle("oculto");
    document.getElementById("b-capas").setAttribute("aria-expanded", !c.classList.contains("oculto"));
  };
  // Tema
  // Claro si no se ha elegido otro. La clave «tema» de versiones anteriores no vale: se guardaba sola, sin que nadie la eligiera
  ponerTema(usuario.leer("temaElegido", "claro"));
  document.getElementById("c-oscuro").onchange = () => emit("accion", "tema");
  on("accion", (a) => { 
    if (a !== "tema") return;
    const t = document.documentElement.dataset.tema === "oscuro" ? "claro" : "oscuro";
    usuario.guardar("temaElegido", t);
    ponerTema(t);
  });
  // Instalación de la PWA
  let promptInstalar = null;
  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault(); promptInstalar = ev;
    document.getElementById("b-instalar").classList.remove("oculto");
  });
  on("accion", async (a) => {
    if (a !== "instalar" || !promptInstalar) return;
    promptInstalar.prompt();
    await promptInstalar.userChoice; promptInstalar = null;
    document.getElementById("b-instalar").classList.add("oculto");
  });
}

function ponerTema(t) {
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]').content = t === "oscuro" ? "#020617" : "#ffffff";
  document.getElementById("txt-tema").textContent = t === "oscuro" ? "Modo claro" : "Modo oscuro";
  document.getElementById("c-oscuro").checked = t === "oscuro";
  emit("tema", t);
}
