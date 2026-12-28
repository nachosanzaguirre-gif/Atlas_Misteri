// Rutas: las del atlas (mapa, pase de fotos, QR, GPX, cuaderno y perfil de altitud)
// y el creador de rutas propias (ordenar arrastrando, distancia, optimizar, guardar, compartir y GPX).
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, km, normaliza, lugar } from "./data.js";
import { abrirCapa, aviso, estadoPanel } from "./ui.js";
import { claveRuta } from "./filtros.js";
import { lineaPropia } from "./mapa.js";
import { gpx } from "./exportar.js";
import { qrSVG, enlace, imprimirCuaderno } from "./imprimir.js";
import { altitudes, svgPerfil, kmAcumulados } from "./perfil.js";
import { todos, guardar, borrar, nuevoId } from "./db.js";
import { icono } from "./iconos.js";
import { ATLAS } from "../atlas/atlas.js";

const FACTOR_CARRETERA = 1.3, KMH = 60;   // estimación sin servicio de rutas

/** Índices de los elementos de una ruta del atlas, en orden de parada. */
export function elementosRuta(z) {
  const escrita = estado.datos.rutas.find((r) => r.z === z)?._p;
  if (escrita) return escrita;
  return estado.datos.elementos.filter((e) => e.z === z).sort((a, b) => (a.o || 999) - (b.o || 999)).map((e) => e._i);
}

