// Pase de fotos a pantalla completa con fundido, precarga, intervalo regulable, orden aleatorio,
// pie superpuesto, minimapa y control por teclado o gestos. Salta las fichas sin foto.
/* global L */
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, sitioFoto, lugar, conSiglo } from "./data.js";
import { usuario } from "./usuario.js";
import { aviso } from "./ui.js";

let s = null; // estado del pase en curso

export function iniciarPase() {
  on("pase", (op) => abrir(op || {}));
  document.getElementById("b-pase2").onclick = () => abrir({});
  on("accion", (a) => { if (a === "pase") abrir({}); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key.toLowerCase() === "p" && !s && !ev.target.closest("input, select, textarea") && !document.querySelector(".capa")) abrir({});
  });
}

/** Abre el pase. op.lista: índices (por defecto, los filtrados); op.desde: índice inicial. */
function abrir(op) {
  const E = estado.datos.elementos;
  let lista = (op.lista || estado.filtrados).filter((i) => E[i].f);
  if (!lista.length) { aviso("No hay fotos en los resultados actuales"); return; }
  const pref = usuario.leer("pase", { seg: 6, azar: false, pie: true, mini: false });
  s = { orig: lista, lista: [...lista], pos: 0, seg: pref.seg, azar: pref.azar, pie: pref.pie, mini: pref.mini, pausa: false, timer: null, t0: 0, raf: 0, mapa: null, pin: null };
  if (s.azar) barajar();
  if (op.desde !== undefined) s.pos = Math.max(0, s.lista.indexOf(op.desde));

  const d = document.createElement("div");
  d.id = "pase"; d.className = "capa" + (s.pie ? "" : " sinpie");
  d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Pase de fotos");
  d.innerHTML = `
    <div class="lienzo"><img alt=""><img alt=""></div>
    <div class="zona-izq" aria-hidden="true"></div><div class="zona-der" aria-hidden="true"></div>
    <div class="pie" aria-live="polite"></div>
    <div class="mini${s.mini ? "" : " oculto"}"></div>
    <div class="estado" aria-hidden="true"></div>
    <div class="controles">
      <button class="btn" data-a="salir" title="Salir (Esc)" aria-label="Salir">✕</button>
      <button class="btn" data-a="ant" title="Anterior (←)" aria-label="Anterior">‹</button>
      <button class="btn" data-a="pausa" title="Pausa (espacio)" aria-label="Pausa">❚❚</button>
      <button class="btn" data-a="sig" title="Siguiente (→)" aria-label="Siguiente">›</button>
      <label>Intervalo <input type="range" min="3" max="15" step="1" value="${s.seg}" data-a="seg" aria-label="Segundos por foto"><span class="num" data-v="seg">${s.seg} s</span></label>
      <button class="btn${s.azar ? " on" : ""}" data-a="azar" title="Orden aleatorio">Aleatorio</button>
      <button class="btn${s.pie ? " on" : ""}" data-a="pie" title="Pie (I)">Pie</button>
      <button class="btn${s.mini ? " on" : ""}" data-a="mini" title="Minimapa (M)">Mapa</button>
      <button class="btn" data-a="pc" title="Pantalla completa (F)">⛶</button>
      <span class="contador"></span>
    </div>
    <div class="progreso"></div>`;
  document.body.appendChild(d);
  s.el = d; s.imgs = d.querySelectorAll(".lienzo img"); s.cara = 0;
  d.addEventListener("click", (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "salir") cerrar(); else if (a === "ant") ir(-1); else if (a === "sig") ir(1);
    else if (a === "pausa") pausar(); else if (a === "azar") alternarAzar(); else if (a === "pie") alternarPie();
    else if (a === "mini") alternarMini(); else if (a === "pc") pantallaCompleta();
  });
  d.querySelector('[data-a="seg"]').oninput = (ev) => { s.seg = +ev.target.value; d.querySelector('[data-v="seg"]').textContent = s.seg + " s"; guardar(); programar(); };
  // Gestos: deslizar para cambiar, tocar en los lados para ir, tocar en el centro para pausar
  let x0 = null, y0 = 0;
  d.addEventListener("pointerdown", (ev) => { if (!ev.target.closest(".controles")) { x0 = ev.clientX; y0 = ev.clientY; } });
  d.addEventListener("pointerup", (ev) => {
    if (x0 === null) return;
    const dx = ev.clientX - x0, dy = ev.clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) ir(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      if (ev.target.classList.contains("zona-izq")) ir(-1);
      else if (ev.target.classList.contains("zona-der")) ir(1);
      else pausar();
    }
  });
  // Los controles se ocultan si no hay movimiento
  let quieto;
  const despertar = () => { d.classList.remove("quieto"); clearTimeout(quieto); quieto = setTimeout(() => d.classList.add("quieto"), 2500); };
  d.addEventListener("pointermove", despertar); despertar();
  document.addEventListener("keydown", teclas);
  if (s.mini) crearMini();
  mostrar();
  pantallaCompleta(true);
}

