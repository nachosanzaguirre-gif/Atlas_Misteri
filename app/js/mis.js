// «Mi atlas»: marcas del usuario en cada ficha (favorito, quiero ir, visitado, nota), listas,
// pasaporte de sellos con progreso por comunidad, y copia de seguridad en JSON.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, lugar } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { ALMACENES, marcar, cargarMarcas, exportarTodo, importarTodo, cuadernoDeCopia, importarCuaderno } from "./db.js";
import { descargar } from "./exportar.js";
import { fijar } from "./filtros.js";
import { icono } from "./iconos.js";
import { usuario } from "./usuario.js";
import { MARCA } from "./data.js";
import { ATLAS } from "../atlas/atlas.js";

export async function iniciarMis() {
  await cargarMarcas();
  on("fichaPintada", ({ i, cont }) => barra(i, cont));
  on("marcas", () => {
    const c = document.querySelector("#v-ficha .ficha-extra");
    if (c && estado.seleccion !== null) barra(estado.seleccion, c);
  });
  on("accion", (a) => { if (a === "mis") abrirMiAtlas(); });
}

/** Barra de herramientas de la ficha. */
function barra(i, cont) {
  const e = estado.datos.elementos[i], m = estado.marcas.get(e.i) || {};
  const marcas = cont.closest(".ficha").querySelector(".mis-marcas");
  marcas.innerHTML = `
      <button class="btn acc${m.fav ? " on" : ""}" data-m="fav" aria-pressed="${!!m.fav}" title="Guardar en favoritos">${icono("corazon")}${m.fav ? "Guardado" : "Guardar"}</button>
      <button class="btn acc${m.quiero ? " on" : ""}" data-m="quiero" aria-pressed="${!!m.quiero}">${icono("lugar")}Quiero ir</button>
      <button class="btn acc${m.visto ? " on" : ""}" data-m="visto" aria-pressed="${!!m.visto}">${icono("huellas")}${m.visto ? "Visitado " + (m.fechaVisto || "") : "Estuve aquí"}</button>`;
  cont.innerHTML = `
    <details class="nota"${m.nota ? " open" : ""}><summary>Mi nota${m.nota ? " ✎" : ""}</summary>
      <textarea rows="3" placeholder="Horario, cómo llegar, quién tiene la llave…" aria-label="Mi nota">${esc(m.nota || "")}</textarea></details>
    <div class="herramientas" role="group" aria-label="Herramientas">
      <button class="btn chico plano" data-h="ruta">＋ Mi ruta</button>
      <button class="btn chico plano" data-h="comparar">⇆ Comparar</button>
      ${e.f ? '<button class="btn chico plano" data-h="tarjeta">Tarjeta para redes</button>' : ""}
      <button class="btn chico plano" data-h="imprimir">Imprimir ficha</button>
      <button class="btn chico plano" data-h="diario">＋ Diario</button>
      <button class="btn chico plano" data-h="corregir">Sugerir foto o corrección</button>
    </div>`;
  marcas.onclick = async (ev) => {
    const b = ev.target.closest("[data-m]"); if (!b) return;
    const campo = b.dataset.m;
    try {
      await marcar(e.i, campo, !m[campo]);
      if (campo === "visto" && !m.visto) sello(e);
    } catch (error) {
      console.warn("No se pudo guardar la marca:", error);
      aviso("No se pudo guardar el cambio. Comprueba el almacenamiento disponible en el navegador.", 7000);
    }
  };
  const ta = cont.querySelector("textarea");
  let t, falloAvisado = false;
  ta.oninput = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      try {
        await marcar(e.i, "nota", ta.value.trim());
        falloAvisado = false;
      } catch (error) {
        console.warn("No se pudo guardar la nota:", error);
        if (!falloAvisado) {
          aviso("No se pudo guardar tu nota. Comprueba el almacenamiento disponible en el navegador.", 7000);
          falloAvisado = true;
        }
      }
    }, 500);
  };
  cont.querySelector(".herramientas").onclick = (ev) => {
    const b = ev.target.closest("[data-h]"); if (b) emit("herramienta", { h: b.dataset.h, i });
  };
}

