// Portada, listado, rutas, línea del tiempo, cuaderno y noche de historias.
import { CATS, VERS, EPOCAS, casos, rutas, porId, cuaderno, guardar, importar, exportarCuaderno, filtro, filtrar, nFiltros, casoDelDia, esc, ic, ver, foto, propia, fila, mini, km, num, barajar, aviso } from "./datos.js";
import { trazar, posicion } from "./mapa.js";
import { leer, callar } from "./ficha.js";

export function portada(r) {
  const d = casoDelDia(), n = {}; casos.forEach((c) => { n[c.c] = (n[c.c] || 0) + 1; });
  const abiertos = casos.filter((c) => c.v === "abi").length;
  r.innerHTML = `<div class="portada-v">
  <a class="dia" href="#/caso/${d.id}"><img data-f="${propia(d)}" src="${esc(foto(d.i[0], 500))}" alt=""><span class="velo"></span><span class="t"><small class="mono">EXPEDIENTE DEL DÍA</small><b>${esc(d.t)}</b><i>${esc(d.H)}</i></span></a>
  <div class="cifras"><div><b class="mono">${casos.length}</b>casos</div><div><b class="mono">${abiertos}</b>sin resolver</div><div><b class="mono">${Object.keys(cuaderno.leido).filter((i) => porId.has(i)).length}</b>leídos por ti</div></div>
  <div class="atajos"><a href="#/noche">${ic("moon-star")}<b>Noche de historias</b><small>Cinco relatos en voz alta</small></a><a href="#/jugar">${ic("dices")}<b>Ponte a prueba</b><small>Tres juegos</small></a></div>
  <h2>Elige tu misterio</h2>
  <div class="cats">${Object.entries(CATS).map(([k, [t, i]]) => `<button type="button" data-cat="${k}">${ic(i)}<span>${t}</span><i class="mono">${n[k] || 0}</i></button>`).join("")}</div>
  <h2>Cómo leer el mapa</h2><p class="pie">El color de cada punto dice cuánto se sabe. Toca uno para ver solo esos casos.</p>
  <div class="leyenda">${Object.entries(VERS).map(([k, [t, cl, d2]]) => `<button type="button" data-ver="${k}"><span class="ver ${cl}">${t}</span><small>${d2}</small></button>`).join("")}</div>
  <details class="acerca"><summary>Sobre este atlas</summary>
  <p>Cada ficha separa lo que se cuenta de lo que se sabe. Los textos son propios y se han contrastado con los artículos y documentos enlazados. Si una cifra no aparece en el artículo de Wikipedia enlazado, la ficha lo avisa.</p>
  <p>La colección crece por tandas y no está cerrada. Se han dejado fuera los crímenes recientes con víctimas a las que este formato haría daño.</p>
  <p>Imágenes de Wikimedia Commons, con autor y licencia en cada una. Mapas del Instituto Geográfico Nacional (CC BY 4.0) y de OpenStreetMap. Iconos de Lucide.</p>
  <p>Tus notas, sellos y puntuaciones se quedan en este dispositivo.</p></details>
  <a class="btn ancho" href="#/acerca">${ic("info")}Acerca de y contacto</a></div>`;
}

