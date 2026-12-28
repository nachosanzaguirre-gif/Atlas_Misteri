// Fotos propias en la ficha de cada elemento, varias por ficha. Se reducen en el navegador y se guardan en IndexedDB:
// no salen del dispositivo. La marca del elemento lleva la lista de identificadores (marca.fotos) para no leer
// todas las fotos al abrir una ficha. Entran en la copia de seguridad de «Mi atlas».
import { estado, on } from "./store.js";
import { esc } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { abrirVisor } from "./visor.js";
import { leer, guardar, borrar, nuevoId, marcar } from "./db.js";
import { comprimir } from "./diario.js";
import { usuario } from "./usuario.js";

const idsDe = (e) => estado.marcas.get(e.i)?.fotos || [];
const ponerIds = (e, ids) => marcar(e.i, "fotos", ids.length ? ids : undefined);
let urls = [];               // URL de objeto de la ficha a la vista; se liberan al volver a pintar
let turno = 0;
let guardando = false;

const pieDe = (f) => [f.pie, f.autor ? "Foto: " + f.autor : "Foto propia", f.fecha].filter(Boolean).join(" · ");

export function iniciarMisFotos() {
  on("fichaPintada", ({ i, cont }) => {
    const ficha = cont.closest(".ficha"), e = estado.datos.elementos[i];
    pintar(e, ficha);
    // En PC también se pueden arrastrar las fotos a la ficha
    ficha.ondragover = (ev) => { if ([...ev.dataTransfer.types].includes("Files")) { ev.preventDefault(); ficha.classList.add("soltar"); } };
    ficha.ondragleave = (ev) => { if (!ficha.contains(ev.relatedTarget)) ficha.classList.remove("soltar"); };
    ficha.ondrop = (ev) => { if (!ev.dataTransfer.files.length) return; ev.preventDefault(); ficha.classList.remove("soltar"); anadir(e, [...ev.dataTransfer.files]); };
  });
  on("marcas", (id) => {
    const e = estado.seleccion === null ? null : estado.datos.elementos[estado.seleccion];
    if (e && (id === undefined || id === e.i)) refrescar(e);
  });
}

/** Vuelve a pintar el bloque si la ficha de ese elemento sigue a la vista. */
function refrescar(e) {
  const ficha = document.querySelector("#v-ficha .ficha");
  if (ficha && estado.seleccion === e._i) return pintar(e, ficha);
}

async function pintar(e, ficha) {
  const hueco = ficha.querySelector(".ficha-misfotos"), mio = ++turno;
  if (!hueco) return;
  let fotos = [];
  try { fotos = (await Promise.all(idsDe(e).map((id) => leer("fotos", id)))).filter(Boolean); } catch { /* sin almacenamiento */ }
  if (mio !== turno || !hueco.isConnected) return;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = fotos.map((f) => URL.createObjectURL(f.blob));
  ficha.classList.toggle("con-mias", fotos.length > 0);
  hueco.innerHTML = `${fotos.length ? `<h3 class="sub">Mis fotos <span class="num">${fotos.length}</span></h3>
      <div class="mf-tira">${fotos.map((f, k) => `<button data-k="${k}" aria-label="Ampliar: ${esc(pieDe(f))}"><img src="${urls[k]}" alt="${esc(f.pie || "Foto propia de " + e.n)}" loading="lazy" decoding="async"></button>`).join("")}</div>` : ""}
    <div class="mf-botones"><label class="btn chico">＋ Añadir mis fotos<input type="file" accept="image/*" multiple class="mf-fichero"></label>
      ${fotos.length ? '<button class="btn chico plano" data-editar>Editar o borrar</button>' : ""}</div>`;
  hueco.querySelector(".mf-fichero").onchange = (ev) => { const fs = [...ev.target.files]; ev.target.value = ""; if (fs.length) anadir(e, fs); };
  hueco.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => {
    const f = fotos[+b.dataset.k];
    abrirVisor({ n: e.n, propia: URL.createObjectURL(f.blob), pie: pieDe(f) });
  }));
  const ed = hueco.querySelector("[data-editar]");
  if (ed) ed.onclick = () => editar(e);
}

