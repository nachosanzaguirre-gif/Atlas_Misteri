// Advocación (a quién está dedicado cada templo) e iconografía, deducidas de los nombres: aproximadas.
// Muestra el dato en la ficha y una capa «Advocaciones» con recuentos y la advocación dominante por provincia.
import { estado, emit, on } from "./store.js";
import { esc } from "./data.js";
import { abrirCapa } from "./ui.js";
import { F, aplicar } from "./filtros.js";

export function iniciarAdvocacion() {
  on("fichaPintada", ({ i, cont }) => {
    const e = estado.datos.elementos[i], T = estado.datos.tablas;
    cont.closest(".cuerpo").querySelector(".ficha-adv")?.remove();
    if (e._adv < 0 && !e._ico.length) return;
    const d = document.createElement("p");
    d.className = "ficha-adv";
    d.innerHTML = [e._adv >= 0 ? `Advocación: <button class="enlace" data-adv="${e._adv}">${esc(T.adv[e._adv])}</button>` : "",
      e._ico.length ? `Iconografía: ${e._ico.map((k) => `<button class="enlace" data-ico="${k}">${esc(T.ico[k])}</button>`).join(", ")}` : ""]
      .filter(Boolean).join(" · ") + ' <span class="aprox" title="Deducido del nombre; puede fallar">aprox.</span>';
    d.onclick = (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.adv) filtrar("adv", b.dataset.adv); else filtrar("ico", b.dataset.ico);
    };
    cont.closest(".cuerpo").querySelector(".enlaces").before(d);   // fuera de .ficha-extra, que repinta «Mis marcas»
  });
  on("accion", (a) => { if (a === "advocaciones") abrir(); });
}

/** Filtra por una advocación o un tema: quita la búsqueda de texto, que casi siempre lo dejaría en un solo resultado. */
function filtrar(k, v) {
  F[k] = String(v); F.q = "";
  const b = document.getElementById("busqueda"); if (b) b.value = "";
  aplicar();
  emit("encuadrar");
}

function abrir() {
  const { elementos: E, tablas: T } = estado.datos;
  const { cuerpo, cerrar } = abrirCapa("advocaciones", "Advocaciones");
  const n = new Map(), porProv = new Map();
  let conAdv = 0;
  for (const e of E) {
    if (e._adv < 0) continue;
    conAdv++;
    n.set(e._adv, (n.get(e._adv) || 0) + 1);
    if (e._adv === T.adv.indexOf("Otros santos")) continue;
    const m = porProv.get(e.p) || new Map(); m.set(e._adv, (m.get(e._adv) || 0) + 1); porProv.set(e.p, m);
  }
  const orden = [...n.entries()].sort((a, b) => b[1] - a[1]);
  const max = orden[0]?.[1] || 1;
  // Advocación dominante por provincia, sin contar «Santa María» (domina en casi todas): la segunda es más reveladora
  const filas = [...porProv.entries()].map(([p, m]) => {
    const o = [...m.entries()].sort((a, b) => b[1] - a[1]);
    const sinVirgen = o.filter(([k]) => T.adv[k] !== "Santa María / Virgen");
    return { p, tot: o.reduce((s, x) => s + x[1], 0), primera: o[0], otra: sinVirgen[0] };
  }).sort((a, b) => b.tot - a.tot);
  cuerpo.innerHTML = `<div class="texto">
    <p class="nota-peq">Deducidas del nombre de ${conAdv.toLocaleString("es")} templos y obras (${Math.round(100 * conAdv / E.length)} % del atlas). Es una aproximación: algunos nombres no indican la dedicación o la indican mal.</p>
    <h3>Las más frecuentes</h3>
    <div class="barras-adv">${orden.map(([k, c]) => `<button data-adv="${k}"><span class="et">${esc(T.adv[k])}</span><span class="barra" style="width:${(100 * c / max).toFixed(1)}%"></span><span class="num">${c}</span></button>`).join("")}</div>
    <h3>Por provincia</h3>
    <table class="tabla"><thead><tr><th>Provincia</th><th class="num">Con dato</th><th>Más frecuente</th><th>Siguiente (sin la Virgen)</th></tr></thead><tbody>
    ${filas.map((f) => `<tr><td>${esc(T.prov[f.p])}</td><td class="num">${f.tot}</td><td>${esc(T.adv[f.primera[0]])} <span class="num">(${f.primera[1]})</span></td>
      <td>${f.otra ? `${esc(T.adv[f.otra[0]])} <span class="num">(${f.otra[1]})</span>` : "—"}</td></tr>`).join("")}</tbody></table></div>`;
  cuerpo.querySelector(".barras-adv").onclick = (ev) => { const b = ev.target.closest("[data-adv]"); if (b) { cerrar(); filtrar("adv", b.dataset.adv); } };
}