/** «Acerca de»: autor, contacto y qué es el atlas. */
const AUTOR = "Nacho Sanz", CORREO = "nachosanzaguirre@gmail.com";
export function acerca(r) {
  const precision = { e: casos.filter(c => c.pr === "e").length, m: casos.filter(c => c.pr === "m").length, z: casos.filter(c => c.pr !== "e" && c.pr !== "m").length };
  r.innerHTML = `<a class="volver" href="#/">${ic("chevron-left")}Inicio</a><h1>Acerca de</h1>
  <section class="autor"><img src="/icons/misterio.svg" width="320" height="240" alt="Una persona con un farol camina de noche hacia un castillo en ruinas">
  <div><h2>${esc(AUTOR)}</h2><p>Autor del Atlas del misterio en España</p>
  <a class="btn" href="mailto:${CORREO}?subject=${encodeURIComponent("Atlas del misterio")}">Escribir un correo</a>
  <p class="correo"><a href="mailto:${CORREO}">${CORREO}</a></p></div></section>
  <p>El atlas reúne <b class="mono">${casos.length}</b> casos de toda España. Cada ficha separa lo que se cuenta de lo que se sabe.</p>
  <p>¿Has visto un error o conoces un caso que falta? Escribe al correo de arriba y, si puedes, añade la fuente.</p>
  <h2>Precisión geográfica</h2><p>Las ubicaciones tienen distintos grados de precisión: <b class="mono">${precision.e}</b> exactas o casi exactas, <b class="mono">${precision.m}</b> aproximadas dentro del municipio y <b class="mono">${precision.z}</b> orientativas de una zona más amplia. En el mapa, el borde continuo indica ubicación exacta o casi exacta, el discontinuo aproximación municipal y el punteado una zona orientativa. La ficha de cada caso ofrece la explicación correspondiente. Un marcador no debe interpretarse como confirmación del punto exacto del suceso.</p>
  <h2>Cómo valorar las fuentes</h2>
  <p>Este atlas distingue entre la existencia de un relato y la demostración del fenómeno que describe. Un testimonio puede estar documentado como testimonio sin demostrar su interpretación; una leyenda puede estar bien documentada como tradición sin probar que ocurriera literalmente.</p>
  <p>En las fichas se muestran avisos editoriales cuando una entrada está pendiente de cotejo con el documento original, cuando solo se ha localizado una fuente, cuando faltan referencias independientes para ciertos datos o cuando las referencias encontradas son principalmente divulgativas.</p>
  <p>La cantidad de enlaces no constituye una puntuación de fiabilidad: varias páginas pueden repetir una misma fuente. Para valorar una afirmación hay que comprobar quién la formula, cuándo, con qué documentos, si las fuentes son independientes y qué parte concreta respalda cada una.</p>
  <p>Las categorías «Documentado», «Explicado», «Leyenda», «Cuestión de fe», «En disputa», «Sin resolver» y «Fraude o mito falso» son el dictamen editorial general del caso; no sustituyen la lectura de las pruebas ni implican que todos sus detalles tengan el mismo grado de certeza.</p>
  <p class="pie">La ilustración es original y está hecha para este atlas. Las fotos son de Wikimedia Commons, con su autor y su licencia en cada ficha.</p>`;
}

let tope = 40;
export function listado(r, mantener) {
  if (!mantener) tope = 40;
  const l = filtrar(), nf = nFiltros();
  r.innerHTML = `<h1>${nf || filtro.q ? `${l.length} ${l.length === 1 ? "caso" : "casos"}` : "Todos los casos"}</h1>
  <div class="chips-activos">${[...filtro.c].map((k) => `<button type="button" class="chip" data-quita="c:${k}">${CATS[k][0]}${ic("x")}</button>`).join("")}${[...filtro.v].map((k) => `<button type="button" class="chip" data-quita="v:${k}">${VERS[k][0]}${ic("x")}</button>`).join("")}${nf || filtro.q ? `<button type="button" class="chip" data-quita="todo">Quitar filtros</button>` : ""}</div>
  ${l.length ? `<div class="rejilla">${l.slice(0, tope).map((c) => `<a class="tarjeta" href="#/caso/${c.id}">${mini(c)}<span class="txt">${ver(c.v)}<b>${esc(c.t)}</b><small>${esc(c.m)} · <span class="mono">${esc(c.f)}</span></small></span>${cuaderno.fav[c.id] ? ic("heart", "fav") : ""}</a>`).join("")}</div>` : `<p class="cargando">Nada con esos filtros. Quita alguno o prueba con otra palabra.</p>`}
  ${l.length > tope ? `<button type="button" class="btn ancho" data-mas>Ver más (${l.length - tope})</button>` : ""}`;
  const m = r.querySelector("[data-mas]"); if (m) m.onclick = () => { tope += 40; const y = r.parentElement.scrollTop; listado(r, true); r.parentElement.scrollTop = y; };
}

