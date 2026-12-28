// Estadísticas con gráficos SVG propios (sin librerías) del conjunto filtrado, cobertura frente a la
// obra de referencia (solo recuentos por provincia) y exportación de la selección.
import { estado, emit, on } from "./store.js";
import { esc, colorCategoria, FACETAS, MARCA, valorFaceta, mayuscula } from "./data.js";
import { verSolo } from "./portada.js";
import { F } from "./filtros.js";
import { propio } from "../atlas/propio.js";
import { abrirCapa } from "./ui.js";
import { csv, xlsx, gpx } from "./exportar.js";
import { ATLAS } from "../atlas/atlas.js";
import { cobertura, localidades } from "../atlas/textos.js";

export function iniciarStats() {
  on("accion", (a) => {
    if (a === "estadisticas") abrir("graficos");
    else if (a === "cobertura") abrir("cobertura");
    else if (a === "exportar") abrir("exportar");
  });
}

function abrir(p) {
  const { cuerpo, cerrar } = abrirCapa("estadisticas", "Estadísticas");
  cuerpo.innerHTML = `<div class="subpestanas" role="tablist">
    ${[["graficos", "Conjunto filtrado"], ...(ATLAS.cobertura ? [["cobertura", "Cobertura"]] : []), ["exportar", "Exportar"]].map(([k, t]) => `<button role="tab" data-p="${k}" aria-selected="${k === p}">${t}</button>`).join("")}
    </div><div class="texto" data-c></div>`;
  const pintar = (k) => {
    cuerpo.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-selected", b.dataset.p === k));
    const c = cuerpo.querySelector("[data-c]");
    if (k === "graficos") graficos(c); else if (k === "cobertura") pintarCobertura(c); else exportar(c);
  };
  cuerpo.querySelector(".subpestanas").onclick = (ev) => { const b = ev.target.closest("[data-p]"); if (b) pintar(b.dataset.p); };
  // Las barras de una faceta o las filas de una lista llevan a sus fichas
  cuerpo.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-fx]"), i = ev.target.closest("[data-i]");
    if (b) { cerrar(); verSolo(() => F.fx[b.dataset.fx].add(b.dataset.v)); }
    else if (i) { cerrar(); emit("seleccion", { i: +i.dataset.i, origen: "estadisticas" }); }
  });
  pintar(p);
}

const cuenta = (L, k) => { const m = new Map(); for (const e of L) m.set(e[k], (m.get(e[k]) || 0) + 1); return m; };

function graficos(c) {
  const { elementos: E, tablas: T } = estado.datos, L = estado.filtrados.map((i) => E[i]);
  if (!L.length) { c.innerHTML = `<p class="vacio">No hay resultados con los filtros actuales.</p>`; return; }
  const conFoto = L.filter((e) => e.f).length;
  c.innerHTML = `
    <div class="cifras4">
      <div><b class="num grande">${L.length.toLocaleString("es")}</b><span>${ATLAS.varios}</span></div>
      <div><b class="num grande">${Math.round((100 * conFoto) / L.length)} %</b><span>con foto</span></div>
      <div><b class="num grande">${new Set(L.map((e) => e.p)).size}</b><span>provincias</span></div>
      <div><b class="num grande">${new Set(L.map((e) => e.m).filter(Boolean)).size.toLocaleString("es")}</b><span>municipios</span></div>
    </div>
    ${propio.datos?.(L, T) || ""}
    ${FACETAS.map((f) => `<h3>${esc(f.titulo)}</h3>${barrasFaceta(L, f)}`).join("")}
    <h3>${ATLAS.epoca.lista ? "Por época" : "Línea del tiempo"}</h3>${columnasSiglo(L, T)}
    <div class="dos-col"><div><h3>Categorías</h3>${donut(cuenta(L, "c"), T.cat, (k) => colorCategoria(T.cat[k]))}</div>
      ${T.sub.length === T.cat.length && T.sub.every((x) => T.cat.includes(x)) ? "" : `<div><h3>Subcategorías principales</h3>${barras(cuenta(L, "s"), T.sub, 10)}</div>`}</div>
    <h3>Por comunidad autónoma</h3>${barrasFoto(L, "ca", T.ccaa)}
    <h3>Provincias con más ${ATLAS.varios}</h3>${barras(cuenta(L, "p"), T.prov, 15)}
    <h3>Municipios con más ${ATLAS.varios}</h3>${barras(cuenta(L.filter((e) => e.m), "m"), null, 15)}`;
}

