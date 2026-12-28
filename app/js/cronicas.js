// Relatos en voz alta: unas cuantas fichas elegidas al azar, una detrás de otra, leídas con la voz del dispositivo.
// Se activa con ATLAS.relatos { titulo, uno, n, otras }; el texto de cada relato lo da propio.relato(e, d) =
// { parrafos: [], pregunta, respuesta }, y las fichas que entran, propio.enRelatos(e).
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, fechaCorta, cargarDetalle, paraJugar } from "./data.js";
import { abrirCapa } from "./ui.js";
import { icono } from "./iconos.js";
import { leer, callar } from "./accesibilidad.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

async function abrir() {
  const R = ATLAS.relatos, T = estado.datos.tablas;
  const { capa, cuerpo, cerrar } = abrirCapa("cronicas", R.titulo, { clara: false });
  cuerpo.innerHTML = `<p class="vacio">Cargando…</p>`;
  let D; try { D = await cargarDetalle(); } catch { cuerpo.innerHTML = `<p class="vacio">No se han podido cargar los relatos. Comprueba la conexión.</p>`; return; }
  let lista = [], n = 0, voz = false, turno = 0;
  const sortear = () => { const a = estado.datos.elementos.filter((e) => paraJugar(e) && (propio.enRelatos?.(e) ?? true)); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } lista = a.slice(0, R.n || 5); n = 0; };
  const parar = () => { turno++; callar(); };
  // Al cerrar la capa, por el botón, Esc o la barra, la voz se calla
  new MutationObserver((_, o) => { if (!capa.isConnected) { parar(); o.disconnect(); } }).observe(document.body, { childList: true });
  const pon = async () => {
    parar();
    const mio = turno, e = lista[n], r = propio.relato(e, D[e.i] || {}), ultimo = n === lista.length - 1;
    cuerpo.innerHTML = `<div class="noche">${e.f ? `<img src="${urlImagen(e, 960)}" crossorigin="anonymous" alt="">` : ""}<div class="n-txt"><small class="num">${esc(R.uno)} ${n + 1} de ${lista.length} · ${esc(T.prov[e.p])}, ${esc(fechaCorta(e, T))}</small>
      <h2>${esc(e.n)}</h2><p class="gancho">${esc(e.d)}</p>${r.parrafos.map((t) => `<p>${esc(t)}</p>`).join("")}
      <details><summary>${esc(r.pregunta)}</summary><p>${esc(r.respuesta)}</p><button type="button" class="btn" data-a="ficha">Abrir la ficha</button></details>
      <div class="n-acc"><button type="button" class="btn${voz ? " on" : ""}" data-a="voz">${icono(voz ? "pause" : "voz")}${voz ? "Parar" : "Escuchar"}</button>
        <button type="button" class="btn" data-a="sig">${icono(ultimo ? "shuffle" : "chevron_right")}${ultimo ? R.otras : "Siguiente"}</button></div></div></div>`;
    cuerpo.scrollTop = 0;
    if (!voz) return;
    const fin = await leer([e.n + ".", e.d, ...r.parrafos, ...(R.leeRespuesta ? [r.respuesta] : [])].join(" "));
    if (mio !== turno || !capa.isConnected) return;
    if (!fin || ultimo) { voz = false; pon(); return; }
    setTimeout(() => { if (mio === turno && capa.isConnected) { n++; pon(); } }, 1500);
  };
  cuerpo.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "voz") { voz = !voz; pon(); }
    else if (a === "sig") { if (n === lista.length - 1) sortear(); else n++; pon(); }
    else if (a === "ficha") { const i = lista[n]._i; cerrar(); emit("seleccion", { i, origen: "cronicas" }); }
  };
  sortear(); if (lista.length) pon();
}
export function iniciarCronicas() { if (ATLAS.relatos) on("accion", (a) => { if (a === "cronicas") abrir(); }); }
