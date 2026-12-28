// Capas históricas sobre el mapa (reinos hacia 1100 y 1200, Camino Francés) y datos de patrimonio
// en la ficha (protección, Lista Roja de Hispania Nostra, maestro o autor), todo de fuentes libres.
/* global L */
import { estado, on } from "./store.js";
import { esc } from "./data.js";
import { mapa } from "./mapa.js";
import { aviso } from "./ui.js";
import { F, aplicar } from "./filtros.js";

let datos = null, capas = {}, panel = null;

async function cargar() {
  if (datos) return datos;
  const [reinos, camino] = await Promise.all([fetch("data/capas/reinos.json").then((r) => r.json()), fetch("data/capas/camino.json").then((r) => r.json())]);
  return (datos = { reinos, camino });
}

export function iniciarHistoria() {
  on("accion", (a) => { if (a === "historia") abrirPanel(); });
  on("fichaPintada", ({ i, cont }) => {
    cont.closest(".cuerpo").querySelector(".ficha-patri")?.remove();
    const e = estado.datos.elementos[i], T = estado.datos.tablas;
    if (e._pr < 0 && !e._lr && !e._cr.length) return;
    const d = document.createElement("div");
    d.className = "ficha-patri";
    d.innerHTML = [
      e._lr ? `<a class="insignia roja" href="https://listaroja.hispanianostra.org/ficha/${encodeURIComponent(e._lr)}/" target="_blank" rel="noopener" title="Patrimonio en peligro según Hispania Nostra">⚠ Lista Roja del Patrimonio</a>` : "",
      e._pr >= 0 ? `<span class="insignia" title="${esc(e._prl.join(" · "))}">🏛 ${esc(T.pr[e._pr] === "Otra protección" ? e._prl[0] || "Protegido" : T.pr[e._pr])}</span>` : "",
      e._cr.length ? `<span class="insignia">✎ ${e._cr.map((k) => `<button class="enlace" data-cr="${k}">${esc(T.cr[k])}</button>`).join(", ")}</span>` : "",
    ].join("") + '<span class="nota-peq"> Wikidata</span>';
    d.onclick = (ev) => { const b = ev.target.closest("[data-cr]"); if (b) { F.cr = b.dataset.cr; F.q = ""; document.getElementById("busqueda").value = ""; aplicar(); } };
    cont.closest(".cuerpo").querySelector(".enlaces").before(d);
  });
}

async function abrirPanel() {
  if (panel) { panel.remove(); panel = null; return; }
  panel = document.createElement("div");
  panel.id = "historia"; panel.setAttribute("role", "region"); panel.setAttribute("aria-label", "Capas históricas");
  panel.innerHTML = `<div class="viaje-cab"><b>🏰 Capas históricas</b><button class="btn chico plano" data-a="cerrar" aria-label="Cerrar">✕</button></div>
    <label class="interruptor"><input type="radio" name="reinos" value="" checked> Sin reinos</label>
    <label class="interruptor"><input type="radio" name="reinos" value="1100"> Reinos hacia el año 1100</label>
    <label class="interruptor"><input type="radio" name="reinos" value="1200"> Reinos hacia el año 1200</label>
    <label class="interruptor"><input type="checkbox" data-k="camino"> Camino de Santiago Francés</label>
    <label class="interruptor"><input type="checkbox" data-k="lr"> Solo la Lista Roja (en peligro)</label>
    <div class="leyenda-hist"></div>
    <p class="nota-peq">Fronteras aproximadas a escala continental: <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (A. Ourednik, GPL-3.0).
      Camino: © colaboradores de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL).</p>`;
  document.body.appendChild(panel);
  panel.querySelector('[data-k="lr"]').checked = F.lr;
  // Los controles responden aunque los datos aún se estén descargando: esperan a que lleguen
  const listo = cargar().then(() => true, () => { aviso("No se pudieron cargar las capas históricas"); return false; });
  panel.onchange = async (ev) => {
    const t = ev.target;
    if (!(await listo) || !panel) return;
    if (t.name === "reinos") reinos(t.value);
    else if (t.dataset.k === "camino") camino(t.checked);
    else if (t.dataset.k === "lr") { F.lr = t.checked; aplicar(); }
  };
  panel.onclick = (ev) => { if (ev.target.closest('[data-a="cerrar"]')) { panel.remove(); panel = null; } };
}

function reinos(anio) {
  if (capas.reinos) { mapa.removeLayer(capas.reinos); capas.reinos = null; }
  const ley = panel?.querySelector(".leyenda-hist");
  if (!anio) { if (ley) ley.innerHTML = ""; return; }
  const fc = datos.reinos.capas[anio];
  capas.reinos = L.geoJSON(fc, {
    interactive: false,
    style: (f) => ({ color: f.properties.col, weight: 2, dashArray: "6 4", fillColor: f.properties.col, fillOpacity: 0.18 }),
  }).addTo(mapa);
  capas.reinos.bringToBack();
  if (ley) ley.innerHTML = fc.features.map((f) => `<span><i style="background:${f.properties.col}"></i>${esc(f.properties.n)}</span>`).join("");
  mapa.flyTo([40.6, -3.5], window.innerWidth < 700 ? 5 : 6, { duration: 0.8 });
}

function camino(ver) {
  if (capas.camino) { mapa.removeLayer(capas.camino); capas.camino = null; }
  if (!ver) return;
  capas.camino = L.geoJSON(datos.camino.geo, { interactive: false, style: { color: "#facc15", weight: 4, opacity: 0.9 } }).addTo(mapa);
  mapa.flyToBounds(capas.camino.getBounds(), { padding: [30, 30], duration: 0.8 });
}
