// Línea del tiempo de los atlas con periodos propios (ATLAS.epoca.lista): cuántas fichas hay en cada uno y cuáles.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, lugar, fechaCorta } from "./data.js";
import { abrirCapa } from "./ui.js";
import { icono } from "./iconos.js";

const PRIMERAS = 8;   // fichas que se ven de cada época antes de pedir el resto

function abrir() {
  const { elementos: E, tablas: T } = estado.datos, L = estado.filtrados.map((i) => E[i]);
  const G = T.siglo.map((t, k) => [t, L.filter((e) => e.si === k).sort((a, b) => (a.y ?? 0) - (b.y ?? 0)), T.sigloNum[k]]).sort((a, b) => a[2] - b[2]);
  const max = Math.max(1, ...G.map((g) => g[1].length));
  const { cuerpo, cerrar } = abrirCapa("tiempo", "Línea del tiempo");
  const hito = (e) => `<button type="button" class="hito-t" data-i="${e._i}"><span class="num">${esc(e.fe || fechaCorta(e, T))}</span>
      ${e.f ? `<img loading="lazy" src="${urlImagen(e, 250)}" crossorigin="anonymous" alt="">` : '<span class="sin"></span>'}<span><b>${esc(e.n)}</b><small>${esc(lugar(e, T))}</small></span></button>`;
  const resto = (l) => (l.length > PRIMERAS + 2 ? l.length - PRIMERAS : 0);   // por una o dos no se pone botón
  cuerpo.innerHTML = `<div class="texto"><p class="nota-peq">Respeta los filtros activos.</p>
    <p><button type="button" class="btn" data-datos>${icono("datos")}Ver el atlas en datos</button></p>
    <div class="histo">${G.map(([t, l], k) => `<button type="button" data-ep="${k}" title="${esc(t)}: ${l.length}"><i style="height:${Math.round(4 + 76 * l.length / max)}px"></i><b class="num">${l.length}</b><small>${esc(t.replace(/^Siglos? /, ""))}</small></button>`).join("")}</div>
    ${G.map(([t, l], k) => (l.length ? `<section class="epoca" data-epoca="${k}"><h2>${esc(t)}</h2>${l.slice(0, resto(l) ? PRIMERAS : l.length).map(hito).join("")}${resto(l) ? `<button type="button" class="btn mas-epoca" data-mas="${k}">Ver ${resto(l)} más</button>` : ""}</section>` : "")).join("")}
    <button type="button" class="btn chico tiempo-subir" data-subir>Épocas ↑</button></div>`;
  cuerpo.onclick = (ev) => {
    const ep = ev.target.closest("[data-ep]"), i = ev.target.closest("[data-i]");
    const mas = ev.target.closest("[data-mas]");
    if (mas) {
      const t = document.createElement("template"); t.innerHTML = G[mas.dataset.mas][1].slice(PRIMERAS).map(hito).join("");
      const primero = t.content.firstElementChild; mas.replaceWith(t.content); primero.focus({ preventScroll: true });
    } else if (ev.target.closest("[data-subir]")) cuerpo.scrollTo({ top: 0, behavior: "smooth" });
    else if (ep) cuerpo.querySelector(`[data-epoca="${ep.dataset.ep}"]`)?.scrollIntoView({ behavior: "smooth" });
    else if (i) { cerrar(); emit("seleccion", { i: +i.dataset.i, origen: "tiempo" }); }
    else if (ev.target.closest("[data-datos]")) { cerrar(); emit("accion", "estadisticas"); }
  };
}
export function iniciarTiempo() { on("accion", (a) => { if (a === "tiempo") abrir(); }); }