/** Una barra por valor de la faceta, con su color; al tocarla se ven sus fichas. */
function barrasFaceta(L, f) {
  const n = new Map(); for (const e of L) n.set(String(e.x[f.id]), (n.get(String(e.x[f.id])) || 0) + 1);
  const top = Math.max(1, ...n.values());
  return f.valores.map(([k, t], j) => { const v = n.get(String(k)) || 0; return `<button type="button" class="barra" data-fx="${f.id}" data-v="${k}"><span>${f.orden ? `${j + 1}. ` : ""}${esc(t)}</span><div class="pista"><div class="b" style="width:${(100 * v) / top}%;background:var(--fx-${f.id}-${k})"></div></div><span class="num">${v}</span></button>`; }).join("");
}

/** Columnas apiladas por siglo y categoría (o por el valor de la faceta que da color al mapa). */
function columnasSiglo(L, T) {
  const sig = [...new Set(L.map((e) => e.si))].sort((a, b) => T.sigloNum[a] - T.sigloNum[b]);
  const grupo = MARCA ? (e) => String(e.x[MARCA.id]) : (e) => e.c, color = (ct) => (MARCA ? `var(--fx-${MARCA.id}-${ct})` : colorCategoria(T.cat[ct])), nombre = (ct) => (MARCA ? valorFaceta(MARCA, ct)?.[1] : T.cat[ct]);
  const cats = MARCA ? MARCA.valores.map((v) => String(v[0])) : [...cuenta(L, "c")].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const m = new Map(sig.map((s) => [s, new Map()]));
  for (const e of L) m.get(e.si).set(grupo(e), (m.get(e.si).get(grupo(e)) || 0) + 1);
  const tot = (s) => [...m.get(s).values()].reduce((a, b) => a + b, 0), max = Math.max(...sig.map(tot));
  const W = 640, H = 200, mb = 24, mt = 14, ancho = (W - 20) / sig.length;
  const cols = sig.map((s, k) => {
    let y = H - mb;
    const rects = cats.filter((ct) => m.get(s).get(ct)).map((ct) => {
      const h = ((H - mb - mt) * m.get(s).get(ct)) / max; y -= h;
      return `<rect x="${10 + k * ancho + ancho * 0.15}" y="${y}" width="${ancho * 0.7}" height="${h}" style="fill:${color(ct)}"><title>${esc(nombre(ct))}: ${m.get(s).get(ct)}</title></rect>`;
    }).join("");
    return `${rects}<text x="${10 + k * ancho + ancho / 2}" y="${H - 8}" text-anchor="middle">${esc(T.siglo[s].replace(/^Siglos? /, ""))}</text>
      <text x="${10 + k * ancho + ancho / 2}" y="${y - 4}" text-anchor="middle" class="valor">${tot(s)}</text>`;
  }).join("");
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="${mayuscula(ATLAS.varios)} por ${ATLAS.epoca.una}">${cols}</svg>`;
}

/** Anillo con leyenda. */
function donut(m, nombres, color) {
  const datos = [...m].sort((a, b) => b[1] - a[1]), tot = datos.reduce((s, d) => s + d[1], 0);
  let ang = -Math.PI / 2;
  const R = 70, r = 42, cx = 80, cy = 80;
  const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
  const arcos = datos.map(([k, n]) => {
    const a2 = ang + (2 * Math.PI * n) / tot, g = a2 - ang > Math.PI ? 1 : 0;
    const d = n === tot ? `M${p(0, R)}A${R},${R} 0 1 1 ${p(Math.PI, R)}A${R},${R} 0 1 1 ${p(0, R)}M${p(0, r)}A${r},${r} 0 1 0 ${p(Math.PI, r)}A${r},${r} 0 1 0 ${p(0, r)}`
      : `M${p(ang, R)}A${R},${R} 0 ${g} 1 ${p(a2, R)}L${p(a2, r)}A${r},${r} 0 ${g} 0 ${p(ang, r)}Z`;
    ang = a2;
    return `<path d="${d}" fill="${color(k)}" fill-rule="evenodd"><title>${esc(nombres[k])}: ${n}</title></path>`;
  }).join("");
  return `<div class="donut"><svg viewBox="0 0 160 160" role="img" aria-label="Reparto por categoría">${arcos}<text x="80" y="86" text-anchor="middle" class="valor-grande">${tot}</text></svg>
    <ul>${datos.map(([k, n]) => `<li><i style="background:${color(k)}"></i>${esc(nombres[k])} <span class="num">${n} · ${((100 * n) / tot).toFixed(1)} %</span></li>`).join("")}</ul></div>`;
}

function barras(m, nombres, max = 15) {
  const d = [...m].sort((a, b) => b[1] - a[1]).slice(0, max), top = Math.max(1, ...d.map((x) => x[1]));
  return d.map(([k, n]) => `<div class="barra"><span>${esc(nombres ? nombres[k] : k)}</span><div class="pista"><div class="b" style="width:${(100 * n) / top}%"></div></div><span class="num">${n}</span></div>`).join("");
}

/** Barras con la parte con foto y sin foto. */
function barrasFoto(L, k, nombres) {
  const m = new Map();
  for (const e of L) { const x = m.get(e[k]) || [0, 0]; x[e.f ? 0 : 1]++; m.set(e[k], x); }
  const d = [...m].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]), top = Math.max(...d.map((x) => x[1][0] + x[1][1]));
  return `<p class="leyenda-mini"><i class="b"></i> con foto <i class="b sin"></i> sin foto</p>` + d.map(([c, [f, s]]) => `<div class="barra"><span>${esc(nombres[c])}</span>
    <div class="pista"><div class="b" style="width:${(100 * f) / top}%"></div><div class="b sin" style="width:${(100 * s) / top}%"></div></div><span class="num">${f + s}</span></div>`).join("");
}

/** Cobertura frente a la obra de referencia: solo recuentos por provincia. */
async function pintarCobertura(c) {
  c.innerHTML = `<p class="nota-peq">Cargando…</p>`;
  let d;
  try { d = await (await fetch("data/cobertura.json")).json(); } catch { c.innerHTML = `<p class="vacio">No se pudo cargar la cobertura.</p>`; return; }
  const P = d.provincias, loc = P.reduce((s, x) => s + x.loc, 0), cub = P.reduce((s, x) => s + x.cub, 0);
  c.innerHTML = `${cobertura.pregunta}
    <div class="cifras4"><div><b class="num grande">${(100 * cub / loc).toFixed(1)} %</b><span>cobertura</span></div>
      <div><b class="num grande">${cub.toLocaleString("es")}</b><span>localidades cubiertas</span></div>
      <div><b class="num grande">${loc.toLocaleString("es")}</b><span>localidades en el índice</span></div>
      <div><b class="num grande">${(loc - cub).toLocaleString("es")}</b><span>sin cubrir</span></div></div>
    <p class="leyenda-mini"><i class="b"></i> cubiertas <i class="b sin"></i> sin cubrir</p>
    ${P.map((x) => `<div class="barra ancha"><span>${esc(x.p)}</span><div class="pista"><div class="b" style="width:${(100 * x.cub) / P[0].loc}%"></div><div class="b sin" style="width:${(100 * (x.loc - x.cub)) / P[0].loc}%"></div></div>
      <span class="num">${x.cub}/${x.loc} · ${Math.round((100 * x.cub) / x.loc)} %</span></div>`).join("")}
    <p class="nota-peq">${esc(d.nota)} Datos del atlas ${esc(d.version)}.</p>
    <div id="cob-loc"></div>`;
  // Cifra aparte: localidades de la capa (no son monumentos ni entran en los recuentos de arriba)
  if (ATLAS.localidades) try {
    const { cargarLocalidades } = await import("./localidades.js");
    const L2 = await cargarLocalidades();
    c.querySelector("#cob-loc").innerHTML = `<h3>${localidades.titulo} en el mapa</h3>
      <p><b class="num grande">${L2.l.length.toLocaleString("es")}</b> localidades sin cubrir tienen ya su núcleo de población situado en el mapa
      (capa «${localidades.titulo}», en Capas). Son ${(100 * L2.l.length / Math.max(1, loc - cub)).toFixed(0)} % de las ${(loc - cub).toLocaleString("es")} sin cubrir.
      No son ${ATLAS.varios}: no cuentan en la cobertura ni en el resto de estadísticas.</p>`;
  } catch { /* sin la capa, sin cifra */ }
}

function exportar(c) {
  const n = estado.filtrados.length;
  c.innerHTML = `<p>Descarga los <b class="num">${n.toLocaleString("es")}</b> ${ATLAS.varios} del conjunto filtrado actual, con su ubicación, datos, autor y licencia de la foto y enlaces.</p>
    <p class="botones-exp"><button class="btn" data-x="xlsx">Excel (.xlsx)</button> <button class="btn" data-x="csv">CSV</button> <button class="btn" data-x="gpx">GPX (para GPS y mapas)</button></p>
    <p class="nota-peq">Las fotos no se descargan: el fichero incluye el enlace a cada una en su página de origen, con su autor y licencia.</p>`;
  c.onclick = (ev) => {
    const b = ev.target.closest("[data-x]"); if (!b) return;
    const nombre = ATLAS.fichero + "_" + new Date().toISOString().slice(0, 10);
    ({ xlsx, csv, gpx })[b.dataset.x](estado.filtrados, nombre);
  };
}