/** Reduce y guarda las fotos elegidas. */
async function anadir(e, ficheros) {
  if (guardando) { aviso("Espera a que termine de guardar las anteriores"); return; }
  guardando = true;
  const primera = ![...estado.marcas.values()].some((m) => m.fotos?.length);
  const autor = usuario.leer("autorFotos", "");
  const nuevas = [], fallos = [];
  let lleno = false;
  try {
    for (const [k, fi] of ficheros.entries()) {
      if (ficheros.length > 1) aviso(`Guardando ${k + 1} de ${ficheros.length}…`);
      let c;
      try { c = await comprimir(fi); if (!c.blob) throw new Error("vacía"); } catch { fallos.push(fi.name); continue; }
      const f = { id: nuevoId(), elem: e.i, blob: c.blob, ancho: c.ancho, alto: c.alto, autor, pie: "", fecha: new Date(fi.lastModified || Date.now()).toLocaleDateString("sv") };
      try { await guardar("fotos", f); nuevas.push(f.id); } catch { lleno = true; break; }
    }
    if (nuevas.length) {
      try { await ponerIds(e, [...idsDe(e), ...nuevas]); }
      catch { lleno = true; for (const id of nuevas.splice(0)) await borrar("fotos", id).catch(() => {}); }
    }
  } finally { guardando = false; }
  if (lleno) aviso(`No queda espacio en este navegador. Fotos guardadas: ${nuevas.length} de ${ficheros.length}.`);
  else if (fallos.length) aviso(`Este navegador no puede leer: ${fallos.join(", ")}`);
  else aviso(nuevas.length === 1 ? "Foto guardada en este dispositivo" : `${nuevas.length} fotos guardadas en este dispositivo`);
  if (nuevas.length && primera) navigator.storage?.persist?.().catch(() => {});   // pide que el navegador no las borre solo
  if (nuevas.length && !autor) editar(e);
}

/** Capa para poner autor y pie, o borrar. */
async function editar(e) {
  const fotos = (await Promise.all(idsDe(e).map((id) => leer("fotos", id)))).filter(Boolean);
  const { capa, cuerpo, cerrar } = abrirCapa("mis-fotos", "Mis fotos");
  const us = fotos.map((f) => URL.createObjectURL(f.blob));
  new MutationObserver((_, o) => { if (!capa.isConnected) { us.forEach((u) => URL.revokeObjectURL(u)); o.disconnect(); } }).observe(document.body, { childList: true });
  cuerpo.innerHTML = `<form class="texto mf-form"><p><b>${esc(e.n)}</b></p>
    <p class="nota-peq">Las fotos se guardan solo en este navegador: no se publican ni pasan a tus otros dispositivos.
      Para llevarlas a otro, usa Menú › Mi atlas › Copia de seguridad.</p>
    ${fotos.map((f, k) => `<fieldset data-id="${esc(f.id)}"><img src="${us[k]}" alt="">
      <div><label>Pie <input class="campo" name="pie" maxlength="200" value="${esc(f.pie || "")}" placeholder="Portada sur, ábside…"></label>
        <label>Autor <input class="campo" name="autor" maxlength="100" value="${esc(f.autor || "")}" placeholder="Tu nombre"></label>
        <label>Fecha <input class="campo" type="date" name="fecha" value="${esc(f.fecha || "")}"></label>
        <button type="button" class="btn chico plano peligro" data-borrar>Borrar foto</button></div></fieldset>`).join("")}
    <p class="mf-guardar"><button class="btn" type="submit">Guardar</button></p></form>`;
  const form = cuerpo.querySelector("form");
  // Al escribir el autor en una foto se rellena en las que lo tienen vacío
  form.onchange = (ev) => {
    if (ev.target.name === "autor" && ev.target.value.trim()) form.querySelectorAll("[name=autor]").forEach((x) => { if (!x.value.trim()) x.value = ev.target.value.trim(); });
  };
  form.onclick = async (ev) => {
    const b = ev.target.closest("[data-borrar]");
    if (!b || !confirm("¿Borrar esta foto de tu dispositivo?")) return;
    const caja = b.closest("fieldset"), id = caja.dataset.id;
    await ponerIds(e, idsDe(e).filter((x) => x !== id));
    await borrar("fotos", id);
    caja.remove();
    if (!form.querySelector("fieldset")) cerrar();
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    let autor = "";
    try {
      for (const caja of form.querySelectorAll("fieldset")) {
        const f = fotos.find((x) => x.id === caja.dataset.id), v = (n) => caja.querySelector(`[name=${n}]`).value.trim();
        Object.assign(f, { pie: v("pie"), autor: v("autor"), fecha: v("fecha") });
        autor = f.autor || autor;
        await guardar("fotos", f);
      }
    } catch { aviso("No se pudieron guardar los cambios"); return; }
    if (autor) usuario.guardar("autorFotos", autor);
    cerrar(); refrescar(e); aviso("Cambios guardados");
  };
}
