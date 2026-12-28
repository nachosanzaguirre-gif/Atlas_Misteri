// Lista de resultados en tarjetas, con desplazamiento virtual: solo se pintan las filas visibles.
import { estado, emit, on } from "./store.js";
import { icono } from "./iconos.js";
import { esc, urlImagen, fechaCorta, MARCA, valorFaceta } from "./data.js";
import { aplicar } from "./filtros.js";
import { ATLAS } from "../atlas/atlas.js";

const COL = 2, HUECO = 10, TEXTO = 104;   // tarjetas por fila, separación y alto del texto (coincide con .fila en el CSS)
let caja, relleno, pintadas = new Map(), ancho = 0, ALTO = 240;

/** Mide el ancho disponible: de él sale el alto de las tarjetas (foto de 4:3 y texto). Devuelve si ha cambiado. */
function medir() {
  const w = relleno.clientWidth;
  if (!w || w === ancho) return false;
  ancho = w; ALTO = Math.round((w - HUECO) / COL * 0.75) + TEXTO + HUECO;
  return true;
}
function rehacer() {
  relleno.style.height = Math.ceil(estado.filtrados.length / COL) * ALTO + "px";
  pintadas.forEach((n) => n.remove()); pintadas.clear();
}

export function iniciarLista() {
  caja = document.getElementById("lista");
  relleno = caja.querySelector(".relleno");
  caja.addEventListener("scroll", pintar, { passive: true });
  new ResizeObserver(() => { if (medir()) rehacer(); pintar(); }).observe(caja);      // cambia de alto con la ventana y con la persiana del móvil
  caja.addEventListener("click", (ev) => {
    const f = ev.target.closest(".fila");
    if (f) emit("seleccion", { i: +f.dataset.i, origen: "lista" });
  });
  caja.addEventListener("keydown", (ev) => {                 // flechas sobre la lista
    const L = estado.filtrados;
    if (!L.length) return;
    let pos = L.indexOf(estado.seleccion);
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") pos = Math.min(L.length - 1, pos + (ev.key === "ArrowDown" && pos >= 0 ? COL : 1));
    else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") pos = Math.max(0, pos - (ev.key === "ArrowUp" ? COL : 1));
    else return;
    ev.preventDefault();
    emit("seleccion", { i: L[pos], origen: "lista", quedarEnLista: true });
    asegurarVisible(pos);
  });
  const orden = document.getElementById("orden");
  orden.onchange = () => {
    estado.orden = orden.value;
    if (orden.value === "distancia" && !estado.origen) emit("pedirUbicacion");
    else aplicar();
  };
  on("resultados", (res) => {
    document.querySelector("#v-lista .resumen > span").hidden = res.length === estado.datos.elementos.length;   // ya lo dice el título
    document.getElementById("r-total").textContent = res.length.toLocaleString("es");
    document.getElementById("n-res").textContent = res.length.toLocaleString("es");
    caja.scrollTop = 0;
    medir(); rehacer();
    if (!res.length) relleno.innerHTML = `<div class="vacio">Ningún elemento cumple los filtros.</div>`;
    else relleno.querySelector(".vacio")?.remove();
    pintar();
  });
  on("seleccion", ({ i }) => {
    pintadas.forEach((n, k) => n.classList.toggle("sel", estado.filtrados[k] === i));
  });
  document.getElementById("r-todos").textContent = estado.datos.elementos.length.toLocaleString("es");
}

function asegurarVisible(pos) {
  const y = Math.floor(pos / COL) * ALTO;
  if (y < caja.scrollTop) caja.scrollTop = y;
  else if (y + ALTO > caja.scrollTop + caja.clientHeight) caja.scrollTop = y + ALTO - caja.clientHeight;
}

/** Pinta las filas del tramo visible (con margen) y retira las que salen. */
function pintar() {
  const res = estado.filtrados, E = estado.datos.elementos, T = estado.datos.tablas;
  const desde = Math.max(0, Math.floor(caja.scrollTop / ALTO) - 2) * COL;
  const hasta = Math.min(res.length, (Math.ceil((caja.scrollTop + (caja.clientHeight || 600)) / ALTO) + 2) * COL);
  for (const [k, n] of pintadas) if (k < desde || k >= hasta) { n.remove(); pintadas.delete(k); }
  for (let k = desde; k < hasta; k++) {
    if (pintadas.has(k)) continue;
    const e = E[res[k]];
    const d = document.createElement("div");
    d.className = "fila" + (estado.seleccion === e._i ? " sel" : "");
    d.dataset.i = e._i;
    d.style.top = Math.floor(k / COL) * ALTO + "px"; d.style.left = k % COL ? "calc(50% + 5px)" : 0; d.style.height = ALTO - HUECO + "px"; d.style.setProperty("--c", e._col);
    const img = e.f ? `<img loading="lazy" decoding="async" crossorigin="anonymous" src="${urlImagen(e, 330)}" alt="">`
      : `<div class="sinfoto" title="Sin foto libre">${icono(ATLAS.iconos?.[T.cat[e.c]])}</div>`;
    const dist = estado.orden === "distancia" && e._dist !== undefined ? `<span class="dist num">${e._dist < 10 ? e._dist.toFixed(1) : Math.round(e._dist)} km</span>` : "";
    // El sello dice el tipo o, si el atlas clasifica con una faceta, su valor
    const sello = MARCA ? `<span class="sello-cat pleno">${icono(ATLAS.iconos?.[T.cat[e.c]])}${esc(valorFaceta(MARCA, e.x[MARCA.id])?.[1])}</span>` : `<span class="sello-cat" title="${esc(T.cat[e.c])}">${esc(T.sub[e.s])}</span>`;
    d.innerHTML = `${img}<div class="tx">${sello}<b>${esc(e.n)}</b>
      <small>${esc(e.m || T.prov[e.p])} · <span class="num">${esc(fechaCorta(e, T))}</span>${estado.marcas?.get(e.i)?.leido ? " · leído" : ""}</small></div>${dist}`;
    relleno.appendChild(d);
    pintadas.set(k, d);
  }
}
