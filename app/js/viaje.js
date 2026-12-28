// Modo viaje (GPS, brújula y aviso de cercanía con la app en primer plano) y descarga de una provincia
// para usarla sin conexión (datos y fotos pequeñas; teselas del IGN solo si CONFIG lo permite).
/* global L */
import { estado, emit, on } from "./store.js";
import { esc, urlImagen } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { mapa, URL_TESELA_IGN } from "./mapa.js";
import { usuario } from "./usuario.js";
import { cercanos, distTxt, cardinal } from "./cerca.js";
import { CONFIG } from "./config.js";
import { leer } from "./accesibilidad.js";
import { ATLAS } from "../atlas/atlas.js";

const CACHE = "atlas-provincia";
let v = null;   // estado del modo viaje

export function iniciarViaje() {
  on("accion", (a) => { if (a === "viaje") empezar(); else if (a === "sin-conexion") abrirDescarga(); });
}

// ---------- modo viaje ----------
async function empezar() {
  if (!navigator.geolocation) { aviso("Este navegador no da la ubicación"); return; }
  parar();
  const o = { radio: usuario.leer("viajeRadio", 1), voz: usuario.leer("viajeVoz", false) };
  v = { pos: null, rumbo: null, avisados: new Set(usuario.leer("viajeAvisados", [])), o, marca: null, wake: null, watch: null };
  const d = document.createElement("div");
  d.id = "viaje"; d.setAttribute("role", "region"); d.setAttribute("aria-label", "Modo viaje");
  d.innerHTML = `<div class="viaje-cab"><b>🧭 Modo viaje</b><span class="num" data-v="estado">Buscando tu posición…</span>
      <button class="btn chico plano" data-a="ajustes" aria-label="Ajustes del modo viaje">⚙</button><button class="btn chico plano" data-a="salir" aria-label="Salir del modo viaje">✕</button></div>
    <div class="viaje-aj" hidden>
      <label>Avisar a <select data-k="radio"><option value="0.3">300 m</option><option value="1">1 km</option><option value="3">3 km</option><option value="10">10 km</option></select></label>
      <label class="nota-peq"><input type="checkbox" data-k="voz"> Avisar también en voz alta</label>
      <button class="btn chico plano" data-a="brujula">Activar brújula</button></div>
    <ol class="viaje-lista" aria-live="polite"></ol>
    <p class="nota-peq">Los avisos solo funcionan con la aplicación abierta y en pantalla.</p>`;
  document.body.appendChild(d);
  d.querySelector('[data-k="radio"]').value = String(o.radio);
  d.querySelector('[data-k="voz"]').checked = o.voz;
  d.onchange = (ev) => {
    const k = ev.target.dataset.k;
    if (k === "radio") { o.radio = +ev.target.value; usuario.guardar("viajeRadio", o.radio); pintar(); }
    if (k === "voz") { o.voz = ev.target.checked; usuario.guardar("viajeVoz", o.voz); }
  };
  d.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a, li = ev.target.closest("[data-i]");
    if (a === "salir") parar();
    else if (a === "ajustes") d.querySelector(".viaje-aj").hidden = !d.querySelector(".viaje-aj").hidden;
    else if (a === "brujula") activarBrujula();
    else if (li) emit("seleccion", { i: +li.dataset.i, origen: "viaje" });
  };
  document.body.classList.add("en-viaje");
  navigator.wakeLock?.request("screen").then((w) => { if (v) v.wake = w; }).catch(() => {});
  activarBrujula(true);
  v.watch = navigator.geolocation.watchPosition((p) => {
    if (!v) return;
    const primera = !v.pos;
    v.pos = { la: p.coords.latitude, lo: p.coords.longitude, prec: p.coords.accuracy };
    if (p.coords.heading !== null && !isNaN(p.coords.heading) && p.coords.speed > 1) v.rumbo = p.coords.heading;   // en marcha, el rumbo del GPS
    if (!v.marca) v.marca = L.circleMarker([v.pos.la, v.pos.lo], { radius: 8, color: "#fff", weight: 3, fillColor: "#0ea5e9", fillOpacity: 1 }).addTo(mapa);
    else v.marca.setLatLng([v.pos.la, v.pos.lo]);
    if (primera) mapa.setView([v.pos.la, v.pos.lo], 12);
    pintar(); comprobarAvisos();
  }, (e) => { const s = document.querySelector('#viaje [data-v="estado"]'); if (s) s.textContent = e.code === 1 ? "Sin permiso de ubicación" : "Sin señal GPS"; },
  { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}

/** Brújula. Android y escritorio dan la orientación sin pedir nada; iPhone (y Chrome reciente, que también
 *  expone requestPermission) necesita un toque en «Activar brújula» para pedir permiso. */
function activarBrujula(silencioso) {
  if (!v) return;
  if (!v.quitarBrujula) {
    const f = (ev) => {
      if (!v) return;
      const g = ev.webkitCompassHeading ?? (ev.absolute && ev.alpha !== null && ev.alpha !== undefined ? 360 - ev.alpha : null);
      if (g !== null && g !== undefined) { v.rumbo = g; pintarFlechas(); }
    };
    window.addEventListener("deviceorientationabsolute", f);
    window.addEventListener("deviceorientation", f);
    v.quitarBrujula = () => { window.removeEventListener("deviceorientationabsolute", f); window.removeEventListener("deviceorientation", f); };
  }
  const D = window.DeviceOrientationEvent;
  if (!silencioso && typeof D?.requestPermission === "function")
    D.requestPermission().then((r) => aviso(r === "granted" ? "Brújula activada" : "Sin permiso para la brújula")).catch(() => aviso("Este dispositivo no tiene brújula"));
}

function pintar() {
  if (!v?.pos) return;
  const E = estado.datos.elementos;
  const lista = cercanos(v.pos.la, v.pos.lo, 6);
  document.querySelector('#viaje [data-v="estado"]').textContent = `± ${Math.round(v.pos.prec)} m`;
  document.querySelector("#viaje .viaje-lista").innerHTML = lista.map((x) => `<li data-i="${x.i}" data-g="${x.g}" class="${x.d <= v.o.radio ? "dentro" : ""}">
    <svg class="flecha-v" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l6 18-6-4-6 4z" fill="currentColor"/></svg>
    <span class="n">${esc(E[x.i].n)}</span><span class="num">${distTxt(x.d)} ${cardinal(x.g)}</span></li>`).join("");
  pintarFlechas();
}

/** Gira las flechas: con brújula, relativas a hacia dónde miras; sin ella, respecto al norte. */
function pintarFlechas() {
  for (const li of document.querySelectorAll("#viaje [data-g]")) {
    const g = +li.dataset.g - (v?.rumbo ?? 0);
    li.querySelector(".flecha-v").style.transform = `rotate(${g.toFixed(0)}deg)`;
  }
  const c = document.querySelector("#viaje .viaje-cab b");
  if (c) c.title = v?.rumbo === null ? "Flechas respecto al norte" : "Flechas respecto a hacia dónde miras";
}

function comprobarAvisos() {
  const E = estado.datos.elementos;
  for (const x of cercanos(v.pos.la, v.pos.lo, 3)) {
    if (x.d > v.o.radio || v.avisados.has(E[x.i].i)) continue;
    v.avisados.add(E[x.i].i);
    usuario.guardar("viajeAvisados", [...v.avisados].slice(-300));
    const txt = `${E[x.i].n}, a ${distTxt(x.d)} hacia el ${cardinal(x.g)}`;
    aviso("📍 Cerca: " + txt);
    navigator.vibrate?.([200, 100, 200]);
    if (v.o.voz) leer("Cerca de aquí: " + txt);
    if (document.visibilityState === "visible" && "Notification" in window && Notification.permission === "granted")
      new Notification(ATLAS.nombre, { body: txt, tag: E[x.i].i });
    break;   // un aviso cada vez
  }
}

export function parar() {
  if (!v) return;
  if (v.watch !== null) navigator.geolocation.clearWatch(v.watch);
  v.quitarBrujula?.(); v.wake?.release?.();
  if (v.marca) mapa.removeLayer(v.marca);
  document.getElementById("viaje")?.remove();
  document.body.classList.remove("en-viaje");
  v = null;
}

// ---------- descarga de una provincia ----------
const ZMAX = 12, MAX_TESELAS = 2500, KB_FOTO = 18, KB_TESELA = 25;

/** Teselas (z, x, y) que cubren un rectángulo hasta ZMAX. */
export function teselas(sur, oeste, norte, este, zmax = ZMAX) {
  const r = [];
  const tx = (lo, z) => Math.floor(((lo + 180) / 360) * 2 ** z);
  const ty = (la, z) => { const s = Math.sin((la * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z); };
  for (let z = 6; z <= zmax; z++) for (let x = tx(oeste, z); x <= tx(este, z); x++) for (let y = ty(norte, z); y <= ty(sur, z); y++) r.push([z, x, y]);
  return r;
}

function plan(p) {
  const E = estado.datos.elementos.filter((e) => e.p === p);
  const fotos = E.filter((e) => e.f).map((e) => urlImagen(e, 250));
  let s = 90, o = 180, n = -90, es = -180;
  for (const e of E) { s = Math.min(s, e.la); n = Math.max(n, e.la); o = Math.min(o, e.lo); es = Math.max(es, e.lo); }
  const t = CONFIG.DESCARGA_TESELAS_IGN && E.length ? teselas(s - 0.05, o - 0.05, n + 0.05, es + 0.05) : [];
  return { E, fotos, teselas: t.length > MAX_TESELAS ? [] : t, demasiadas: t.length > MAX_TESELAS, mb: ((fotos.length * KB_FOTO + Math.min(t.length, MAX_TESELAS) * KB_TESELA) / 1024) };
}

async function abrirDescarga() {
  const T = estado.datos.tablas;
  const { cuerpo } = abrirCapa("sin-conexion", "Usar sin conexión");
  const guardadas = usuario.leer("provinciasGuardadas", {});
  const provs = [...T.prov.keys()].filter((p) => estado.datos.elementos.some((e) => e.p === p)).sort((a, b) => T.prov[a].localeCompare(T.prov[b], "es"));
  const est = await navigator.storage?.estimate?.().catch(() => null);
  cuerpo.innerHTML = `<div class="texto">
    <p>La aplicación ya funciona sin conexión con todos los datos del atlas. Aquí puedes guardar además las <b>fotos pequeñas</b> de una provincia para verlas sin cobertura.</p>
    <p class="nota-peq">${CONFIG.DESCARGA_TESELAS_IGN ? `También se guarda el mapa base del IGN hasta el zoom ${ZMAX}.` :
      "El mapa no se descarga: OpenStreetMap prohíbe la descarga para uso sin conexión, y la del IGN está pendiente de confirmar. Sin cobertura verás solo los mapas que ya hayas mirado antes."}</p>
    <div class="fila-ctl"><select data-p aria-label="Provincia">${provs.map((p) => `<option value="${p}">${esc(T.prov[p])}${guardadas[p] ? " ✓" : ""}</option>`).join("")}</select>
      <button class="btn" data-a="bajar">Descargar</button></div>
    <p data-v="plan" class="num"></p><progress data-v="prog" max="1" value="0" hidden></progress><p data-v="res" aria-live="polite"></p>
    <h3>Guardadas</h3><ul data-v="lista"></ul>
    ${est ? `<p class="nota-peq num">Espacio usado por la aplicación: ${(est.usage / 1048576).toFixed(0)} MB de ${(est.quota / 1048576 / 1024).toFixed(1)} GB disponibles.</p>` : ""}</div>`;
  const sel = cuerpo.querySelector("[data-p]");
  const verPlan = () => {
    const pl = plan(+sel.value);
    cuerpo.querySelector('[data-v="plan"]').textContent = `${pl.E.length} elementos · ${pl.fotos.length} fotos${pl.teselas.length ? ` · ${pl.teselas.length} teselas` : ""} · ≈ ${pl.mb.toFixed(1)} MB` +
      (pl.demasiadas ? " (el mapa de esta provincia es demasiado grande y no se descarga)" : "");
  };
  const lista = () => {
    const g = usuario.leer("provinciasGuardadas", {});
    cuerpo.querySelector('[data-v="lista"]').innerHTML = Object.entries(g).map(([p, x]) => `<li>${esc(T.prov[p])} · <span class="num">${x.n} archivos, ${new Date(x.fecha).toLocaleDateString("es")}</span> <button class="btn chico plano" data-borrar="${p}">Borrar</button></li>`).join("") || '<li class="vacio">Ninguna</li>';
  };
  sel.onchange = verPlan; verPlan(); lista();
  cuerpo.onclick = async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.borrar) { await borrarProvincia(+b.dataset.borrar); lista(); aviso("Borrada"); return; }
    if (b.dataset.a !== "bajar") return;
    if (!("caches" in window)) { aviso("Este navegador no permite guardar archivos"); return; }
    b.disabled = true;
    const pl = plan(+sel.value), urls = [...pl.fotos, ...pl.teselas.map(([z, x, y]) => URL_TESELA_IGN.replace("{z}", z).replace("{x}", x).replace("{y}", y))];
    const prog = cuerpo.querySelector('[data-v="prog"]'); prog.hidden = false; prog.max = urls.length;
    const res = await descargar(urls, (k) => { prog.value = k; });
    const g = usuario.leer("provinciasGuardadas", {}); g[sel.value] = { n: res.ok, fecha: Date.now(), urls }; usuario.guardar("provinciasGuardadas", g);
    cuerpo.querySelector('[data-v="res"]').textContent = `Guardados ${res.ok} de ${urls.length} archivos${res.mal ? ` (${res.mal} fallidos)` : ""}.`;
    b.disabled = false; lista(); verPlan();
  };
}

/** Descarga con pocas peticiones a la vez (cortesía con Wikimedia y el IGN). */
async function descargar(urls, progreso) {
  const c = await caches.open(CACHE);
  let k = 0, ok = 0, mal = 0;
  const trabajador = async () => {
    while (k < urls.length) {
      const u = urls[k++];
      try {
        if (!(await c.match(u))) {
          const r = await fetch(u, { mode: "cors" });
          if (!r.ok) throw new Error(r.status);
          await c.put(u, r);
        }
        ok++;
      } catch { mal++; }
      progreso(ok + mal);
    }
  };
  await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
  return { ok, mal };
}

async function borrarProvincia(p) {
  const g = usuario.leer("provinciasGuardadas", {});
  const c = await caches.open(CACHE);
  // No borra lo que comparte con otra provincia guardada
  const otras = new Set(Object.entries(g).filter(([q]) => +q !== p).flatMap(([, x]) => x.urls || []));
  await Promise.all((g[p]?.urls || []).filter((u) => !otras.has(u)).map((u) => c.delete(u)));
  delete g[p]; usuario.guardar("provinciasGuardadas", g);
}