/** Distancia en línea recta de una sucesión de índices. */
export function distancia(indices) {
  const E = estado.datos.elementos; let d = 0;
  for (let k = 1; k < indices.length; k++) d += km(E[indices[k - 1]].la, E[indices[k - 1]].lo, E[indices[k]].la, E[indices[k]].lo);
  return d;
}
export const tiempoTexto = (kmRecta) => { const min = Math.round((kmRecta * FACTOR_CARRETERA / KMH) * 60); return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`; };

// Ruta propia en edición: { id, nombre, items: [id de elemento] }
let mia = null;

export async function iniciarRutas() {
  on("accion", (a) => { if (a === "rutas") abrirRutas(); if (a === "mis-rutas") abrirMiRuta(); if (a === "ruta-favoritos") rutaFavoritos(); });
  on("herramienta", ({ h, i }) => { if (h === "ruta") anadir(i); });
  // Enlace compartido de una ruta propia: #r=Q1,Q2,…&rn=Nombre
  const p = new URLSearchParams(estado.hashInicial?.slice(1) || "");
  if (p.get("r")) {
    mia = { id: nuevoId(), nombre: p.get("rn") || "Ruta compartida", items: p.get("r").split(",").filter(Boolean) };
    // Se abre cuando la app ha terminado de arrancar (el arranque va en trozos y podría cerrarla)
    let hecho = false;
    on("datos", () => { if (!hecho) { hecho = true; setTimeout(() => abrirMiRuta(), 300); } });
  }
}

// ---------- las rutas del atlas ----------
function abrirRutas() {
  const { elementos: E } = estado.datos;
  const rutas = estado.datos.rutas.map((r) => {
    const idx = elementosRuta(r.z);
    return { ...r, idx, nf: idx.filter((i) => E[i].f).length, d: distancia(idx), portada: idx.find((i) => E[i].f && !E[i].cx) ?? idx.find((i) => E[i].f) };
  }).filter((r) => r.idx.length).sort((a, b) => a.n.localeCompare(b.n, "es"));
  const porTemas = rutas.some((r) => r.u), hechas = (r) => r.idx.filter((i) => estado.marcas?.get(E[i].i)?.visto).length;
  let grupo = "temas";
  const { cuerpo, cerrar } = abrirCapa("rutas", `Rutas · <span class="num">${rutas.length}</span>`);
  cuerpo.innerHTML = `<div class="texto">
    <div class="modos">${ATLAS.ciudades.length ? `<button class="btn chico" data-ciudades>${icono("huellas")}Por ciudades, a pie</button>` : ""}<button class="btn chico" data-guiada>${icono("llegar")}Crear ruta guiada</button><button class="btn chico" data-mias>${icono("corazon")}Mis rutas propias</button><button class="btn chico" data-todas>${icono("mapa")}Ver todas en el mapa</button></div>
    ${porTemas ? `<div class="subpestanas" role="tablist"><button role="tab" data-g="temas" aria-selected="true">Temáticas</button><button role="tab" data-g="ciudad" aria-selected="false">Por ciudades</button><button role="tab" data-g="mia" aria-selected="false">La mía</button></div>` : ""}
    <input type="search" class="campo" placeholder="${porTemas ? "Buscar ruta o ciudad…" : "Buscar ruta o comarca…"}" aria-label="Buscar ruta">
    <p class="nota-peq">Toca una ruta para ver sus opciones. Las distancias son en línea recta; por carretera, unas ${String(FACTOR_CARRETERA).replace(".", ",")} veces más.${ATLAS.notaRutas ? " " + esc(ATLAS.notaRutas) : ""}</p>
    <div class="tarjetas-rutas"></div></div>`;
  const cont = cuerpo.querySelector(".tarjetas-rutas");
  const pintar = (q) => {
    const n = normaliza(q);
    // Con ciudad en los datos, al escribir se busca en todas; si no, solo la pestaña elegida
    const L = rutas.filter((r) => (n ? normaliza(r.n + " " + (r.u || "")).includes(n) : !porTemas || !!r.u === (grupo === "ciudad")));
    if (porTemas && grupo === "ciudad") L.sort((a, b) => a.u.localeCompare(b.u, "es"));
    let ciudad = "";
    cont.innerHTML = L.map((r) => `${porTemas && grupo === "ciudad" && !n && r.u !== ciudad ? `<h3 class="ciudad">${esc(ciudad = r.u)}</h3>` : ""}
      <details class="tarjeta-ruta" name="ruta" data-z="${r.z}">
        <summary>${r.portada !== undefined ? `<img loading="lazy" crossorigin="anonymous" src="${urlImagen(E[r.portada], 500)}" alt="">` : ""}<span class="velo"></span>
          <span class="t"><b>${r.ic ? icono(r.ic) : ""}${esc(r.n)}</b><small class="num">${r.idx.length} paradas · ${r.dias ? esc(r.dias) : `${r.d.toFixed(0)} km · ≈ ${tiempoTexto(r.d)}`}${hechas(r) ? ` · ${hechas(r)} hechas` : ""}</small></span></summary>
        <div>
          ${r.txt ? `<p class="gancho">${esc(r.txt)}</p><p class="nota-peq num">${r.d.toFixed(r.d < 10 ? 1 : 0)} km en línea recta</p>` : ""}
          <div class="acciones-ruta">
            <button class="btn chico" data-a="ver">Ver en el mapa</button>
            <button class="btn chico" data-a="recorrer" title="Parada a parada">Recorrer</button>
            <button class="btn chico" data-a="pase"${r.nf ? "" : " disabled"}>▶ Pase</button>
            <button class="btn chico plano" data-a="audio" title="Audioguía: lee cada parada">🎧 Audioguía</button>
            <button class="btn chico plano" data-a="qr">QR</button>
            <button class="btn chico plano" data-a="gpx">GPX</button>
            ${r.idx.length > 1 ? tramosMaps(r.idx).map((u, k, t) => `<a class="btn chico plano" href="${esc(u)}" target="_blank" rel="noopener">Google Maps${t.length > 1 ? ` ${k + 1}/${t.length}` : ""}</a>`).join("") : ""}
            <button class="btn chico plano" data-a="cuaderno">Cuaderno</button>
            <button class="btn chico plano" data-a="perfil">Perfil</button>
            <button class="btn chico plano" data-a="copiar" title="Copiarla a mis rutas para cambiarla">Editar copia</button>
          </div><div class="extra-ruta"></div></div>
      </details>`).join("") || `<p class="vacio">Ninguna ruta coincide.</p>`;
  };
  pintar("");
  cuerpo.querySelector("input[type=search]").oninput = (ev) => pintar(ev.target.value);
  cuerpo.querySelector(".subpestanas")?.addEventListener("click", (ev) => {
    const g = ev.target.closest("[data-g]")?.dataset.g; if (!g) return;
    if (g === "mia") { cerrar(); rutaFavoritos(); return; }
    grupo = g;
    cuerpo.querySelectorAll("[data-g]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.g === g)));
    cuerpo.querySelector("input[type=search]").value = ""; pintar("");
  });
  cuerpo.querySelector("[data-todas]").onclick = () => { cerrar(); estadoPanel("minimo"); emit("todasLasRutas"); };
  if (ATLAS.ciudades.length) cuerpo.querySelector("[data-ciudades]").onclick = () => { cerrar(); emit("accion", "rutas-ciudades"); };
  cuerpo.querySelector("[data-guiada]").onclick = () => { cerrar(); emit("accion", "guiada"); };
  cuerpo.querySelector("[data-mias]").onclick = () => { cerrar(); abrirMiRuta(); };
  cont.onclick = async (ev) => {
    const b = ev.target.closest("[data-a]"); if (!b) return;
    const art = b.closest("[data-z]"), r = rutas.find((x) => x.z === +art.dataset.z), extra = art.querySelector(".extra-ruta");
    const a = b.dataset.a;
    if (a === "ver") { cerrar(); emit("elegirRuta", r.z); }
    else if (a === "recorrer") { cerrar(); emit("recorrido", { lista: r.idx, titulo: r.n }); }
    else if (a === "pase") { cerrar(); emit("pase", { lista: r.idx }); }
    else if (a === "audio") { cerrar(); emit("elegirRuta", r.z); emit("audioguiaLista", { lista: r.idx, titulo: r.n }); }
    else if (a === "gpx") gpx(r.idx, r.n, true);
    else if (a === "cuaderno") imprimirCuaderno(r.n, r.idx, `<div class="imp-qr">${qrSVG(enlace("z=" + claveRuta(r.z)), 3)}<small>Ruta en la aplicación</small></div>`);
    else if (a === "copiar") { mia = { id: nuevoId(), nombre: r.n + " (mi versión)", items: r.idx.map((i) => E[i].i) }; cerrar(); abrirMiRuta(); }
    else if (a === "qr") {
      const url = enlace("z=" + claveRuta(r.z));
      extra.innerHTML = `<div class="qr-caja">${qrSVG(url, 5)}<p><a href="${esc(url)}">${esc(url)}</a></p>
        <button class="btn chico plano" data-a="qr-png">Descargar QR</button></div>`;
    } else if (a === "qr-png") descargarQR(extra.querySelector("svg"), r.n);
    else if (a === "perfil") {
      extra.innerHTML = `<p class="nota-peq">Calculando el perfil…</p>`;
      extra.innerHTML = await perfilHTML(r.idx);
    }
  };
}

/** «La mía»: los favoritos, ordenados por cercanía desde el que está más al oeste. */
function rutaFavoritos() {
  const E = estado.datos.elementos, fav = E.filter((e) => estado.marcas?.get(e.i)?.fav).sort((a, b) => a.lo - b.lo).map((e) => e._i);
  if (fav.length < 2) { aviso("Guarda al menos dos fichas con el corazón y vuelve."); abrirMiRuta(); return; }
  mia = { id: "favoritos", nombre: "Mis favoritos", items: optimizar(fav).map((i) => E[i].i) };
  abrirMiRuta();
}

/** Descarga el SVG del QR como PNG. */
function descargarQR(svg, nombre) {
  const img = new Image(), c = document.createElement("canvas");
  c.width = c.height = 600;
  img.onload = () => {
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 600); g.drawImage(img, 0, 0, 600, 600);
    c.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `QR_${nombre}.png`.replace(/[^\w.]+/g, "_"); a.click(); });
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}

/** HTML del perfil de altitud de una sucesión de elementos. */
export async function perfilHTML(indices) {
  const E = estado.datos.elementos;
  if (indices.length < 2) return `<p class="nota-peq">Hacen falta al menos dos paradas.</p>`;
  const linea = indices.map((i) => [E[i].la, E[i].lo]);
  if (distancia(indices) < 0.5) return `<p class="nota-peq">Las paradas están prácticamente en el mismo sitio: no hay perfil que mostrar.</p>`;
  try {
    const datos = await altitudes(linea);
    const acum = kmAcumulados(linea);
    return svgPerfil(datos, indices.map((i, k) => ({ d: acum[k], nombre: E[i].n })));
  } catch (e) { return `<p class="nota-peq">No se pudo obtener la altitud: ${esc(e.message)}</p>`; }
}

// ---------- rutas propias ----------
/** Añade un elemento a la ruta en edición. */
function copiaMia() {
  return mia ? { ...mia, items: [...mia.items] } : null;
}
async function anadir(i) {
  const e = estado.datos.elementos[i], anterior = copiaMia();
  if (!mia) mia = { id: nuevoId(), nombre: "Mi ruta", items: [] };
  if (mia.items.includes(e.i)) { aviso("Ya está en tu ruta"); return; }
  mia.items.push(e.i);
  if (!await guardarMia(anterior)) { mia = anterior; return; }
  aviso(`Añadido a «${mia.nombre}» (${mia.items.length} paradas) · Menú › Mis rutas`, 3200);
}
const guardarMia = async (anterior = copiaMia()) => {
  if (!mia) return false;
  try {
    if (mia.items.length) await guardar("rutas", { ...mia, cambio: Date.now() });
    else {
      await borrar("rutas", mia.id);
      mia = null;
    }
    emit("datosUsuario");
    return true;
  } catch (e) {
    mia = anterior;
    console.warn("No se pudo guardar la ruta propia:", e);
    aviso("No se han guardado los cambios de la ruta. Comprueba el espacio disponible en este navegador.", 6000);
    return false;
  }
};

async function abrirMiRuta() {
  const { cuerpo, cerrar } = abrirCapa("mi-ruta", "Mis rutas");
  const guardadas = (await todos("rutas")).sort((a, b) => (b.cambio || 0) - (a.cambio || 0));
  if (!mia && guardadas.length) mia = guardadas[0];
  const E = estado.datos.elementos, porId = new Map(E.map((e) => [e.i, e._i]));
  const indices = () => (mia?.items || []).map((id) => porId.get(id)).filter((x) => x !== undefined);

  cuerpo.innerHTML = `<div class="texto">
    <div class="fila-ctl">
      <select aria-label="Ruta guardada" data-sel>${guardadas.map((r) => `<option value="${r.id}"${r.id === mia?.id ? " selected" : ""}>${esc(r.nombre)} (${r.items.length})</option>`).join("")}
        ${mia && !guardadas.find((r) => r.id === mia.id) ? `<option value="${mia.id}" selected>${esc(mia.nombre)} (sin guardar)</option>` : ""}</select>
      <button class="btn chico" data-a="nueva">＋ Nueva</button>
    </div>
    <div data-editor></div></div>`;
  const ed = cuerpo.querySelector("[data-editor]");

  const pintar = () => {
    if (!mia) { ed.innerHTML = `<p class="vacio">Crea una ruta nueva o pulsa «＋ Mi ruta» en la ficha de cualquier ${ATLAS.uno} para añadirlo.</p>`; lineaPropia(null); return; }
    const idx = indices(), d = distancia(idx);
    ed.innerHTML = `
      <p><input class="campo" data-nombre value="${esc(mia.nombre)}" aria-label="Nombre de la ruta"></p>
      <p class="num resumen-ruta">${idx.length} paradas · ${d.toFixed(1)} km en línea recta · ≈ ${(d * FACTOR_CARRETERA).toFixed(0)} km y ${tiempoTexto(d)} en coche (estimación)</p>
      <ol class="orden-ruta" data-lista>${idx.map((i, k) => {
        const e = E[i], t = k ? km(E[idx[k - 1]].la, E[idx[k - 1]].lo, e.la, e.lo) : 0;
        return `<li data-k="${k}"><span class="asa-orden" aria-hidden="true" title="Arrastra para ordenar">⠿</span>
          ${e.f ? `<img src="${urlImagen(e, 120)}" crossorigin="anonymous" alt="">` : '<span class="sin"></span>'}
          <span class="txt"><b>${esc(e.n)}</b><small>${esc(lugar(e, estado.datos.tablas))}${k ? ` · +${t.toFixed(1)} km` : ""}</small></span>
          <span class="botones"><button class="btn chico plano" data-sube="${k}" aria-label="Subir">↑</button><button class="btn chico plano" data-baja="${k}" aria-label="Bajar">↓</button><button class="btn chico plano" data-quita="${k}" aria-label="Quitar">✕</button></span></li>`;
      }).join("")}</ol>
      ${idx.length ? "" : `<p class="vacio">Añade ${ATLAS.varios} con el botón «＋ Mi ruta» de cada ficha.</p>`}
      <div class="acciones-ruta">
        <button class="btn chico" data-a="mapa"${idx.length ? "" : " disabled"}>Ver en el mapa</button>
        <button class="btn chico" data-a="optimizar"${idx.length > 2 ? "" : " disabled"} title="Reordena para recorrer menos kilómetros (mantiene la primera parada)">Optimizar orden</button>
        <button class="btn chico" data-a="pase"${idx.some((i) => E[i].f) ? "" : " disabled"}>▶ Pase</button>
        <button class="btn chico plano" data-a="audio"${idx.length ? "" : " disabled"}>🎧 Audioguía</button>
        <button class="btn chico plano" data-a="gpx"${idx.length ? "" : " disabled"}>GPX</button>
        <button class="btn chico plano" data-a="compartir"${idx.length ? "" : " disabled"}>Compartir enlace</button>
        <button class="btn chico plano" data-a="cuaderno"${idx.length ? "" : " disabled"}>Cuaderno</button>
        <button class="btn chico plano" data-a="perfil"${idx.length > 1 ? "" : " disabled"}>Perfil</button>
        ${idx.length > 1 ? tramosMaps(idx).map((u, k, t) => `<a class="btn chico plano" href="${esc(u)}" target="_blank" rel="noopener">${t.length > 1 ? `Google Maps ${k + 1}/${t.length}` : "Abrir en Google Maps"}</a>`).join("") : ""}
        <button class="btn chico plano peligro" data-a="borrar">Borrar ruta</button>
      </div><div class="extra-ruta"></div>`;
    ed.querySelector("[data-nombre]").onchange = async (ev) => {
      const anterior = copiaMia();
      mia.nombre = ev.target.value.trim() || "Mi ruta";
      if (!await guardarMia(anterior)) { ev.target.value = anterior.nombre; pintar(); }
    };
    arrastre(ed.querySelector("[data-lista]"));
    lineaPropia(idx.map((i) => [E[i].la, E[i].lo]), { ajustar: false, nombre: mia.nombre, km: distancia(idx) });
  };

  const mover = async (de, a) => {
    const anterior = copiaMia(), [x] = mia.items.splice(de, 1);
    mia.items.splice(a, 0, x);
    if (await guardarMia(anterior)) pintar();
    else pintar();
  };
  // Arrastrar para ordenar (ratón y dedo) con el asa ⠿
  function arrastre(ol) {
    let arr = null, y0 = 0, alto = 0, k0 = 0;
    ol.addEventListener("pointerdown", (ev) => {
      const asa = ev.target.closest(".asa-orden"); if (!asa) return;
      arr = asa.closest("li"); k0 = +arr.dataset.k; y0 = ev.clientY; alto = arr.getBoundingClientRect().height;
      arr.classList.add("moviendo"); asa.setPointerCapture(ev.pointerId); ev.preventDefault();
    });
    ol.addEventListener("pointermove", (ev) => { if (arr) arr.style.transform = `translateY(${ev.clientY - y0}px)`; });
    const fin = (ev) => {
      if (!arr) return;
      const n = mia.items.length, k = Math.max(0, Math.min(n - 1, k0 + Math.round((ev.clientY - y0) / alto)));
      arr.style.transform = ""; arr.classList.remove("moviendo"); arr = null;
      if (k !== k0) mover(k0, k);
    };
    ol.addEventListener("pointerup", fin); ol.addEventListener("pointercancel", fin);
  }

  cuerpo.querySelector("[data-sel]").onchange = (ev) => { mia = guardadas.find((r) => r.id === ev.target.value) || mia; pintar(); };
  cuerpo.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.sube) { const k = +b.dataset.sube; if (k > 0) mover(k, k - 1); return; }
    if (b.dataset.baja) { const k = +b.dataset.baja; if (k < mia.items.length - 1) mover(k, k + 1); return; }
    if (b.dataset.quita) {
      const anterior = copiaMia();
      mia.items.splice(+b.dataset.quita, 1);
      await guardarMia(anterior);
      if (!mia) [...cuerpo.querySelectorAll("[data-sel] option")].find((o) => o.value === anterior.id)?.remove();
      pintar();
      return;
    }
    const a = b.dataset.a, idx = indices(), extra = ed.querySelector(".extra-ruta");
    if (a === "nueva") {
      mia = { id: nuevoId(), nombre: "Ruta " + new Date().toLocaleDateString("es"), items: [] };
      const sel = cuerpo.querySelector("[data-sel]"); sel.insertAdjacentHTML("beforeend", `<option value="${mia.id}" selected>${esc(mia.nombre)} (nueva)</option>`);
      pintar();
    } else if (a === "mapa") { cerrar(); lineaPropia(idx.map((i) => [E[i].la, E[i].lo]), { nombre: mia.nombre, km: distancia(idx) }); }
    else if (a === "optimizar") {
      const anterior = copiaMia();
      mia.items = optimizar(idx).map((i) => E[i].i);
      if (await guardarMia(anterior)) { pintar(); aviso("Orden optimizado"); }
      else pintar();
    }
    else if (a === "pase") { cerrar(); emit("pase", { lista: idx }); }
    else if (a === "audio") { cerrar(); lineaPropia(idx.map((i) => [E[i].la, E[i].lo]), { nombre: mia.nombre, km: distancia(idx) }); emit("audioguiaLista", { lista: idx, titulo: mia.nombre }); }
    else if (a === "gpx") gpx(idx, mia.nombre, true);
    else if (a === "cuaderno") imprimirCuaderno(mia.nombre, idx, `<div class="imp-qr">${qrSVG(urlCompartir(), 3)}<small>Ruta en la aplicación</small></div>`);
    else if (a === "perfil") { extra.innerHTML = `<p class="nota-peq">Calculando el perfil…</p>`; extra.innerHTML = await perfilHTML(idx); }
    else if (a === "compartir") {
      const url = urlCompartir();
      extra.innerHTML = `<div class="qr-caja">${qrSVG(url, 4)}<p><input class="campo" readonly value="${esc(url)}" aria-label="Enlace"></p></div>`;
      try { if (navigator.share) await navigator.share({ title: mia.nombre, url }); else { await navigator.clipboard.writeText(url); aviso("Enlace copiado"); } } catch { /* cancelado */ }
    } else if (a === "borrar") {
      if (!confirm(`¿Borrar la ruta «${mia.nombre}»?`)) return;
      try {
        await borrar("rutas", mia.id);
        mia = null; lineaPropia(null); cerrar(); abrirMiRuta();
      } catch (e) {
        console.warn("No se pudo borrar la ruta propia:", e);
        aviso("No se pudo borrar la ruta. Sigue guardada en este navegador.", 6000);
      }
    }
  };
  pintar();
}

const urlCompartir = () => enlace(`r=${mia.items.map(encodeURIComponent).join(",")}&rn=${encodeURIComponent(mia.nombre)}`);

/** Enlaces a Google Maps: cada uno admite origen, destino y 9 paradas intermedias, así que una ruta larga va en tramos. */
export function tramosMaps(idx, max = 11) {
  const E = estado.datos.elementos, p = (i) => `${E[i].la},${E[i].lo}`, r = [];
  for (let k = 0; k < idx.length - 1; k += max - 1) {
    const t = idx.slice(k, k + max), med = t.slice(1, -1);
    r.push(`https://www.google.com/maps/dir/?api=1&origin=${p(t[0])}&destination=${p(t[t.length - 1])}` + (med.length ? `&waypoints=${med.map(p).join("%7C")}` : ""));
  }
  return r;
}

/** Vecino más cercano desde la primera parada y mejora 2-opt. */
export function optimizar(idx) {
  if (idx.length < 3) return idx;
  const E = estado.datos.elementos, d = (a, b) => km(E[a].la, E[a].lo, E[b].la, E[b].lo);
  const resto = new Set(idx.slice(1)), r = [idx[0]];
  while (resto.size) { let mejor = null, dm = Infinity; for (const j of resto) { const x = d(r[r.length - 1], j); if (x < dm) { dm = x; mejor = j; } } r.push(mejor); resto.delete(mejor); }
  for (let mejora = true, vueltas = 0; mejora && vueltas < 50; vueltas++) {
    mejora = false;
    for (let a = 1; a < r.length - 2; a++) for (let b = a + 1; b < r.length - 1; b++) {
      if (d(r[a - 1], r[b]) + d(r[a], r[b + 1]) < d(r[a - 1], r[a]) + d(r[b], r[b + 1]) - 1e-9) { r.splice(a, b - a + 1, ...r.slice(a, b + 1).reverse()); mejora = true; }
    }
  }
  return r;
}