/** Pequeña animación de sello al marcar como visitado. */
function sello(e) {
  const T = estado.datos.tablas, total = [...estado.marcas.values()].filter((m) => m.visto).length;
  const d = document.createElement("div");
  d.className = "sello-animado"; d.setAttribute("role", "status");
  d.innerHTML = `<div class="sello" style="--c:${MARCA ? "var(--a)" : e._col}"><b>${esc(e.m || T.prov[e.p])}</b><span>${new Date().toLocaleDateString("es")}</span></div><p>¡Sello nº ${total}!</p>`;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 1800);
}

// ---------- capa «Mi atlas» ----------
function abrirMiAtlas(pestana = "pasaporte") {
  const { capa, cuerpo, cerrar } = abrirCapa("mi-atlas", "Mi atlas");
  cuerpo.innerHTML = `<div class="subpestanas" role="tablist">
      ${[["pasaporte", ATLAS.niveles ? "Rango y sellos" : "Pasaporte"], ["fav", "★ Favoritos"], ...(ATLAS.niveles ? [["leido", "Leídos"]] : []), ["quiero", "Quiero ir"], ["visto", "Visitados"], ["nota", "Notas"], ["fotos", "Mis fotos"], ["copia", "Copia de seguridad"]]
        .map(([k, t]) => `<button role="tab" data-p="${k}" aria-selected="${k === pestana}">${t}</button>`).join("")}
    </div><div class="texto" id="mi-cont"></div>`;
  const pintar = (p) => {
    cuerpo.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-selected", b.dataset.p === p));
    const c = cuerpo.querySelector("#mi-cont");
    if (p === "pasaporte") pasaporte(c);
    else if (p === "copia") copia(c);
    else lista(c, p, cerrar);
  };
  cuerpo.querySelector(".subpestanas").onclick = (ev) => { const b = ev.target.closest("[data-p]"); if (b) pintar(b.dataset.p); };
  pintar(pestana);
  void capa;
}

/** Índices de elementos con una marca. */
function conMarca(campo) {
  const E = estado.datos.elementos, idx = new Map(E.map((e) => [e.i, e._i])), r = [];
  for (const m of estado.marcas.values()) if (m[campo] && idx.has(m.id)) r.push(idx.get(m.id));
  return r;
}

function lista(c, campo, cerrar) {
  const { elementos: E, tablas: T } = estado.datos;
  const L = conMarca(campo).sort((a, b) => (estado.marcas.get(E[b].i).cambio || 0) - (estado.marcas.get(E[a].i).cambio || 0));
  if (!L.length) { c.innerHTML = `<p class="vacio">Todavía no hay nada aquí. Usa los botones de la ficha de cada ${ATLAS.uno}.</p>`; return; }
  c.innerHTML = `<p><b class="num">${L.length}</b> elementos ·
      <button class="btn chico plano" data-ver>Ver en el mapa</button></p>
    <div class="mini-lista">${L.map((i) => {
      const e = E[i], m = estado.marcas.get(e.i);
      return `<button class="mini-fila" data-i="${i}">${e.f ? `<img loading="lazy" crossorigin="anonymous" src="${urlImagen(e, 120)}" alt="">` : '<span class="sin"></span>'}
        <span><b>${esc(e.n)}</b><small>${esc(lugar(e, T))}${m.fechaVisto ? " · visitado el " + m.fechaVisto : ""}</small>${campo === "nota" ? `<em>${esc(m.nota)}</em>` : ""}</span></button>`;
    }).join("")}</div>`;
  c.querySelector("[data-ver]").onclick = () => { cerrar(); fijar({ mi: campo }); emit("encuadrar"); };
  c.querySelector(".mini-lista").onclick = (ev) => { const b = ev.target.closest("[data-i]"); if (b) { cerrar(); emit("seleccion", { i: +b.dataset.i, origen: "mis" }); } };
}

