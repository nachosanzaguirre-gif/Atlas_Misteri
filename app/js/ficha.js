// Ficha de un elemento: foto, datos, pie completo, aviso, enlaces, anterior/siguiente y compartir.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, urlCommons, sitioFoto, lugar, conSiglo, mayuscula, FACETAS, MARCA, valorFaceta } from "./data.js";
import { mostrarPestana, estadoPanel, aviso, volver } from "./ui.js";
import { icono } from "./iconos.js";
import { usuario } from "./usuario.js";
import { verSolo } from "./portada.js";
import { actualizarHash, F } from "./filtros.js";
import { completarFicha } from "./detalle.js";
import { marcar } from "./db.js";
import { abrirVisor } from "./visor.js";
import { ATLAS } from "../atlas/atlas.js";
import { propio } from "../atlas/propio.js";

let cont;

export function iniciarFicha() {
  cont = document.getElementById("v-ficha");
  on("seleccion", ({ i, quedarEnLista }) => {
    estado.seleccion = i;
    pintar(i);
    actualizarHash();
    if (ATLAS.niveles && !quedarEnLista && !estado.marcas?.get(estado.datos.elementos[i].i)?.leido) {
      marcar(estado.datos.elementos[i].i, "leido", Date.now()).catch((error) => {
        console.warn("No se pudo guardar el progreso de lectura:", error);
        aviso("No se pudo guardar el progreso de lectura. Comprueba el almacenamiento del navegador.", 7000);
      });
    }
    if (!quedarEnLista) {
      mostrarPestana("ficha");
      if (estadoPanel() === "minimo") estadoPanel("medio");
    }
  });
  // Teclado global: ← → recorren los resultados cuando la ficha está abierta
  document.addEventListener("keydown", (ev) => {
    if (ev.target.closest("input, select, textarea") || document.querySelector(".capa")) return;
    if (!document.getElementById("v-ficha").classList.contains("activa")) return;
    if (ev.key === "ArrowRight") mover(1);
    else if (ev.key === "ArrowLeft") mover(-1);
  });
}

/** Abre el anterior (-1) o el siguiente (+1) dentro de los resultados. */
export function mover(paso) {
  const L = estado.filtrados;
  if (!L.length) return;
  let pos = L.indexOf(estado.seleccion);
  pos = pos < 0 ? 0 : (pos + paso + L.length) % L.length;
  emit("seleccion", { i: L[pos], origen: "ficha" });
}

/** Texto del pie completo (igual que el .txt del atlas). */
export function pieCompleto(e) {
  const T = estado.datos.tablas;
  const l = [e.n, `Localización: ${lugar(e, T)}`, `Coordenadas: ${e.la.toFixed(5)}, ${e.lo.toFixed(5)}`,
    `Categoría: ${T.cat[e.c]}${T.sub[e.s] === T.cat[e.c] ? "" : " > " + T.sub[e.s]}`,
    ...FACETAS.map((x) => `${x.titulo}: ${valorFaceta(x, e.x[x.id])?.[1]}`)];
  if (e.ce) l.push(`Conservado en: ${e.ce}`);
  if (e.fe) l.push(`Fecha: ${e.fe}`);
  else if (T.siglo[e.si] !== "Sin fecha") l.push(`${mayuscula(ATLAS.epoca.una)}: ${T.siglo[e.si]}` + (e.y ? ` (año de inicio en Wikidata: ${e.y})` : ""));
  if (e.d) l.push(`Descripción: ${e.d}`);
  if (e.f) l.push(`Foto: ${e.a} · ${T.lic[e.l]} · ${sitioFoto(e)} (${e.f.replace(/_/g, " ")})`);
  else l.push("Foto: sin foto libre disponible");
  if (e.u) l.push(`Fuente: ${e.u}` + (e.lf !== undefined ? ` (licencia de los datos: ${T.licf[e.lf]})` : ""));
  if (/^Q\d+$/.test(e.i)) l.push(`Wikidata: https://www.wikidata.org/wiki/${e.i}`);
  if (e.av) l.push(`Aviso: ${e.av}`);
  return l.join("\n");
}

/** Texto con las direcciones web convertidas en enlaces cortos. */
export const conEnlaces = (t) => esc(t).replace(/(?:: )?(https?:\/\/[^\s<]+[^\s<.,;)])/g, (_, u) => ` <a href="${u}" target="_blank" rel="noopener">(ver)</a>`);

