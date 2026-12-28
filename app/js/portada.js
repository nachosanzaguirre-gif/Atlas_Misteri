// Portada del panel: el elemento del día, cifras, accesos y categorías.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, conSiglo, fechaCorta, colorCategoria, FACETAS, MARCA } from "./data.js";
import { propio } from "../atlas/propio.js";
import { icono } from "./iconos.js";
import { delDia } from "./tour.js";
import { limpiar, F, aplicar } from "./filtros.js";
import { mostrarPestana, estadoPanel } from "./ui.js";
import { ATLAS } from "../atlas/atlas.js";

const num = (n) => n.toLocaleString("es");

function pintar() {
  const { elementos: E, tablas: T, rutas } = estado.datos, i = delDia(), e = E[i];
  const n = new Map();
  for (const x of E) n.set(x.c, (n.get(x.c) || 0) + 1);
  const cats = [...n.keys()].sort((a, b) => n.get(b) - n.get(a));
  const atajo = (accion, ico, titulo, texto) => `<button type="button" data-accion="${accion}">${icono(ico)}<b>${titulo}</b><small>${texto}</small></button>`;
  // Cifras y accesos: los de la plantilla o los que diga el atlas (propio.cifras y ATLAS.atajos)
  const cifras = propio.cifras?.(E) || [[num(E.filter((x) => x.f).length), "con foto"]];
  const atajos = ATLAS.atajos?.map((a) => atajo(...a)).join("");
  const leidos = ATLAS.niveles ? "leídos por ti" : "visitados por ti";
  const sitios = [rutas.length ? `${rutas.length} por comarcas` : "", ATLAS.ciudades.length ? "y a pie por ciudades" : ""].filter(Boolean).join(" ") || "Crea la tuya";
  document.getElementById("v-inicio").innerHTML = `<div class="portada">
    ${e ? `<button type="button" class="dia" data-dia="${i}"><img src="${urlImagen(e, 500)}" alt="" crossorigin="anonymous"><span class="velo"></span>
      <span class="t"><small class="num">${esc(ATLAS.menu?.["foto-dia"] || `${ATLAS.uno} del día`)}${ATLAS.entradilla ? " · " + esc(fechaCorta(e, T)) : ""}</small><b>${esc(e.n)}</b><i>${esc(ATLAS.entradilla ? e.d : [e.m || T.prov[e.p], T.siglo[e.si] !== "Sin fecha" && conSiglo(T.siglo[e.si])].filter(Boolean).join(" · "))}</i></span></button>` : ""}
    <div class="cifras-p"><div><b class="num">${num(E.length)}</b>${ATLAS.varios}</div>${cifras.map(([n2, t]) => `<div><b class="num">${n2}</b>${t}</div>`).join("")}<div><b class="num" id="p-vistos"></b>${leidos}</div></div>
    <div class="atajos">${atajos || atajo("rutas", "rutas", "Rutas", sitios) + atajo("galeria", "foto", "Fotos", "Galería y pase") + atajo("quiz", "jugar", "Ponte a prueba", "Quiz con fotos") + atajo("estadisticas", "datos", "El atlas en datos", "Gráficos y cobertura")}</div>
    <h2>${esc(ATLAS.tituloCategorias || "Explora por categoría")}</h2>
    <div class="cats">${cats.map((c) => `<button type="button" data-cat="${c}" style="--c:${MARCA ? "var(--a)" : colorCategoria(T.cat[c])}">${icono(ATLAS.iconos?.[T.cat[c]])}<span>${esc(T.cat[c])}</span><i class="num">${num(n.get(c))}</i></button>`).join("")}</div>
    ${MARCA ? "" : `<p class="nota-peq">En el mapa, cada icono lleva el color de su categoría. Con el borde discontinuo, los que aún no tienen foto.</p>`}
    ${FACETAS.map((f) => `<h2>${esc(f.portada || f.titulo)}</h2>${f.explica ? `<p class="nota-peq">${esc(f.explica)}</p>` : ""}<div class="por-faceta">${f.valores.map(([k, t, , x]) => `<button type="button" data-fx="${f.id}" data-v="${k}" style="--c:var(--fx-${f.id}-${k})"><span class="sello-cat pleno">${esc(t)}</span><small>${esc(x || "")}</small><i class="num">${num(E.filter((y) => String(y.x[f.id]) === String(k)).length)}</i></button>`).join("")}</div>`).join("")}
    <button type="button" class="acerca-p" data-accion="acerca">${icono("info")}<span><b>Acerca de este atlas</b><small>Autor, método y fuentes</small></span></button></div>`;
  vistos();
}
function vistos() {
  const p = document.getElementById("p-vistos");
  if (p) p.textContent = num([...(estado.marcas?.values() || [])].filter((m) => (ATLAS.niveles ? m.leido : m.visto)).length);
}

/** Deja un solo filtro puesto y enseña la lista. */
export function verSolo(poner) {
  limpiar(); poner(); aplicar();
  mostrarPestana("lista"); if (estadoPanel() === "minimo") estadoPanel("medio");
}

export function iniciarPortada() {
  document.getElementById("v-inicio").onclick = (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.dia) emit("seleccion", { i: +b.dataset.dia, origen: "portada" });
    else if (b.dataset.accion) emit("accion", b.dataset.accion);
    else if (b.dataset.cat) verSolo(() => F.cats.add(+b.dataset.cat));
    else if (b.dataset.fx) verSolo(() => F.fx[b.dataset.fx].add(b.dataset.v));
  };
  on("datos", pintar);
  on("marcas", vistos);
}
