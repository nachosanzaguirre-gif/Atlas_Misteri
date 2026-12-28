// Foto del día, tour automático por el mapa y modo quiosco (pantalla completa, sin interfaz, en bucle).
import { ATLAS } from "../atlas/atlas.js";
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, sitioFoto, lugar, conSiglo, paraJugar } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { mapa } from "./mapa.js";
import { usuario } from "./usuario.js";

// ---------- foto del día ----------
/** Elemento del día: el mismo para todos en una fecha dada (hash de la fecha). */
export function delDia(fecha = new Date()) {
  const E = estado.datos.elementos;
  const con = E.filter((e) => e.f && !e.cx && paraJugar(e));
  const buenas = con.filter((e) => (e._verif || e.pc) && (e.w || 0) >= 1280), aptos = buenas.length ? buenas : con;
  if (!aptos.length) return -1;          // atlas sin fotos todavía
  const clave = fecha.toISOString().slice(0, 10);
  let h = 2166136261;
  for (const c of clave) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return aptos[h % aptos.length]._i;
}

function fotoDelDia() {
  const i = delDia();
  if (i < 0) { aviso("Este atlas aún no tiene fotos"); return; }
  const e = estado.datos.elementos[i], T = estado.datos.tablas;
  const { capa, cuerpo, cerrar } = abrirCapa("foto-dia", ATLAS.menu?.["foto-dia"] || "Foto del día", { clara: false });
  cuerpo.innerHTML = `<figure class="foto-dia">
      <img src="${urlImagen(e, 1920)}" srcset="${urlImagen(e, 960)} 960w, ${urlImagen(e, 1280)} 1280w, ${urlImagen(e, 1920)} 1920w" sizes="100vw" crossorigin="anonymous" alt="${esc(e.n)}">
      <figcaption><time class="num">${new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</time>
        <h2>${esc(e.n)}</h2><p>${esc(lugar(e, T))}${T.siglo[e.si] !== "Sin fecha" ? " · " + esc(conSiglo(T.siglo[e.si])) : ""}</p>
        <p class="cr">Foto: ${esc(e.a)} · ${esc(T.lic[e.l])} · ${sitioFoto(e)}</p>
        <p><button class="btn" data-a="ficha">Ver la ficha</button></p></figcaption></figure>`;
  cuerpo.querySelector('[data-a="ficha"]').onclick = () => { cerrar(); emit("seleccion", { i, origen: "foto-dia" }); };
  void capa;
}

// ---------- tour y quiosco ----------
let t = null;   // estado del tour en curso

export function iniciarTour() {
  on("accion", (a) => {
    if (a === "foto-dia") fotoDelDia();
    else if (a === "tour") empezar({});
    else if (a === "quiosco") empezar({ quiosco: true });
  });
  const p = new URLSearchParams((estado.hashInicial || "").slice(1));
  if (p.get("quiosco") === "1") setTimeout(() => empezar({ quiosco: true }), 600);
}