/* ---- Rutas ---- */
const largo = (p) => p.reduce((s, c, i) => s + (i ? km(p[i - 1], c) : 0), 0);
/** Google Maps admite hasta 11 puntos por tramo: origen, 9 intermedios y destino. */
const enMaps = (p) => "https://www.google.com/maps/dir/?api=1&origin=" + p[0].lat + "," + p[0].lon + "&destination=" + p[p.length-1].lat + "," + p[p.length-1].lon + (p.length > 2 ? "&waypoints=" + p.slice(1,-1).map(c => c.lat + "," + c.lon).join("%7C") : "");
const tramos = (p, max = 11) => { const r = []; for (let i=0; i<p.length-1; i+=max-1) r.push(p.slice(i,i+max)); return r; };
function gpx(x,p) {
  const e = s => esc(s).replace(/&#39;/g,"&apos;");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Atlas del misterio" xmlns="http://www.topografix.com/GPX/1/1"><rte><name>' + e(x.t) + "</name>" + p.map(c => '<rtept lat="' + c.lat + '" lon="' + c.lon + '"><name>' + e(c.t) + "</name><desc>" + e(c.l || c.m || "") + "</desc></rtept>").join("") + "</rte></gpx>";
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([xml],{type:"application/gpx+xml"})); a.download=x.id.replace(/[^\p{L}\d]+/gu,"-")+".gpx"; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
let modoR = "todas";
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function listaRutas(r) {
  const tarjeta = (x) => { const p = x.p.map((i) => porId.get(i)), h = x.p.filter((i) => cuaderno.visto[i]).length, f = p.find((c) => c.i.length);
    return `<a class="ruta" href="#/ruta/${x.id}">${f ? `<img data-f src="${propia(f)}" alt="" loading="lazy">` : ""}<span class="velo"></span><span class="t"><b>${ic(x.ic)}${esc(x.t)}</b><small class="mono">${p.length} paradas · ${x.dias}${h ? ` · ${h} hechas` : ""}</small></span></a>`; };
  // Las rutas con «u» se recorren dentro de una ciudad
  const ciudades = [...new Set(rutas.map((x) => x.u).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const cuerpo = () => modoR === "ciudad"
    ? `<div class="chips salto-ciudad">${ciudades.map((u) => `<button type="button" class="chip" data-ciudad="${esc(norm(u))}">${esc(u)}</button>`).join("")}</div>${ciudades.map((u) => `<section id="ciudad-${esc(norm(u).replace(/ /g, "-"))}"><h2>${esc(u)}</h2>${rutas.filter((x) => x.u === u).map(tarjeta).join("")}</section>`).join("")}`
    : rutas.filter((x) => modoR === "todas" || !x.u).map(tarjeta).join("");
  r.innerHTML = `<h1>Rutas</h1><p class="pie">Recorridos preparados para hacerlos de verdad o desde el sofá.</p>
  <button type="button" class="btn ancho" id="mi-ruta">${ic("wand-sparkles")}Crear una ruta con mis casos guardados</button>
  <div class="chips modo-rutas" role="group" aria-label="Tipo de ruta">${[["todas", `Todas (${rutas.length})`], ["ciudad", `Por ciudades (${ciudades.length})`], ["viaje", "De viaje"]].map(([k, n]) => `<button type="button" class="chip${modoR === k ? " on" : ""}" data-modo="${k}" aria-pressed="${modoR === k}">${n}</button>`).join("")}</div>
  <div id="lista-rutas">${cuerpo()}</div>`;
  r.querySelector("#mi-ruta").onclick = () => { if (Object.keys(cuaderno.fav).filter((i) => porId.has(i)).length < 2) aviso("Guarda al menos dos casos con el corazón y vuelve."); else location.hash = "#/ruta/mia"; };
  r.querySelector(".modo-rutas").onclick = (e) => { const m = e.target.closest("[data-modo]"); if (m) { modoR = m.dataset.modo; listaRutas(r); } };
  r.querySelector("#lista-rutas").onclick = (e) => { const c = e.target.closest("[data-ciudad]"); if (c) document.getElementById(`ciudad-${c.dataset.ciudad.replace(/ /g, "-")}`)?.scrollIntoView({ behavior: "smooth" }); };
}
function rutaMia() {
  // Orden por vecino más próximo, empezando por el caso situado más al oeste
  let q = Object.keys(cuaderno.fav).map((i) => porId.get(i)).filter(Boolean).sort((a, b) => a.lon - b.lon); const p = [q.shift()];
  while (q.length) { q.sort((a, b) => km(p.at(-1), a) - km(p.at(-1), b)); p.push(q.shift()); }
  return { id: "mia", t: "Mi ruta", ic: "heart", dias: "a tu ritmo", d: "Tus casos guardados, ordenados por cercanía.", p: p.map((c) => c.id) };
}
export function ruta(r, id) {
  const x = id === "mia" ? rutaMia() : rutas.find((o) => o.id === id);
  if (!x || !x.p.length) { location.replace("#/rutas"); return; }
  const p = x.p.map((i) => porId.get(i));
  if (p.length < 2) { location.replace("#/rutas"); return; }
  r.innerHTML = `<a class="volver" href="#/rutas">${ic("chevron-left")}Rutas</a><h1>${esc(x.t)}</h1><p class="gancho">${esc(x.d)}</p>
  <div class="cifras"><div><b class="mono">${p.length}</b>paradas</div><div><b class="mono">${num(largo(p))}</b>km en línea recta</div><div><b class="mono">${x.dias}</b>orientativo</div></div>
  <div class="acciones"><button type="button" class="acc" data-ver-ruta>${ic("map")}<span>Ver en el mapa</span></button>${tramos(p).map((t,i) => '<a class="acc" href="' + enMaps(t) + '" target="_blank" rel="noopener">' + ic("navigation") + "<span>" + (tramos(p).length>1 ? "Google Maps · tramo " + (i+1) + "/" + tramos(p).length : "Abrir en Google Maps") + "</span></a>").join("")}<button type="button" class="acc" data-gpx>${ic("download")}<span>Descargar GPX</span></button></div>
  <ol class="paradas">${p.map((c, i) => `<li><i class="mono">${i + 1}</i>${fila(c, i ? ` · <span class="mono">+${num(km(p[i - 1], c))} km</span>` : "")}<label class="hecho"><input type="checkbox" data-visto="${c.id}"${cuaderno.visto[c.id] ? " checked" : ""}> Estuve aquí</label></li>`).join("")}</ol>
  <p class="pie">Antes de salir, comprueba horarios y accesos. Varias paradas son ruinas o fincas privadas y se ven solo desde fuera.</p>`;
  const ver2 = () => trazar({ l: [{ p: p.map((c) => [c.lat, c.lon]), n: x.t, c: "ambar" }], m: p.map((c) => [c.lat, c.lon, c.t, c.id]) }, true);
  ver2();
  r.querySelector("[data-gpx]").onclick = () => gpx(x,p);
  r.querySelector("[data-ver-ruta]").onclick = () => { ver2(); document.dispatchEvent(new CustomEvent("hoja", { detail: "baja" })); };
  r.onchange = (e) => { const i = e.target.dataset.visto; if (!i) return; if (e.target.checked) cuaderno.visto[i] = Date.now(); else delete cuaderno.visto[i]; guardar(); };
}

/* ---- Tiempo ---- */
export function tiempo(r) {
  const l = filtrar(), g = EPOCAS.map(([t, a, b]) => [t, l.filter((c) => c.y >= a && c.y < b).sort((x, y) => x.y - y.y)]), mx = Math.max(1, ...g.map((x) => x[1].length));
  r.innerHTML = `<h1>Línea del tiempo</h1><p class="pie">La fecha es la del hecho o, en las leyendas, la época en que se sitúan. Respeta los filtros activos.</p>
  <div class="histo">${g.map(([t, c], i) => `<button type="button" data-ep="${i}" title="${t}: ${c.length} casos"><i style="height:${Math.round(4 + 76 * c.length / mx)}px"></i><b class="mono">${c.length}</b><small>${t.replace("Siglos ", "").replace("Siglo ", "")}</small></button>`).join("")}</div>
  ${g.map(([t, c], i) => c.length ? `<section class="epoca" id="ep-${i}"><h2>${t}</h2>${c.map((o) => `<div class="hito"><span class="mono">${esc(o.f)}</span>${fila(o)}</div>`).join("")}</section>` : "").join("")}`;
  r.querySelector(".histo").onclick = (e) => { const b = e.target.closest("[data-ep]"); if (b) document.getElementById(`ep-${b.dataset.ep}`)?.scrollIntoView({ behavior: "smooth" }); };
}

/* ---- Cuaderno ---- */
const NIVELES = [[0, "Curioso"], [10, "Aprendiz de investigador"], [30, "Buscador de rarezas"], [75, "Investigador de campo"], [150, "Archivero de lo oculto"], [260, "Maestro del misterio"]];
export function cuadernoV(r) {
  const de = (k) => Object.keys(cuaderno[k]).filter((i) => porId.has(i)).map((i) => porId.get(i)), leidos = de("leido"), vistos = de("visto"), favs = de("fav");
  const puntos = leidos.length + vistos.length * 3 + Object.values(cuaderno.puntos).reduce((a, b) => a + (+b || 0), 0), nivel = NIVELES.filter((n) => puntos >= n[0]).at(-1), sig = NIVELES.find((n) => n[0] > puntos);
  const cat = Object.entries(CATS).map(([k, [t, i]]) => { const n = casos.filter((c) => c.c === k).length, h = leidos.filter((c) => c.c === k).length; return [t, i, h, n]; });
  r.innerHTML = `<h1>Cuaderno de campo</h1>
  <div class="nivel">${ic("trophy")}<div><small>Tu rango</small><b>${nivel[1]}</b><progress max="${sig ? sig[0] - nivel[0] : 1}" value="${sig ? puntos - nivel[0] : 1}"></progress><small class="mono">${puntos} ${puntos === 1 ? "punto" : "puntos"}${sig ? ` · faltan ${sig[0] - puntos} para «${sig[1]}»` : ""}</small></div></div>
  <p class="pie">Leer un caso suma 1 punto, visitarlo 3, y los juegos, tu mejor marca.</p>
  <h2>Sellos por categoría</h2><div class="sellos">${cat.map(([t, i, h, n]) => `<div class="${h === n ? "lleno" : h ? "algo" : ""}">${ic(i)}<b class="mono">${h}/${n}</b><small>${t}</small></div>`).join("")}</div>
  <h2>Guardados <span class="mono">${favs.length}</span></h2>${favs.map((c) => fila(c)).join("") || `<p class="pie">Toca el corazón de una ficha para guardarla aquí.</p>`}
  <h2>Lugares visitados <span class="mono">${vistos.length}</span></h2>${vistos.map((c) => fila(c)).join("") || `<p class="pie">Marca «Estuve aquí» cuando pises el sitio.</p>`}
  ${de("nota").length ? `<h2>Mis notas</h2>${de("nota").map((c) => `${fila(c)}<blockquote>${esc(cuaderno.nota[c.id])}</blockquote>`).join("")}` : ""}
  <h2>Copia de seguridad</h2>
  <p class="pie">La copia incluye favoritos, lecturas, visitas, notas, puntuaciones y preferencias. Se guarda en un archivo de tu dispositivo; no se envía a ningún servidor.</p>
  <div class="acciones"><button type="button" class="acc" id="exp"><span>Descargar copia completa</span></button><label class="acc"><span>Seleccionar copia para restaurar<input type="file" id="imp" accept=".json,application/json" hidden></span></label></div>
  <p id="copia-info" class="pie" aria-live="polite">La restauración une los datos de la copia con los que ya existen. No borra el cuaderno actual.</p>
  <div class="acciones"><button type="button" class="acc" id="unir" disabled>Unir copia</button><button type="button" class="acc" id="reemplazar" disabled>Reemplazar cuaderno</button></div>`;
  const descarga = (obj, nombre) => { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  let archivo = null;
  r.querySelector("#exp").onclick = () => { descarga(exportarCuaderno(), "atlas-misterio-copia-" + new Date().toISOString().slice(0,10) + ".json"); aviso("Copia descargada"); };
  const inp = r.querySelector("#imp"), info = r.querySelector("#copia-info"), unir = r.querySelector("#unir"), reemplazar = r.querySelector("#reemplazar");
  inp.onchange = async () => {
    archivo = null; unir.disabled = reemplazar.disabled = true;
    if (!inp.files[0]) return;
    try {
      const texto = await inp.files[0].text(), d = JSON.parse(texto);
      if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("No es un JSON de copia válido.");
      if (d.formato === "atlas-cuaderno" && (d.atlas !== "atlas-misterio" || d.version !== 1)) throw new Error("La copia no pertenece a este Atlas o tiene una versión incompatible.");
      const datos = d.formato === "atlas-cuaderno" ? d.datos : d;
      if (!datos || typeof datos !== "object" || !["fav","leido","visto","nota","voto","puntos"].some(k => datos[k] && typeof datos[k] === "object" && !Array.isArray(datos[k]))) throw new Error("El archivo no contiene datos de cuaderno reconocibles.");
      archivo = texto; unir.disabled = reemplazar.disabled = false;
      const n = ["fav","leido","visto","nota","voto","puntos"].reduce((a,k)=>a+Object.keys(datos[k]||{}).length,0);
      info.textContent = "Copia válida · " + n + " registros personales detectados" + (d.creado ? " · creada " + new Date(d.creado).toLocaleString("es-ES") : " · formato antiguo");
    } catch (e) { info.textContent = "No se puede restaurar: " + e.message; }
  };
  unir.onclick = () => restaurar("unir");
  reemplazar.onclick = () => restaurar("reemplazar");
  function restaurar(modo) {
    if (!archivo) return;
    if (modo === "reemplazar") {
      if (!confirm("Vas a sustituir todos los datos personales actuales. Se descargará automáticamente una copia del estado actual antes de continuar. ¿Quieres seguir?")) return;
      try { descarga(exportarCuaderno(), "atlas-misterio-antes-de-restaurar-" + new Date().toISOString().slice(0,10) + ".json"); }
      catch (e) { info.textContent = "No se pudo crear la copia preventiva; no se ha modificado el cuaderno. " + e.message; return; }
    }
    try {
      const resumen = importar(archivo, modo);
      info.textContent = (modo === "unir" ? "Copia unida. " : "Cuaderno reemplazado. ") + resumen.favoritos + " favoritos · " + resumen.leidos + " lecturas · " + resumen.visitados + " visitas · " + resumen.notas + " notas.";
      aviso("Cuaderno restaurado"); cuadernoV(r);
    } catch (e) { info.textContent = "No se ha podido restaurar: " + e.message; }
  }
}

/* ---- Cerca de mí ---- */
export async function cerca(r) {
  r.innerHTML = `<h1>Cerca de mí</h1><p class="cargando">Buscando tu posición…</p>`;
  const p = await posicion(); if (location.hash !== "#/cerca") return;
  if (!p) { r.innerHTML = `<h1>Cerca de mí</h1><p class="pie">Sin tu ubicación no podemos ordenar los casos. Puedes buscar tu pueblo o tu provincia arriba.</p>`; return; }
  const l = casos.map((c) => [km(p, c), c]).sort((a, b) => a[0] - b[0]).slice(0, 20);
  r.innerHTML = `<h1>Cerca de mí</h1><p class="pie">Distancias en línea recta. Tu posición no sale del dispositivo.</p>${l.map(([d, c]) => fila(c, ` · <span class="mono">${num(d)} km</span>`)).join("")}`;
}

/* ---- Noche de historias ---- */
export function noche(r) {
  const l = barajar(casos.filter((c) => !c.s && ["leyendas", "criaturas", "casas", "brujeria", "tesoros"].includes(c.c))).slice(0, 5); let n = 0;
  document.body.classList.add("de-noche");
  const pon = (voz) => {
    callar(); const c = l[n];
    r.innerHTML = `<div class="noche">${c.i[0] ? `<img data-f="${propia(c)}" src="${esc(foto(c.i[0], 960))}" alt="">` : ""}<div class="n-txt"><small class="mono">HISTORIA ${n + 1} DE ${l.length} · ${esc(c.p)}</small><h1>${esc(c.t)}</h1><p class="gancho">${esc(c.H)}</p><p>${esc(c.C)}</p><details><summary>¿Y qué hay de cierto?</summary><p>${esc(c.S)}</p><a href="#/caso/${c.id}">Abrir el expediente</a></details>
    <div class="acciones"><button type="button" class="acc${voz ? " on" : ""}" data-v>${ic(voz ? "pause" : "volume-2")}<span>${voz ? "Parar" : "Escuchar"}</span></button><button type="button" class="acc" data-s>${ic(n < l.length - 1 ? "chevron-right" : "shuffle")}<span>${n < l.length - 1 ? "Siguiente" : "Otras cinco"}</span></button><a class="acc" href="#/">${ic("x")}<span>Salir</span></a></div></div></div>`;
    const sig = () => { if (n < l.length - 1) { n++; pon(true); } else noche(r); };
    r.querySelector("[data-s]").onclick = () => { if (n < l.length - 1) { n++; pon(voz); } else noche(r); };
    r.querySelector("[data-v]").onclick = () => pon(!voz);
    if (voz) leer([c.t + ".", c.H, c.C], () => { if (location.hash === "#/noche" && n < l.length - 1) setTimeout(() => { if (location.hash === "#/noche") sig(); }, 1500); });
  };
  pon(false);
}
