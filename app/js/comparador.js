// Comparador: dos elementos lado a lado con zoom y arrastre sincronizados, y comparación de dos zonas
// (comunidades o provincias) con sus recuentos por siglo, categoría y subcategoría.
import { estado, on } from "./store.js";
import { esc, urlImagen, lugar, colorCategoria, conSiglo } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { ATLAS } from "../atlas/atlas.js";

let elegido = null;   // primer elemento elegido para comparar

export function iniciarComparador() {
  on("herramienta", ({ h, i }) => {
    if (h !== "comparar") return;
    if (elegido === null || elegido === i) { elegido = i; aviso(`Elegido. Abre otro ${ATLAS.uno} y pulsa «⇆ Comparar»`, 3500); return; }
    const a = elegido; elegido = null; compararElementos(a, i);
  });
  on("accion", (a) => { if (a === "comparar-zonas") compararZonas(); });
}

/** Dos fotos con zoom sincronizado y sus datos. */
export function compararElementos(a, b) {
  const { elementos: E, tablas: T } = estado.datos;
  const { capa, cuerpo } = abrirCapa("comparador", "Comparar", { clara: false });
  const lado = (e) => `<div class="cmp-lado">
      <div class="area">${e.f ? `<img src="${urlImagen(e, 1280)}" crossorigin="anonymous" alt="${esc(e.n)}" draggable="false">` : '<p class="vacio">Sin foto</p>'}</div>
      <div class="cmp-datos"><h3>${esc(e.n)}</h3><p>${esc(lugar(e, T))}</p>
        <p>${esc(T.sub[e.s])} · ${T.siglo[e.si] === "Sin fecha" ? "sin fecha" : esc(conSiglo(T.siglo[e.si]))}${e.y ? " · " + e.y : ""}</p>
        ${e.f ? `<p class="credito">Foto: ${esc(e.a)} · ${esc(T.lic[e.l])}</p>` : ""}</div></div>`;
  cuerpo.innerHTML = `<div class="cmp">${lado(E[a])}${lado(E[b])}</div>
    <p class="cmp-ayuda">Rueda, pellizco o doble clic para ampliar las dos fotos a la vez · arrastra para moverlas juntas · 0 para ajustar</p>`;
  const areas = [...cuerpo.querySelectorAll(".area")], imgs = areas.map((x) => x.querySelector("img"));
  let s = 1, x = 0, y = 0;   // zoom y desplazamiento comunes (relativos al centro)
  const aplicar = () => imgs.forEach((img, k) => {
    if (!img) return;
    const ar = areas[k], w0 = img.naturalWidth || 1, h0 = img.naturalHeight || 1;
    const base = Math.min(ar.clientWidth / w0, ar.clientHeight / h0), w = w0 * base * s, h = h0 * base * s;
    img.style.width = w + "px"; img.style.height = h + "px";
    img.style.transform = `translate(${-w / 2 + x}px, ${-h / 2 + y}px)`;
  });
  imgs.forEach((im) => im && (im.onload = aplicar));
  const zoom = (f, cx = 0, cy = 0) => { const ns = Math.min(10, Math.max(1, s * f)), k = ns / s; x = cx - (cx - x) * k; y = cy - (cy - y) * k; s = ns; if (s === 1) x = y = 0; aplicar(); };
  const rel = (ev, ar) => { const r = ar.getBoundingClientRect(); return [ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2]; };
  const ptrs = new Map(); let d0 = 0;
  for (const ar of areas) {
    ar.addEventListener("wheel", (ev) => { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.2 : 1 / 1.2, ...rel(ev, ar)); }, { passive: false });
    ar.addEventListener("dblclick", (ev) => (s > 1 ? ((s = 1), (x = y = 0), aplicar()) : zoom(2.5, ...rel(ev, ar))));
    ar.addEventListener("pointerdown", (ev) => { ar.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 2) d0 = dist(); });
    ar.addEventListener("pointermove", (ev) => {
      if (!ptrs.has(ev.pointerId)) return;
      const [px, py] = ptrs.get(ev.pointerId); ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (ptrs.size === 1 && s > 1) { x += ev.clientX - px; y += ev.clientY - py; aplicar(); }
      else if (ptrs.size === 2) { const d = dist(); zoom(d / d0); d0 = d; }
    });
    const fin = (ev) => ptrs.delete(ev.pointerId);
    ar.addEventListener("pointerup", fin); ar.addEventListener("pointercancel", fin);
  }
  function dist() { const [[a1, b1], [a2, b2]] = [...ptrs.values()]; return Math.hypot(a1 - a2, b1 - b2) || 1; }
  const teclas = (ev) => { if (!document.body.contains(capa)) { document.removeEventListener("keydown", teclas); return; } if (ev.key === "+") zoom(1.25); else if (ev.key === "-") zoom(0.8); else if (ev.key === "0") { s = 1; x = y = 0; aplicar(); } };
  document.addEventListener("keydown", teclas);
  window.addEventListener("resize", aplicar);
}