/** Pasaporte: progreso por comunidad y sellos de los visitados. */
function pasaporte(c) {
  const { elementos: E, tablas: T } = estado.datos;
  const vistos = conMarca("visto");
  const tot = new Map(), vis = new Map();
  for (const e of E) tot.set(e.ca, (tot.get(e.ca) || 0) + 1);
  for (const i of vistos) vis.set(E[i].ca, (vis.get(E[i].ca) || 0) + 1);
  const prov = new Set(vistos.map((i) => E[i].p));
  const hitos = ATLAS.hitos;
  const cas = [...tot.keys()].sort((a, b) => (vis.get(b) || 0) / tot.get(b) - (vis.get(a) || 0) / tot.get(a) || tot.get(b) - tot.get(a));
  c.innerHTML = `${ATLAS.niveles ? rango() : ""}
    <div class="pasaporte-cab">
      <div><b class="num grande">${vistos.length}</b><span>visitados de ${E.length.toLocaleString("es")}</span></div>
      <div><b class="num grande">${prov.size}</b><span>provincias</span></div>
      <div><b class="num grande">${vis.size}</b><span>comunidades</span></div>
    </div>
    <div class="hitos">${hitos.map(([n, t]) => `<span class="hito${vistos.length >= n ? " logrado" : ""}" title="${n} visitados">${vistos.length >= n ? "🏅" : "○"} ${t}</span>`).join("")}</div>
    <h3>Progreso por comunidad</h3>
    ${cas.map((k) => { const v = vis.get(k) || 0, t = tot.get(k); return `<div class="barra"><span>${esc(T.ccaa[k])}</span><div class="pista"><div class="b" style="width:${(100 * v) / t}%"></div></div><span class="num">${v}/${t}</span></div>`; }).join("")}
    <h3>Sellos</h3>
    ${vistos.length ? `<div class="sellos">${vistos.sort((a, b) => (estado.marcas.get(E[a].i).fechaVisto || "").localeCompare(estado.marcas.get(E[b].i).fechaVisto || ""))
      .map((i) => { const e = E[i], m = estado.marcas.get(e.i); return `<div class="sello" style="--c:${MARCA ? "var(--a)" : e._col}" title="${esc(e.n)}"><b>${esc(e.m || T.prov[e.p])}</b><small>${esc(e.n)}</small><span>${m.fechaVisto || ""}</span></div>`; }).join("")}</div>`
      : `<p class="vacio">Marca «Ya lo he visitado» en la ficha de un ${ATLAS.uno} para conseguir su sello.</p>`}`;
}

/** Rango por puntos (leer 1, visitar 3 y los récords de los juegos) y sellos de lectura por categoría. */
function rango() {
  const { elementos: E, tablas: T } = estado.datos, leidos = conMarca("leido"), N = ATLAS.niveles;
  const puntos = leidos.length + conMarca("visto").length * 3 + Object.values(usuario.leer("records", {})).reduce((a, b) => a + (+b || 0), 0);
  const nivel = N.filter((n) => puntos >= n[0]).at(-1), sig = N.find((n) => n[0] > puntos);
  const cats = T.cat.map((t, k) => [t, leidos.filter((i) => E[i].c === k).length, E.filter((e) => e.c === k).length]).filter((x) => x[2]);
  return `<div class="nivel">${icono("trophy")}<div><small>Tu rango</small><b>${esc(nivel[1])}</b><progress max="${sig ? sig[0] - nivel[0] : 1}" value="${sig ? puntos - nivel[0] : 1}"></progress>
      <small class="num">${puntos} ${puntos === 1 ? "punto" : "puntos"}${sig ? ` · faltan ${sig[0] - puntos} para «${esc(sig[1])}»` : ""}</small></div></div>
    <p class="nota-peq">Leer una ficha suma 1 punto, visitar el lugar 3, y los juegos, tu mejor marca.</p>
    <h3>Sellos por categoría</h3><div class="sellos-cat">${cats.map(([t, h, n]) => `<div class="${h === n ? "lleno" : h ? "algo" : ""}">${icono(ATLAS.iconos?.[t])}<b class="num">${h}/${n}</b><small>${esc(t)}</small></div>`).join("")}</div>`;
}