function teclas(ev) {
  if (!s) return;
  const k = ev.key;
  if (k === " ") { ev.preventDefault(); pausar(); }
  else if (k === "ArrowRight") ir(1);
  else if (k === "ArrowLeft") ir(-1);
  else if (k.toLowerCase() === "f") pantallaCompleta();
  else if (k.toLowerCase() === "i") alternarPie();
  else if (k.toLowerCase() === "m") alternarMini();
  else if (k === "Escape") { if (!document.fullscreenElement) cerrar(); return; }
  else return;
  s.el.classList.remove("quieto");
}

function barajar() {
  const a = s.lista;
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
}

function ir(paso) {
  s.pos = (s.pos + paso + s.lista.length) % s.lista.length;
  mostrar();
}

/** Muestra la foto actual con fundido y precarga la siguiente. */
function mostrar() {
  const E = estado.datos.elementos, T = estado.datos.tablas, e = E[s.lista[s.pos]];
  const ancho = Math.min(1920, Math.ceil(window.innerWidth * (window.devicePixelRatio || 1)));
  const sig = s.imgs[1 - s.cara], act = s.imgs[s.cara];
  const pos = s.pos;
  sig.onload = () => {
    if (!s || pos !== s.pos) return;
    sig.classList.add("vis"); act.classList.remove("vis"); s.cara = 1 - s.cara;
  };
  sig.onerror = () => { if (s && pos === s.pos) ir(1); };     // si una foto falla, pasa a la siguiente
  sig.crossOrigin = "anonymous";
  sig.src = urlImagen(e, ancho);
  sig.alt = e.n;
  const siglo = T.siglo[e.si] === "Sin fecha" ? "" : ` · ${conSiglo(T.siglo[e.si])}`;
  s.el.querySelector(".pie").innerHTML = `<h3>${esc(e.n)}</h3><p>${esc(lugar(e, T))}${esc(siglo)} · ${esc(T.sub[e.s])}</p>
    <p class="cr">Foto: ${esc(e.a)} · ${esc(T.lic[e.l])} · ${sitioFoto(e)}</p>`;
  s.el.querySelector(".contador").textContent = `${s.pos + 1} / ${s.lista.length}`;
  // precarga
  const n = E[s.lista[(s.pos + 1) % s.lista.length]];
  const pre = new Image(); pre.crossOrigin = "anonymous"; pre.src = urlImagen(n, ancho);
  if (s.mapa) moverMini(e);
  programar();
}

/** Reinicia el temporizador y la barra de progreso. */
function programar() {
  clearTimeout(s.timer); cancelAnimationFrame(s.raf);
  const barra = s.el.querySelector(".progreso");
  if (s.pausa) { barra.style.width = "0"; return; }
  s.t0 = performance.now();
  const paso = () => {
    if (!s) return;
    barra.style.width = Math.min(100, ((performance.now() - s.t0) / (s.seg * 1000)) * 100) + "%";
    s.raf = requestAnimationFrame(paso);
  };
  paso();
  s.timer = setTimeout(() => ir(1), s.seg * 1000);
}

