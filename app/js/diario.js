// Diario de viaje: entradas con fecha, texto, monumentos enlazados y fotos propias (comprimidas en el navegador
// y guardadas en IndexedDB). Se exporta a PDF con el diálogo de impresión del navegador.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, sitioFoto } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { todos, leer, guardar, borrar, nuevoId } from "./db.js";
import { imprimir } from "./imprimir.js";
import { ATLAS } from "../atlas/atlas.js";
import { mayuscula } from "./data.js";

const LADO_MAX = 1600, CALIDAD = 0.82;
let pendienteElem = null;     // elemento que se añadirá a la próxima entrada nueva

export function iniciarDiario() {
  on("accion", (a) => { if (a === "diario") abrirDiario(); });
  on("herramienta", ({ h, i }) => { if (h === "diario") { pendienteElem = estado.datos.elementos[i].i; abrirDiario(true); } });
}

/** Reduce una foto a LADO_MAX px y la pasa a JPEG. */
export async function comprimir(fichero) {
  const bmp = await createImageBitmap(fichero, { imageOrientation: "from-image" });
  const k = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", CALIDAD));
  return { blob, ancho: c.width, alto: c.height };
}

const urls = new Map();       // id de foto -> URL de objeto (se libera al cerrar)
async function urlFoto(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await leer("fotos", id);
  const u = f ? URL.createObjectURL(f.blob) : "";
  urls.set(id, u);
  return u;
}
const aDataURL = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