/** Copia de seguridad: exportar e importar todos los datos del usuario. */
function copia(c) {
  c.innerHTML = `<p>La copia contiene favoritos,${ATLAS.niveles ? " lecturas, votos," : ""} marcas de «quiero ir», visitas, notas, rutas propias, diario y fotos personales. Todo se guarda en este dispositivo; el archivo descargado permite trasladarlo a otro navegador o recuperarlo si borras sus datos.</p>
    <p><button class="btn" data-exp>Descargar copia completa</button></p>
    <h3>Restaurar una copia</h3>
    <p><input type="file" accept=".json,application/json" aria-label="Seleccionar fichero de copia"></p>
    <p class="estado-copia" aria-live="polite">Selecciona un archivo para comprobar su contenido. Por defecto se unirán los datos; no se borrará lo que ya tienes.</p>
    <p><label><input type="radio" name="modo" value="unir" checked> Unir con los datos actuales</label><br>
       <label><input type="radio" name="modo" value="reemplazar"> Reemplazar todos los datos actuales</label></p>
    <p><button class="btn" data-imp disabled>Restaurar copia</button></p>`;
  const estado = c.querySelector(".estado-copia"), inp = c.querySelector("input[type=file]"), b = c.querySelector("[data-imp]");
  let copiaSeleccionada = null;
  c.querySelector("[data-exp]").onclick = async (ev) => {
    const boton = ev.currentTarget; boton.disabled = true;
    try {
      const d = await exportarTodo();
      descargar(new Blob([JSON.stringify(d)], { type: "application/json" }), `${ATLAS.fichero}_copia_${d.fecha.slice(0, 10)}.json`);
      estado.textContent = `Copia descargada. Fecha: ${new Date(d.fecha).toLocaleString("es-ES")}.`;
    } catch (e) { console.warn(e); estado.textContent = "No se pudo crear la copia: " + e.message; aviso("No se pudo crear la copia", 6000); }
    finally { boton.disabled = false; }
  };
  inp.onchange = async () => {
    copiaSeleccionada = null; b.disabled = true;
    if (!inp.files[0]) { estado.textContent = "No hay ningún archivo seleccionado."; return; }
    try {
      const d = JSON.parse(await inp.files[0].text()), datos = d.almacenes || d, viejo = cuadernoDeCopia(d);
      if (viejo) {
        copiaSeleccionada = { viejo }; b.disabled = false;
        const n = ["fav", "leido", "visto", "nota", "voto"].reduce((s, k) => s + Object.keys(viejo[k] || {}).length, 0);
        estado.textContent = `Copia del cuaderno anterior reconocida · ${n} registros personales${d.creado ? " · creada el " + new Date(d.creado).toLocaleString("es-ES") : ""}.`;
        return;
      }
      if (d.app !== ATLAS.copia || (d.formato && d.formato !== ATLAS.copia + "-backup") || (d.version && ![1,2].includes(d.version))) throw new Error("La copia no corresponde a este Atlas o tiene una versión incompatible.");
      for (const a of ALMACENES) if (!Array.isArray(datos[a])) throw new Error(`La copia está incompleta: falta «${a}».`);
      copiaSeleccionada = d; b.disabled = false;
      const resumen = ALMACENES.map(a => `${datos[a].length} ${a}`).join(" · ");
      estado.textContent = `Copia reconocida · ${d.fecha ? new Date(d.fecha).toLocaleString("es-ES") : "formato antiguo"} · ${resumen}. El contenido se validará íntegramente antes de restaurar.`;
    } catch (e) { estado.textContent = "No se puede utilizar este archivo: " + e.message; }
  };
  b.onclick = async () => {
    if (!copiaSeleccionada) return;
    const modo = c.querySelector("input[name=modo]:checked").value;
    if (modo === "reemplazar") {
      if (!confirm("Vas a sustituir todos los datos personales actuales. Antes se descargará una copia de seguridad del estado actual. ¿Continuar?")) return;
      try {
        const previa = await exportarTodo();
        descargar(new Blob([JSON.stringify(previa)], { type: "application/json" }), `${ATLAS.fichero}_antes-de-restaurar_${previa.fecha.slice(0, 10)}.json`);
      } catch (e) { estado.textContent = "No se ha podido crear la copia preventiva. No se ha modificado ningún dato: " + e.message; return; }
    }
    b.disabled = true;
    try {
      if (copiaSeleccionada.viejo) {
        const n = await importarCuaderno(copiaSeleccionada.viejo, modo);
        estado.textContent = `Restauración completada: ${n} fichas con marcas.`; aviso("Copia restaurada"); return;
      }
      const n = await importarTodo(copiaSeleccionada, modo);
      estado.textContent = `Restauración completada: ${n.marcas} marcas, ${n.rutas} rutas, ${n.diario} entradas de diario y ${n.fotos} fotos.`;
      aviso("Copia restaurada");
    } catch (e) { estado.textContent = "No se ha podido restaurar: " + e.message; }
    finally { b.disabled = false; }
  };
}