/** Empieza el tour: recorre en el mapa los elementos filtrados con foto (o todos si son pocos). */
function empezar({ quiosco = false }) {
  const E = estado.datos.elementos;
  let lista = estado.filtrados.filter((i) => E[i].f && (E[i]._verif || E[i].pc) && paraJugar(E[i]));
  if (lista.length < 5) lista = E.filter((e) => e.f && (e._verif || e.pc) && paraJugar(e)).map((e) => e._i);
  for (let k = lista.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [lista[k], lista[j]] = [lista[j], lista[k]]; }
  parar();
  t = { lista, pos: 0, seg: usuario.leer("tourSeg", 9), pausa: false, quiosco, timer: null, wake: null };
  const d = document.createElement("div");
  d.id = "tour"; d.setAttribute("role", "region"); d.setAttribute("aria-label", "Tour automático");
  d.innerHTML = `<div class="tour-tarjeta" aria-live="polite"></div>
    <div class="tour-ctl"><button class="btn" data-a="pausa" aria-label="Pausa">❚❚</button><button class="btn" data-a="sig" aria-label="Siguiente">›</button>
      <label class="nota-peq">Velocidad <input type="range" min="5" max="20" value="${t.seg}" data-a="seg" aria-label="Segundos por parada"></label>
      <button class="btn" data-a="salir" aria-label="Salir del tour">✕ Salir</button></div>`;
  document.body.appendChild(d);
  document.body.classList.add("en-tour");
  if (quiosco) {
    document.body.classList.add("quiosco");
    document.documentElement.requestFullscreen?.().catch(() => {});
    navigator.wakeLock?.request("screen").then((w) => { if (t) t.wake = w; }).catch(() => {});
    // En quiosco los controles aparecen al tocar y se esconden solos
    d.classList.add("oculto-ctl");
    t.revelar = () => { d.classList.remove("oculto-ctl"); clearTimeout(d._o); d._o = setTimeout(() => d.classList.add("oculto-ctl"), 4000); };
    document.addEventListener("pointerdown", t.revelar, true);
  }
  d.onclick = (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a;
    if (a === "pausa") { t.pausa = !t.pausa; ev.target.closest("button").textContent = t.pausa ? "▶" : "❚❚"; programar(); }
    else if (a === "sig") siguiente();
    else if (a === "salir") parar();
    else if (ev.target.closest(".tour-tarjeta") && !t.quiosco) { const i = t.lista[t.pos]; parar(); emit("seleccion", { i, origen: "tour" }); }
  };
  d.querySelector('[data-a="seg"]').oninput = (ev) => { t.seg = +ev.target.value; usuario.guardar("tourSeg", t.seg); programar(); };
  document.addEventListener("keydown", teclas);
  mostrar();
}

function teclas(ev) {
  if (!t) return;
  if (ev.key === "Escape") parar();
  else if (ev.key === " ") { ev.preventDefault(); t.pausa = !t.pausa; programar(); }
  else if (ev.key === "ArrowRight") siguiente();
}

function mostrar() {
  const E = estado.datos.elementos, T = estado.datos.tablas, e = E[t.lista[t.pos]];
  mapa.flyTo([e.la, e.lo], 12, { duration: 3 });
  const tar = document.querySelector("#tour .tour-tarjeta");
  tar.classList.remove("ver");
  const img = new Image(); img.crossOrigin = "anonymous"; img.src = urlImagen(e, t.quiosco ? 960 : 500);
  const pintar = () => {
    if (!t) return;
    tar.innerHTML = `<img src="${img.src}" alt="${esc(e.n)}"><div><h3>${esc(e.n)}</h3><p>${esc(lugar(e, T))}${T.siglo[e.si] !== "Sin fecha" ? " · " + esc(conSiglo(T.siglo[e.si])) : ""}</p>
      <p class="cr">Foto: ${esc(e.a)} · ${esc(T.lic[e.l])}</p></div>`;
    setTimeout(() => tar.classList.add("ver"), 1600);   // aparece cuando el mapa casi ha llegado
  };
  img.onload = pintar; img.onerror = () => siguiente();
  // precarga la siguiente
  const n = E[t.lista[(t.pos + 1) % t.lista.length]]; new Image().src = urlImagen(n, t.quiosco ? 960 : 500);
  programar();
}

function programar() {
  clearTimeout(t.timer);
  if (!t.pausa) t.timer = setTimeout(siguiente, t.seg * 1000);
}
function siguiente() { if (!t) return; t.pos = (t.pos + 1) % t.lista.length; mostrar(); }

export function parar() {
  if (!t) return;
  clearTimeout(t.timer);
  t.wake?.release?.();
  if (t.revelar) document.removeEventListener("pointerdown", t.revelar, true);
  document.getElementById("tour")?.remove();
  document.body.classList.remove("en-tour", "quiosco");
  document.removeEventListener("keydown", teclas);
  if (document.fullscreenElement) document.exitFullscreen?.();
  t = null;
}