async function abrirDiario(nueva = false) {
  const { capa, cuerpo, cerrar } = abrirCapa("diario", "Diario de viaje");
  new MutationObserver((_, o) => { if (!document.body.contains(capa)) { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); o.disconnect(); } })
    .observe(document.body, { childList: true });
  const E = estado.datos.elementos, porId = new Map(E.map((e) => [e.i, e]));

  const listar = async () => {
    const entradas = (await todos("diario")).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.cambio || 0) - (a.cambio || 0));
    cuerpo.innerHTML = `<div class="texto">
      <p><button class="btn" data-a="nueva">＋ Nueva entrada</button>
        <button class="btn plano" data-a="pdf"${entradas.length ? "" : " disabled"}>Exportar a PDF</button></p>
      <p class="nota-peq">El diario y sus fotos se guardan solo en este navegador. Haz una copia en Menú › Mi atlas › Copia de seguridad.</p>
      <div class="entradas">${entradas.map((d) => `
        <article class="entrada" data-id="${d.id}">
          <header><time class="num">${esc(d.fecha)}</time><h3>${esc(d.titulo || "Sin título")}</h3>
            <button class="btn chico plano" data-a="editar">Editar</button></header>
          ${d.texto ? `<p>${esc(d.texto).replace(/\n/g, "<br>")}</p>` : ""}
          ${d.elems?.length ? `<p class="enlazados">${d.elems.map((id) => porId.get(id)).filter(Boolean).map((e) => `<button class="etiqueta" data-i="${e._i}">${esc(e.n)}</button>`).join(" ")}</p>` : ""}
          <div class="fotos-diario" data-fotos="${(d.fotos || []).join(",")}"></div>
        </article>`).join("") || `<p class="vacio">Aún no hay entradas. Crea la primera o usa «＋ Diario» en la ficha de un ${ATLAS.uno}.</p>`}</div></div>`;
      for (const div of cuerpo.querySelectorAll("[data-fotos]")) {
        const ids = div.dataset.fotos.split(",").filter(Boolean);
        div.innerHTML = (await Promise.all(ids.map(urlFoto))).map((u) => `<img src="${u}" alt="Foto del diario" loading="lazy">`).join("");
      }
  };

  const editar = async (d) => {
    d = d || { id: nuevoId(), fecha: new Date().toISOString().slice(0, 10), titulo: "", texto: "", elems: pendienteElem ? [pendienteElem] : [], fotos: [] };
    pendienteElem = null;
    const fotosNuevas = []; let fotosOriginales = [...(d.fotos || [])];
    cuerpo.innerHTML = `<form class="texto form-diario">
      <p><label>Fecha <input type="date" class="campo" name="fecha" value="${esc(d.fecha)}" required></label></p>
      <p><label>Título <input class="campo" name="titulo" value="${esc(d.titulo)}" placeholder="Por el ${ATLAS.tema} de…"></label></p>
      <p><label>Texto <textarea class="campo" name="texto" rows="6">${esc(d.texto)}</textarea></label></p>
      <p>${mayuscula(ATLAS.varios)}: <span data-elems>${d.elems.map((id) => porId.get(id)).filter(Boolean).map((e) => `<span class="etiqueta">${esc(e.n)} <button type="button" data-quita-e="${e.i}" aria-label="Quitar">✕</button></span>`).join(" ")}</span></p>
      ${estado.seleccion !== null && !d.elems.includes(E[estado.seleccion].i) ? `<p><button type="button" class="btn chico plano" data-a="anadir-sel">＋ ${esc(E[estado.seleccion].n)}</button></p>` : ""}
      <p><label class="btn chico">＋ Fotos<input type="file" accept="image/*" multiple hidden data-fichero></label> <span class="nota-peq" data-estado-fotos></span></p>
      <div class="fotos-diario editable" data-fotos></div>
      <p><button class="btn" type="submit">Guardar</button> <button class="btn plano" type="button" data-a="cancelar">Cancelar</button>
        <button class="btn plano peligro" type="button" data-a="borrar">Borrar entrada</button></p></form>`;
    const f = cuerpo.querySelector("form"), cajaFotos = f.querySelector("[data-fotos]");
    const pintarFotos = async () => {
      const exist = await Promise.all(d.fotos.map(async (id) => `<figure><img src="${await urlFoto(id)}" alt=""><button type="button" data-quita-f="${id}" aria-label="Quitar foto">✕</button></figure>`));
      const nuevas = fotosNuevas.map((x, k) => `<figure><img src="${x.url}" alt=""><button type="button" data-quita-n="${k}" aria-label="Quitar foto">✕</button></figure>`);
      cajaFotos.innerHTML = exist.join("") + nuevas.join("");
    };
    pintarFotos();
    f.querySelector("[data-fichero]").onchange = async (ev) => {
      const st = f.querySelector("[data-estado-fotos]");
      for (const [k, fi] of [...ev.target.files].entries()) {
        st.textContent = `Comprimiendo ${k + 1} de ${ev.target.files.length}…`;
        try { const c = await comprimir(fi); fotosNuevas.push({ ...c, url: URL.createObjectURL(c.blob) }); }
        catch { aviso("No se pudo leer " + fi.name); }
      }
      st.textContent = ""; ev.target.value = ""; pintarFotos();
    };
    f.onclick = (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.quitaF) { d.fotos = d.fotos.filter((x) => x !== b.dataset.quitaF); pintarFotos(); }
      else if (b.dataset.quitaN) { fotosNuevas.splice(+b.dataset.quitaN, 1); pintarFotos(); }
      else if (b.dataset.quitaE) { d.elems = d.elems.filter((x) => x !== b.dataset.quitaE); b.closest(".etiqueta").remove(); }
      else if (b.dataset.a === "anadir-sel") { d.elems.push(E[estado.seleccion].i); b.remove(); f.querySelector("[data-elems]").insertAdjacentHTML("beforeend", ` <span class="etiqueta">${esc(E[estado.seleccion].n)}</span>`); }
      else if (b.dataset.a === "cancelar") listar();
      else if (b.dataset.a === "borrar") {
        if (!confirm("¿Borrar esta entrada y sus fotos?")) return;
        (async () => {
          try {
            await borrar("diario", d.id);
          } catch (e) {
            console.warn("No se pudo borrar la entrada del diario:", e);
            aviso("No se pudo borrar la entrada. Sus fotos se han conservado.", 6000);
            return;
          }
          const limpieza = await Promise.allSettled(d.fotos.map((id) => borrar("fotos", id)));
          const fallidas = limpieza.filter((r) => r.status === "rejected").length;
          for (const x of fotosNuevas) URL.revokeObjectURL(x.url);
          if (fallidas) aviso("La entrada se borró, pero no se pudieron eliminar " + fallidas + " foto(s).", 6000);
          listar();
        })();
      }
    };
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(f), fotosGuardadas = [];
      try {
        for (const x of fotosNuevas) {
          if (!x.id) {
            const id = nuevoId();
            await guardar("fotos", { id, blob: x.blob, ancho: x.ancho, alto: x.alto });
            x.id = id;
          }
          if (!d.fotos.includes(x.id)) d.fotos.push(x.id);
          fotosGuardadas.push(x.id);
        }
        Object.assign(d, { fecha: fd.get("fecha"), titulo: fd.get("titulo").trim(), texto: fd.get("texto").trim(), cambio: Date.now() });
        await guardar("diario", d);
      } catch (e) {
        // Si falla la entrada, limpiamos solo las fotos nuevas. Si alguna limpieza falla,
        // conservamos su ID para que el siguiente intento reutilice el Blob existente.
        const limpieza = await Promise.allSettled(fotosGuardadas.map((id) => borrar("fotos", id)));
        const fallidas = new Set(limpieza.flatMap((r, i) => r.status === "rejected" ? [fotosGuardadas[i]] : []));
        for (const x of fotosNuevas) if (x.id && !fallidas.has(x.id)) x.id = null;
        d.fotos = d.fotos.filter((id) => !fotosGuardadas.includes(id) || fallidas.has(id));
        console.warn("No se pudo guardar la entrada del diario:", e);
        if (fallidas.size) aviso("No se guardó la entrada. Una foto nueva no pudo limpiarse; se conservará para el siguiente intento.", 7000);
        else aviso("No se pudo guardar la entrada. Los cambios siguen en el editor para que puedas reintentarlo.", 6000);
        await pintarFotos();
        return;
      }
      // Las fotos retiradas solo se borran después de confirmar el guardado de la entrada.
      const retiradas = fotosOriginales.filter((id) => !d.fotos.includes(id));
      const limpieza = await Promise.allSettled(retiradas.map((id) => borrar("fotos", id)));
      fotosOriginales = [...d.fotos];
      for (const x of fotosNuevas) URL.revokeObjectURL(x.url);
      fotosNuevas.length = 0;
      emit("datosUsuario"); aviso("Entrada guardada"); await listar();
      if (limpieza.some((r) => r.status === "rejected")) aviso("La entrada se guardó, pero alguna foto retirada no pudo eliminarse.", 6000);
    };
  };

  cuerpo.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b || b.closest("form")) return;
    if (b.dataset.i) { cerrar(); emit("seleccion", { i: +b.dataset.i, origen: "diario" }); }
    else if (b.dataset.a === "nueva") editar();
    else if (b.dataset.a === "editar") editar(await leer("diario", b.closest("[data-id]").dataset.id));
    else if (b.dataset.a === "pdf") pdf();
  };
  if (nueva) editar(); else listar();
}

