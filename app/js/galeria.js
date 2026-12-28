// Galería en mosaico de las fotos del conjunto filtrado (carga por bloques al desplazarse).
import { estado, emit, on } from "./store.js";
import { esc, urlImagen } from "./data.js";
import { abrirCapa } from "./ui.js";

const BLOQUE = 120;

export function iniciarGaleria() {
  on("accion", (a) => { if (a === "galeria") abrir(); });
  document.getElementById("b-galeria2").onclick = abrir;
}

function abrir() {
  const E = estado.datos.elementos;
  const lista = estado.filtrados.filter((i) => E[i].f);
  const { capa, cuerpo, cerrar } = abrirCapa("galeria", `Galería · <span class="num">${lista.length.toLocaleString("es")}</span> fotos`);
  const top = capa.querySelector(".capa-top");
  top.insertAdjacentHTML("beforeend", `<button class="btn chico" data-pase>▶ Pase</button>`);
  top.querySelector("[data-pase]").onclick = () => { cerrar(); emit("pase", { lista }); };
  cuerpo.innerHTML = `<div class="mosaico"></div><div class="mas-centinela" style="height:1px"></div>`;
  const mos = cuerpo.querySelector(".mosaico");
  let hechas = 0;
  const masFotos = () => {
    const frag = document.createDocumentFragment();
    for (const i of lista.slice(hechas, hechas + BLOQUE)) {
      const e = E[i], b = document.createElement("button");
      b.dataset.i = i; b.title = e.n;
      b.innerHTML = `<img loading="lazy" decoding="async" crossorigin="anonymous" src="${urlImagen(e, 330)}" alt="${esc(e.n)}"><span>${esc(e.n)}</span>`;
      frag.appendChild(b);
    }
    mos.appendChild(frag);
    hechas += BLOQUE;
  };
  masFotos();
  const obs = new IntersectionObserver((ent) => { if (ent[0].isIntersecting && hechas < lista.length) masFotos(); }, { root: cuerpo, rootMargin: "800px" });
  obs.observe(cuerpo.querySelector(".mas-centinela"));
  mos.onclick = (ev) => {
    const b = ev.target.closest("button[data-i]");
    if (!b) return;
    obs.disconnect(); cerrar();
    emit("seleccion", { i: +b.dataset.i, origen: "galeria" });
  };
}