/** Lectura de procedencia: describe lo que aporta el registro sin convertir enlaces en prueba de autenticidad. */
// Revisión individual por afirmaciones: se carga aparte y no bloquea la ficha si falta el JSON.
let revisionesCache;
function cargarRevisiones() {
  if (!revisionesCache) revisionesCache = fetch("/data/revision_documental.json?rev=1").then(r => r.ok ? r.json() : null)
    .then(d => new Map((d?.revisiones || []).map(x => [String(x.id), x])))
    .catch(() => new Map());
  return revisionesCache;
}
const TIPOS_REVISION = { hecho_documentado: "Hecho documentado", testimonio: "Testimonio", testimonio_y_actuacion_judicial: "Testimonio y actuación judicial", actuacion_judicial: "Actuación judicial", atribucion: "Atribución", datacion: "Datación", localizacion: "Localización", identificacion_y_localizacion: "Identificación y localización", interpretacion: "Interpretación", hipotesis_alternativa: "Hipótesis alternativa", pendiente: "Pendiente" };
function htmlRevision(r) {
  if (!r?.afirmaciones?.length) return "";
  const filas = r.afirmaciones.map(a => {
    const tipo = TIPOS_REVISION[a.tipo] || String(a.tipo || "Afirmación").replaceAll("_", " ");
    const estado = String(a.estado || "pendiente").replaceAll("_", " ");
    const fuentes = (a.fuentes || []).filter(u => /^https?:\/\//i.test(u)).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">Fuente ${i + 1}</a>`).join(" · ");
    return `<article class="revision-afirmacion"><div class="revision-meta"><span>${esc(tipo)}</span><b>${esc(estado)}</b></div><p class="revision-texto">${esc(a.texto)}</p>${a.base ? `<p><b>Base de la revisión:</b> ${esc(a.base)}</p>` : ""}${a.limite ? `<p class="revision-limite"><b>Límite:</b> ${esc(a.limite)}</p>` : ""}${fuentes ? `<p class="revision-fuentes">${fuentes}</p>` : `<p class="revision-fuentes">Sin fuente enlazada en esta afirmación.</p>`}</article>`;
  }).join("");
  return `<section class="revision-documental"><h2>Revisión individual de afirmaciones</h2><p class="revision-nota">${esc(r.nota || "Revisión editorial específica. No sustituye la consulta de las fuentes ni convierte automáticamente una afirmación en hecho probado.")}</p>${filas}</section>`;
}
function conectarRevision(root, id) {
  cargarRevisiones().then(m => {
    const slot = [...root.querySelectorAll("[data-revision-slot]")].find(x => x.dataset.revisionSlot === String(id));
    if (slot) slot.outerHTML = htmlRevision(m.get(String(id)));
  });
}

function lecturaDocumental(e, T) {
  const fuentes = [e.wp, e.u].filter((u, i, a) => u && a.indexOf(u) === i);
  const origen = T.fuente[e.fu] || "Origen no especificado";
  const avisos = (e.av || "").trim();
  return `<section class="lectura-doc"><h3>Lectura documental</h3>
    <p><b>${esc(origen)}</b>. ${fuentes.length} enlace${fuentes.length === 1 ? "" : "s"} externo${fuentes.length === 1 ? "" : "s"} asociado${fuentes.length === 1 ? "" : "s"} a la ficha.</p>
    ${e.wp ? "<p>Incluye enlace a Wikipedia; es una vía de consulta, no una validación independiente del dato.</p>" : ""}
    ${e.u ? "<p>Se conserva además la referencia externa indicada en el registro. Comprueba qué información respalda realmente.</p>" : ""}
    ${avisos ? `<p class="alertas-doc"><b>Advertencias del registro:</b> ${esc(avisos)}</p>` : "<p class='estado-doc'>No constan advertencias editoriales en este registro. Eso no equivale a una verificación independiente.</p>"}
    <p class="pie">La procedencia de los datos, la fiabilidad de una afirmación, la datación y la localización son aspectos distintos. Los enlaces pueden repetir una misma fuente y no necesariamente respaldan todos los detalles de la ficha.</p>
  </section>`;
}

function pintar(i) {
  const E = estado.datos.elementos, T = estado.datos.tablas, e = E[i];
  const L = estado.filtrados, pos = L.indexOf(i);
  const gmaps = `https://www.google.com/maps/search/?api=1&query=${e.la},${e.lo}`;
  // Enlace universal: en el móvil abre la aplicación de Google Maps con la ruta; sin ella, la web
  const llegar = `https://www.google.com/maps/dir/?api=1&destination=${e.la},${e.lo}`;
  const foto = e.f
    ? `<div class="foto" role="button" tabindex="0" aria-label="${e.il ? "Ampliar la ilustración" : "Ampliar la foto"}"><img src="${urlImagen(e, 960)}" srcset="${urlImagen(e, 500)} 500w, ${urlImagen(e, 960)} 960w, ${urlImagen(e, 1280)} 1280w"
        sizes="(min-width:900px) 420px, 100vw" alt="${esc(e.n)}" crossorigin="anonymous" decoding="async"></div>
       <div class="credito">${e.il ? "Ilustración editorial generada para esta ficha · No es una fotografía documental" : `Foto: ${esc(e.a)} · <a href="${T.licurl[e.l] || "#"}" target="_blank" rel="noopener license">${esc(T.lic[e.l])}</a> · <a href="${urlCommons(e)}" target="_blank" rel="noopener">${sitioFoto(e)}</a>`}</div>`
    : `<div class="sinfoto">${icono(ATLAS.iconos?.[T.cat[e.c]])}<span>${esc(propio.sinFoto?.(e) || "No hemos encontrado una foto libre")}</span></div>`;
  const siglo = T.siglo[e.si] === "Sin fecha" ? "Sin fecha" : mayuscula(conSiglo(T.siglo[e.si]));
  // La primera frase, si dice algo propio de este elemento, va destacada; el resto, debajo
  const texto = (e.d || "").trim(), corte = /^(.{25,170}?[.])(\s+(?=[A-ZÁÉÍÓÚÑ¿¡«])|$)/.exec(texto);
  const gancho = ATLAS.entradilla ? texto : corte && !ATLAS.sobraEnTexto?.test(corte[1] + " ") ? corte[1] : "", resto = ATLAS.entradilla ? "" : gancho ? texto.slice(corte[0].length) : texto;
  const filas = [
    ["Categoría", esc(T.cat[e.c]) + (T.sub[e.s] === T.cat[e.c] ? "" : ` › ${esc(T.sub[e.s])}`)],
    ["Lugar", (e.lu ? esc(e.lu) + ". " : "") + esc(lugar(e, T))],
    e.ce && ["Conservado en", esc(e.ce)],
    ["Época", esc(siglo) + (e.fe ? ` · <span class="num">${esc(e.fe)}</span>` : e.y ? ` · <span class="num">${e.y}</span>` : "")],
    e._z.length && [e._z.length > 1 ? "En ruta" : "Ruta o zona", e._z.map((z) => `<a href="#" data-ruta="${z}">${esc(T.zona[z])}</a>`).join("<br>") + (e.o ? ` · parada <span class="num">${e.o}</span>` : "")],
    e.t && ["Tipo (Wikidata)", esc(e.t)],
    ["Coordenadas", `<span class="num">${e.la.toFixed(5)}, ${e.lo.toFixed(5)}</span>`],
    ["Fuente", esc(T.fuente[e.fu]) + (e.lf !== undefined ? ` · datos: ${esc(T.licf[e.lf])}` : "")],
    ["Identificador", `<span class="num">${esc(e.i)}</span>`],
  ].filter(Boolean);
  const enlaces = [
    `<a class="btn chico plano" href="${gmaps}" target="_blank" rel="noopener">Google Maps</a>`,
    /^Q\d+$/.test(e.i) && `<a class="btn chico plano" href="https://www.wikidata.org/wiki/${e.i}" target="_blank" rel="noopener">Wikidata</a>`,
    e.wp && `<a class="btn chico plano" href="${esc(e.wp)}" target="_blank" rel="noopener">Wikipedia</a>`,
    e.u && e.u !== e.wp && `<a class="btn chico plano" href="${esc(e.u)}" target="_blank" rel="noopener">Fuente</a>`,
    e.f && !e.il && `<a class="btn chico plano" href="${urlCommons(e)}" target="_blank" rel="noopener">${sitioFoto(e).replace("Wikimedia ", "")}</a>`,
  ].filter(Boolean).join("");
  cont.innerHTML = `
    <div class="ficha">
      <div class="navficha">
        <button class="volver" data-volver>${icono("volver")}Volver</button>
        <span class="pos num">${pos >= 0 ? `${(pos + 1).toLocaleString("es")} / ${L.length.toLocaleString("es")}` : "fuera de los filtros"}</span>
        <button class="btn chico" data-paso="-1" aria-label="Anterior">‹</button><button class="btn chico" data-paso="1" aria-label="Siguiente">›</button>
      </div>
      <div class="titulo"><span class="cat">${icono(ATLAS.iconos?.[T.cat[e.c]])}${esc(T.cat[e.c])}</span><h2>${esc(e.n)}</h2><div class="lugar">${icono("lugar")}${e.lu ? esc(e.lu) + ". " : ""}${esc(lugar(e, T))}${e.fe ? ` · <span class="num">${esc(e.fe)}</span>` : ""}</div></div>
      ${foto}
      <div class="cuerpo">
        ${gancho ? `<p class="gancho">${esc(gancho)}</p>` : ""}
        ${FACETAS.length ? tablero(e) : `<div class="dictamen"><div><small>${mayuscula(ATLAS.epoca.una)}</small><b>${esc(T.siglo[e.si])}</b></div><div style="--c:${e._col}"><small>Tipo</small><b>${esc(T.sub[e.s])}</b></div></div>`}
        ${propio.nota?.(e) ? `<p class="aviso">${esc(propio.nota(e))}</p>` : ""}
        <div class="acciones"><div class="mis-marcas" role="group" aria-label="Mis marcas"></div>
          <button class="btn acc" data-accion="compartir">${icono("compartir")}Compartir</button>
          <a class="btn acc llegar" href="${llegar}" target="_blank" rel="noopener"${e.ce ? ' title="Ruta al lugar donde se conserva"' : ""}>${icono("llegar")}Cómo llegar</a></div>
        ${resto ? `<p class="texto-ficha">${conEnlaces(resto)}</p>` : ""}
        ${e.av ? `<p class="aviso"><b>Aviso:</b> ${esc(e.av)}</p>` : ""}
        ${ATLAS.detalle ? '<div class="ficha-detalle"><p class="nota-peq">Cargando la ficha…</p></div>' : ""}
        <div class="ficha-wiki"></div>
        ${lecturaDocumental(e, T)}
        <div data-revision-slot="${esc(e.i)}"></div>
        ${ATLAS.detalle ? '<div class="ficha-cola"></div>' : ""}
        <div class="enlaces">${enlaces}</div>
        <div class="ficha-misfotos"></div>
        <details class="mas-op"${usuario.leer("fichaMas", false) ? " open" : ""}><summary>Más opciones</summary>
          ${e.f ? `<button class="btn chico" data-accion="pase-desde">${icono("pase")}Pase desde aquí</button>` : ""}
          <div class="ficha-extra"></div></details>
        <div class="ficha-despues"></div>
        <dl class="datos">${filas.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
        <details><summary>Pie completo</summary><div class="pie-completo">${esc(pieCompleto(e))}</div></details>
      </div>
    </div>`;
  conectarRevision(cont, e.i);
  completarFicha(e, cont);
  const tb = cont.querySelector(".tablero");
  if (tb) tb.onclick = (ev) => { const b = ev.target.closest("[data-fx]"); if (b) verSolo(() => F.fx[b.dataset.fx].add(b.dataset.v)); };
  cont.scrollTop = 0;
  cont.parentElement.scrollTop = 0;
  cont.querySelector("[data-volver]").onclick = volver;
  const mas = cont.querySelector(".mas-op"); mas.ontoggle = () => usuario.guardar("fichaMas", mas.open);
  cont.querySelectorAll("[data-paso]").forEach((b) => (b.onclick = () => mover(+b.dataset.paso)));
  const f = cont.querySelector(".foto");
  if (f) {
    f.onclick = () => abrirVisor(e);
    f.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); abrirVisor(e); } };
  }
  cont.querySelector('[data-accion="compartir"]').onclick = () => compartir(e);
  const pd = cont.querySelector('[data-accion="pase-desde"]');
  if (pd) pd.onclick = () => emit("pase", { desde: i });
  // Las funciones de la fase 2 (marcas, mi ruta, comparar, tarjeta, imprimir…) se enganchan aquí
  emit("fichaPintada", { i, cont: cont.querySelector(".ficha-extra") });
  cont.querySelectorAll("[data-ruta]").forEach((r) => (r.onclick = (ev) => { ev.preventDefault(); emit("elegirRuta", +r.dataset.ruta); }));
}