/** Diario completo para imprimir o guardar como PDF (las fotos van incrustadas). */
async function pdf() {
  const E = estado.datos.elementos, porId = new Map(E.map((e) => [e.i, e]));
  const entradas = (await todos("diario")).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const bloques = [];
  for (const d of entradas) {
    const fotos = [];
    for (const id of d.fotos || []) { const f = await leer("fotos", id); if (f) fotos.push(await aDataURL(f.blob)); }
    const elems = (d.elems || []).map((id) => porId.get(id)).filter(Boolean);
    bloques.push(`<article class="imp-entrada"><p class="imp-lugar">${esc(new Date(d.fecha + "T12:00").toLocaleDateString("es", { weekday: "long", year: "numeric", month: "long", day: "numeric" }))}</p>
      <h2>${esc(d.titulo || "Sin título")}</h2>${d.texto ? `<p>${esc(d.texto).replace(/\n/g, "<br>")}</p>` : ""}
      ${elems.length ? `<p class="imp-lugar">${mayuscula(ATLAS.varios)}: ${elems.map((e) => esc(e.n)).join(" · ")}</p>` : ""}
      <div class="imp-fotos">${fotos.map((u) => `<img src="${u}" alt="">`).join("")}
        ${elems.filter((e) => e.f).slice(0, fotos.length ? 0 : 2).map((e) => `<figure><img src="${urlImagen(e, 500)}" crossorigin="anonymous" alt=""><figcaption>${esc(e.a)} · ${sitioFoto(e)}</figcaption></figure>`).join("")}</div></article>`);
  }
  imprimir(`<header class="imp-cab">${ATLAS.nombreLargo} · Diario de viaje</header>
    <section class="imp-portada"><h1>Diario de viaje</h1><p>${entradas.length} entradas · ${entradas[0]?.fecha || ""} – ${entradas.at(-1)?.fecha || ""}</p></section>
    ${bloques.join("")}`, "Diario de viaje");
}
