// Visor de la foto a alta resolución con zoom y arrastre (rueda, doble clic, pellizco y teclado).
import { estado } from "./store.js";
import { esc, urlImagen, urlCommons, sitioFoto } from "./data.js";
import { abrirCapa } from "./ui.js";

/** Abre un elemento del atlas, un fichero de la galería o una foto propia ({ n, propia: URL de objeto, pie }).
 * Con «lista» (las fotos de una misma ficha) se pasa de una a otra con las flechas o deslizando el dedo. */
export function abrirVisor(e, lista = []) {
  const T = estado.datos.tablas;
  // Los elementos del atlas guardan la licencia como índice; los ficheros de la galería, con su texto y su enlace
  const lic = e.lic ?? T.lic[e.l], licu = e.lic ? e.licu : T.licurl[e.l];
  const { capa, cuerpo, cerrar } = abrirCapa("visor", esc(e.n), { clara: false });
  cuerpo.outerHTML = `<div class="area"><img alt="${esc(e.n)}" crossorigin="anonymous" draggable="false"></div>
    <div class="credito">${e.propia ? esc(e.pie) : e.il ? "Ilustración editorial generada para esta ficha · No es una fotografía documental" : `Foto: ${esc(e.a)} · ${licu ? `<a href="${esc(licu)}" target="_blank" rel="noopener license">${esc(lic)}</a>` : esc(lic)} · <a href="${urlCommons(e)}" target="_blank" rel="noopener">ver en ${sitioFoto(e).replace("Wikimedia ", "")} (original)</a>`} · rueda o pellizco para ampliar, doble clic para ajustar</div>`;
  const area = capa.querySelector(".area"), img = area.querySelector("img");
  // Primero una versión media (rápida) y luego la grande
  if (e.propia) img.src = e.propia;
  else {
    img.src = urlImagen(e, 960);
    const grande = new Image(); grande.crossOrigin = "anonymous";
    grande.onload = () => { img.src = grande.src; };
    grande.src = urlImagen(e, 1920);
  }
  const otra = (paso) => { const k = lista.indexOf(e); capa.querySelector("[data-cerrar]").click(); abrirVisor(lista[(k + paso + lista.length) % lista.length], lista); };
  if (lista.length > 1) {
    area.insertAdjacentHTML("afterend", `<button type="button" class="btn ant" aria-label="Foto anterior">‹</button><button type="button" class="btn sig" aria-label="Foto siguiente">›</button>`);
    capa.querySelector(".ant").onclick = () => otra(-1); capa.querySelector(".sig").onclick = () => otra(1);
  }

  let s = 1, x = 0, y = 0, base = 1;          // escala y desplazamiento
  const ajustar = () => {
    const w = img.naturalWidth || 960, h = img.naturalHeight || 720;
    base = Math.min(area.clientWidth / w, area.clientHeight / h);
    s = 1; x = 0; y = 0; aplicar();
  };
  const aplicar = () => {
    const w = (img.naturalWidth || 960) * base * s, h = (img.naturalHeight || 720) * base * s;
    img.style.width = w + "px"; img.style.height = h + "px";
    img.style.transform = `translate(${-w / 2 + x}px, ${-h / 2 + y}px)`;
  };
  img.onload = () => { if (s === 1) ajustar(); else aplicar(); };
  window.addEventListener("resize", ajustar);
  const zoom = (f, cx = area.clientWidth / 2, cy = area.clientHeight / 2) => {
    const ns = Math.min(12, Math.max(1, s * f));
    const k = ns / s;
    // mantiene fijo el punto bajo el cursor
    const ox = cx - area.clientWidth / 2, oy = cy - area.clientHeight / 2;
    x = ox - (ox - x) * k; y = oy - (oy - y) * k; s = ns;
    if (s === 1) { x = 0; y = 0; }
    aplicar();
  };
  area.addEventListener("wheel", (ev) => { ev.preventDefault(); const r = area.getBoundingClientRect(); zoom(ev.deltaY < 0 ? 1.25 : 0.8, ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  area.addEventListener("dblclick", (ev) => { const r = area.getBoundingClientRect(); s > 1 ? ajustar() : zoom(2.5, ev.clientX - r.left, ev.clientY - r.top); });
  // Punteros: arrastre con uno, pellizco con dos
  const ptrs = new Map(); let dist0 = 0;
  area.addEventListener("pointerdown", (ev) => { area.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 2) dist0 = distancia(); });
  area.addEventListener("pointermove", (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    const [px, py] = ptrs.get(ev.pointerId);
    ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (ptrs.size === 1 && s > 1) { x += ev.clientX - px; y += ev.clientY - py; aplicar(); }
    else if (ptrs.size === 2) {
      const d = distancia(), r = area.getBoundingClientRect();
      const [[ax, ay], [bx, by]] = [...ptrs.values()];
      zoom(d / dist0, (ax + bx) / 2 - r.left, (ay + by) / 2 - r.top); dist0 = d;
    }
  });
  let x0 = 0;
  area.addEventListener("pointerdown", (ev) => { x0 = ptrs.size === 1 ? ev.clientX : NaN; });
  const soltar = (ev) => ptrs.delete(ev.pointerId);
  area.addEventListener("pointerup", (ev) => { soltar(ev); const d = ev.clientX - x0; if (lista.length > 1 && s === 1 && Math.abs(d) > 60) otra(d < 0 ? 1 : -1); }); area.addEventListener("pointercancel", soltar);
  function distancia() { const [[ax, ay], [bx, by]] = [...ptrs.values()]; return Math.hypot(ax - bx, ay - by) || 1; }
  // Teclado: + − 0 y flechas
  const teclas = (ev) => {
    if (ev.key === "+" || ev.key === "=") zoom(1.25);
    else if (ev.key === "-") zoom(0.8);
    else if (ev.key === "0") ajustar();
    else if (lista.length > 1 && s === 1 && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) otra(ev.key === "ArrowRight" ? 1 : -1);
    else if (ev.key.startsWith("Arrow") && s > 1) {
      const d = 60; x += ev.key === "ArrowLeft" ? d : ev.key === "ArrowRight" ? -d : 0; y += ev.key === "ArrowUp" ? d : ev.key === "ArrowDown" ? -d : 0; aplicar();
    }
  };
  document.addEventListener("keydown", teclas);
  const salir = capa.querySelector("[data-cerrar]").onclick;
  capa.querySelector("[data-cerrar]").onclick = () => { document.removeEventListener("keydown", teclas); window.removeEventListener("resize", ajustar); salir(); };
  new MutationObserver((_, o) => { if (!document.body.contains(capa)) { document.removeEventListener("keydown", teclas); window.removeEventListener("resize", ajustar); if (e.propia) URL.revokeObjectURL(e.propia); o.disconnect(); } })
    .observe(document.body, { childList: true });
  void cerrar;
}