function pausar() {
  s.pausa = !s.pausa;
  const b = s.el.querySelector('[data-a="pausa"]');
  b.textContent = s.pausa ? "▶" : "❚❚"; b.setAttribute("aria-label", s.pausa ? "Seguir" : "Pausa");
  const st = s.el.querySelector(".estado");
  st.textContent = s.pausa ? "❚❚" : "▶"; st.classList.add("ver"); setTimeout(() => st.classList.remove("ver"), 600);
  programar();
}

function alternarAzar() {
  const actual = s.lista[s.pos];
  s.azar = !s.azar;
  s.lista = [...s.orig];
  if (s.azar) barajar();
  s.pos = Math.max(0, s.lista.indexOf(actual));
  s.el.querySelector('[data-a="azar"]').classList.toggle("on", s.azar);
  s.el.querySelector(".contador").textContent = `${s.pos + 1} / ${s.lista.length}`;
  guardar();
}

function alternarPie() {
  s.pie = !s.pie;
  s.el.classList.toggle("sinpie", !s.pie);
  s.el.querySelector('[data-a="pie"]').classList.toggle("on", s.pie);
  guardar();
}

function alternarMini() {
  s.mini = !s.mini;
  s.el.querySelector(".mini").classList.toggle("oculto", !s.mini);
  s.el.querySelector('[data-a="mini"]').classList.toggle("on", s.mini);
  if (s.mini && !s.mapa) crearMini();
  if (s.mapa) { s.mapa.invalidateSize(); moverMini(estado.datos.elementos[s.lista[s.pos]]); }
  guardar();
}

/** Minimapa de situación (OpenStreetMap en baja resolución). */
function crearMini() {
  const e = estado.datos.elementos[s.lista[s.pos]];
  s.mapa = L.map(s.el.querySelector(".mini"), { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
    doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }).setView([e.la, e.lo], 7);
  L.tileLayer("https://www.ign.es/wmts/ign-base?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=IGNBaseTodo&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg",
    { crossOrigin: true }).addTo(s.mapa);
  s.pin = L.circleMarker([e.la, e.lo], { radius: 7, color: "#fff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1 }).addTo(s.mapa);
}
function moverMini(e) { s.pin.setLatLng([e.la, e.lo]); s.mapa.setView([e.la, e.lo], 7, { animate: true }); }

function pantallaCompleta(soloSiPermitido) {
  const d = document.documentElement;
  if (!document.fullscreenElement) d.requestFullscreen?.().catch(() => { if (!soloSiPermitido) aviso("Pantalla completa no disponible"); });
  else if (!soloSiPermitido) { s.saliendoPC = true; document.exitFullscreen?.(); }
}

function guardar() { usuario.guardar("pase", { seg: s.seg, azar: s.azar, pie: s.pie, mini: s.mini }); }

/** Sale del pase y abre la ficha de la foto que estaba en pantalla. */
function cerrar() {
  if (!s) return;
  const actual = s.lista[s.pos];
  clearTimeout(s.timer); cancelAnimationFrame(s.raf);
  document.removeEventListener("keydown", teclas);
  if (s.mapa) s.mapa.remove();
  s.el.remove(); s = null;
  if (document.fullscreenElement) document.exitFullscreen?.();
  emit("seleccion", { i: actual, origen: "pase" });
}

// Con Esc en pantalla completa el navegador consume la tecla y solo sale de pantalla completa.
// Por eso, si se sale de pantalla completa sin haber pulsado F (o el botón), se cierra el pase.
document.addEventListener("fullscreenchange", () => {
  if (!s || document.fullscreenElement) return;
  if (s.saliendoPC) { s.saliendoPC = false; return; }
  cerrar();
});