/** Las facetas del atlas (gravedad, justicia…): tocar una enseña las fichas con el mismo valor. */
function tablero(e) {
  return `<div class="tablero">${FACETAS.map((x) => {
    const k = e.x[x.id], v = valorFaceta(x, k), n = x.valores.findIndex((y) => y === v);
    return `<button type="button" data-fx="${x.id}" data-v="${esc(k)}" style="--c:var(--fx-${x.id}-${k})"${x === MARCA ? ' class="marca"' : ""}><small>${esc(x.titulo)}</small>
      <b>${x.orden ? `<span class="num">${n + 1}<i>/${x.valores.length}</i></span>` : esc(v?.[1])}</b>${x.orden ? `<span class="grados" aria-hidden="true">${x.valores.map((_, j) => `<i${j <= n ? ' class="on"' : ""}></i>`).join("")}</span>` : ""}<span>${esc(x.orden ? v?.[1] : v?.[3] || "")}</span></button>`;
  }).join("")}</div>`;
}

async function compartir(e) {
  const url = ATLAS.paginas ? `${location.origin}/${ATLAS.paginas}/${encodeURIComponent(e.i)}.html` : location.origin + location.pathname + "#e=" + encodeURIComponent(e.i);
  const datos = { title: e.n, text: ATLAS.entradilla ? e.d : `${e.n} — ${ATLAS.nombreLargo}`, url };
  try {
    if (navigator.share) { await navigator.share(datos); return; }
    await navigator.clipboard.writeText(url);
    aviso("Enlace copiado");
  } catch (err) {
    if (err?.name !== "AbortError") prompt("Copia el enlace:", url);
  }
}