/** Recuentos de una zona. clave "ca:3" o "p:12". */
function recuento(clave) {
  const [tipo, v] = clave.split(":"), E = estado.datos.elementos;
  const L = E.filter((e) => e[tipo] === +v);
  const por = (k) => { const m = new Map(); for (const e of L) m.set(e[k], (m.get(e[k]) || 0) + 1); return m; };
  return { L, siglo: por("si"), cat: por("c"), sub: por("s"), foto: L.filter((e) => e.f).length, ver: L.filter((e) => e._verif).length };
}

/** Comparación de dos zonas con barras enfrentadas. */
function compararZonas(a = "ca:0", b = "ca:1") {
  const T = estado.datos.tablas;
  const { cuerpo } = abrirCapa("comparar-zonas", "Comparar zonas");
  const opciones = (sel) => `<optgroup label="Comunidades">${T.ccaa.map((n, k) => `<option value="ca:${k}"${sel === "ca:" + k ? " selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>
    <optgroup label="Provincias">${T.prov.map((n, k) => [n, k]).sort((x, y) => x[0].localeCompare(y[0], "es")).map(([n, k]) => `<option value="p:${k}"${sel === "p:" + k ? " selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`;
  const pintar = () => {
    const A = recuento(a), B = recuento(b), nom = (c) => { const [t, v] = c.split(":"); return t === "ca" ? T.ccaa[v] : T.prov[v]; };
    const filas = (ma, mb, nombres, orden, color) => {
      const claves = [...new Set([...ma.keys(), ...mb.keys()])].sort(orden || ((p, q) => (mb.get(q) || 0) + (ma.get(q) || 0) - (mb.get(p) || 0) - (ma.get(p) || 0)));
      const max = Math.max(1, ...ma.values(), ...mb.values());
      return claves.map((k) => `<div class="enfrentada"><span class="num">${ma.get(k) || 0}</span><div class="izq"><div style="width:${(100 * (ma.get(k) || 0)) / max}%;${color ? "background:" + color(k) : ""}"></div></div>
        <span class="etq">${esc(nombres[k])}</span><div class="der"><div style="width:${(100 * (mb.get(k) || 0)) / max}%;${color ? "background:" + color(k) : ""}"></div></div><span class="num">${mb.get(k) || 0}</span></div>`).join("");
    };
    cuerpo.querySelector("[data-res]").innerHTML = `
      <div class="enfrentada cab"><b>${esc(nom(a))}</b><span></span><b>${esc(nom(b))}</b></div>
      <div class="cifras"><div><b class="num grande">${A.L.length}</b> elementos<br><span class="num">${A.foto}</span> con foto · <span class="num">${A.ver}</span> sin avisos</div>
        <div><b class="num grande">${B.L.length}</b> elementos<br><span class="num">${B.foto}</span> con foto · <span class="num">${B.ver}</span> sin avisos</div></div>
      <h3>Por ${ATLAS.epoca.una}</h3>${filas(A.siglo, B.siglo, T.siglo, (p, q) => T.sigloNum[p] - T.sigloNum[q])}
      <h3>Por categoría</h3>${filas(A.cat, B.cat, T.cat, null, (k) => colorCategoria(T.cat[k]))}
      <h3>Por subcategoría</h3>${filas(A.sub, B.sub, T.sub)}`;
  };
  cuerpo.innerHTML = `<div class="texto"><div class="fila-ctl"><select data-a aria-label="Primera zona">${opciones(a)}</select>
    <span>frente a</span><select data-b aria-label="Segunda zona">${opciones(b)}</select></div><div data-res></div></div>`;
  cuerpo.querySelector("[data-a]").onchange = (ev) => { a = ev.target.value; pintar(); };
  cuerpo.querySelector("[data-b]").onchange = (ev) => { b = ev.target.value; pintar(); };
  pintar();
}
