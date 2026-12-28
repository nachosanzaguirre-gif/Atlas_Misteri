// Tarjeta para redes (imagen con la foto, el nombre, el lugar, el crédito obligatorio y un QR)
// y «Proponer corrección», que abre un issue de GitHub prerrellenado.
/* global qrcode */
import { estado, on } from "./store.js";
import { esc, urlImagen, lugar, urlCommons, sitioFoto, conSiglo } from "./data.js";
import { abrirCapa, aviso } from "./ui.js";
import { descargar, nombreFichero } from "./exportar.js";
import { CONFIG } from "./config.js";
import { pieCompleto } from "./ficha.js";
import { ATLAS } from "../atlas/atlas.js";

const FORMATOS = { vertical: [1080, 1350, "Vertical 4:5 (Instagram)"], cuadrado: [1080, 1080, "Cuadrado"], horizontal: [1200, 630, "Horizontal (enlaces, X, Facebook)"] };
export const urlBase = () => CONFIG.URL_PUBLICA || location.origin + location.pathname;

export function iniciarTarjeta() {
  on("herramienta", ({ h, i }) => { if (h === "tarjeta") abrir(i); else if (h === "corregir") corregir(i); });
}

/** Carga una imagen de Commons con CORS (necesario para poder exportar el canvas). */
const cargar = (src) => new Promise((ok, mal) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = () => mal(new Error("No se pudo cargar la foto")); im.src = src; });

/** Ajusta un texto a un ancho máximo en varias líneas. */
function lineas(g, texto, ancho, max) {
  const pal = texto.split(/\s+/), r = []; let l = "";
  for (const p of pal) { const t = l ? l + " " + p : p; if (g.measureText(t).width > ancho && l) { r.push(l); l = p; } else l = t; }
  if (l) r.push(l);
  if (r.length > max) { r.length = max; r[max - 1] = r[max - 1].replace(/\s*\S*$/, "") + "…"; }
  return r;
}

/** Dibuja la tarjeta y devuelve el canvas. */
export async function dibujar(i, formato = "vertical") {
  const { elementos: E, tablas: T } = estado.datos, e = E[i];
  const [W, H] = FORMATOS[formato];
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#0b1120"; g.fillRect(0, 0, W, H);
  const foto = await cargar(urlImagen(e, 1280));
  // Foto a sangre (recorte centrado tipo «cover»)
  const k = Math.max(W / foto.naturalWidth, H / foto.naturalHeight), fw = foto.naturalWidth * k, fh = foto.naturalHeight * k;
  g.drawImage(foto, (W - fw) / 2, (H - fh) / 2, fw, fh);
  const grad = g.createLinearGradient(0, H * 0.45, 0, H);
  grad.addColorStop(0, "rgba(11,17,32,0)"); grad.addColorStop(0.55, "rgba(11,17,32,.82)"); grad.addColorStop(1, "rgba(11,17,32,.96)");
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const m = Math.round(W * 0.06), esc2 = W / 1080, horiz = H < W;
  // Marca
  g.fillStyle = "rgba(11,17,32,.75)"; g.beginPath(); g.roundRect(m, m, 330 * esc2, 54 * esc2, 27 * esc2); g.fill();
  g.fillStyle = "#38bdf8"; g.font = `700 ${24 * esc2}px system-ui, sans-serif`; g.textBaseline = "middle";
  g.fillText(ATLAS.nombre.toUpperCase(), m + 24 * esc2, m + 28 * esc2);
  // Textos
  g.textBaseline = "alphabetic";
  const tam = (horiz ? 52 : 68) * esc2, anchoTxt = W - 2 * m - (horiz ? 170 : 200) * esc2;
  g.font = `800 ${tam}px system-ui, sans-serif`; g.fillStyle = "#fff";
  const tl = lineas(g, e.n, anchoTxt, 3);
  const siglo = T.siglo[e.si] === "Sin fecha" ? "" : ` · ${conSiglo(T.siglo[e.si])}`;
  let y = H - m - 70 * esc2 - (tl.length - 1) * tam * 1.08 - (horiz ? 40 : 56) * esc2;
  for (const l of tl) { g.fillText(l, m, y); y += tam * 1.08; }
  g.font = `500 ${(horiz ? 26 : 32) * esc2}px system-ui, sans-serif`; g.fillStyle = "#cbd5e1";
  g.fillText(lineas(g, lugar(e, T) + siglo, anchoTxt, 1)[0], m, y + 6 * esc2);
  // Crédito obligatorio de la foto (licencia libre)
  g.font = `400 ${20 * esc2}px system-ui, sans-serif`; g.fillStyle = "#94a3b8";
  g.fillText(lineas(g, `Foto: ${e.a} · ${T.lic[e.l]} · ${sitioFoto(e)}`, W - 2 * m, 1)[0], m, H - m * 0.55);
  // QR a la ficha
  const q = qrcode(0, "M"); q.addData(urlBase() + "#e=" + encodeURIComponent(e.i)); q.make();
  const n = q.getModuleCount(), lado = (horiz ? 140 : 170) * esc2, celda = lado / (n + 4), qx = W - m - lado, qy = H - m - lado - 34 * esc2;
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(qx, qy, lado, lado, 10 * esc2); g.fill();
  g.fillStyle = "#0b1120";
  for (let r = 0; r < n; r++) for (let s = 0; s < n; s++) if (q.isDark(r, s)) g.fillRect(qx + (s + 2) * celda, qy + (r + 2) * celda, Math.ceil(celda), Math.ceil(celda));
  return c;
}

async function abrir(i) {
  const e = estado.datos.elementos[i];
  const { cuerpo } = abrirCapa("tarjeta", "Tarjeta para redes");
  cuerpo.innerHTML = `<div class="texto tarjeta-ui">
    <div class="fila-ctl">${Object.entries(FORMATOS).map(([k, f], n) => `<label><input type="radio" name="fmt" value="${k}"${n ? "" : " checked"}> ${f[2]}</label>`).join("")}</div>
    <div class="vista-tarjeta"><p class="nota-peq">Preparando…</p></div>
    <p><button class="btn" data-a="compartir">Compartir</button> <button class="btn plano" data-a="descargar">Descargar PNG</button></p>
    <p class="nota-peq">La tarjeta incluye el autor y la licencia de la foto, como exige su licencia libre. Si la compartes, mantenlos.</p></div>`;
  let canvas = null;
  const pintar = async () => {
    const v = cuerpo.querySelector(".vista-tarjeta");
    try { canvas = await dibujar(i, cuerpo.querySelector("input[name=fmt]:checked").value); v.innerHTML = ""; canvas.className = "lienzo-tarjeta"; v.appendChild(canvas); }
    catch (err) { v.innerHTML = `<p class="vacio">${esc(err.message)}</p>`; }
  };
  cuerpo.querySelector(".fila-ctl").onchange = pintar;
  const blob = () => new Promise((ok) => canvas.toBlob(ok, "image/png"));
  cuerpo.onclick = async (ev) => {
    const a = ev.target.closest("[data-a]")?.dataset.a; if (!a || !canvas) return;
    const b = await blob(), nombre = nombreFichero(e.n) + ".png";
    if (a === "descargar") { descargar(b, nombre); return; }
    const fichero = new File([b], nombre, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [fichero] })) await navigator.share({ files: [fichero], title: e.n, text: `${e.n} · ${urlBase()}#e=${encodeURIComponent(e.i)}` });
      else { descargar(b, nombre); aviso("Este navegador no comparte imágenes: se ha descargado"); }
    } catch { /* cancelado */ }
  };
  pintar();
}

/** «Sugerir foto o corrección»: el usuario elige el tipo y lo envía como issue de GitHub (si tiene cuenta con acceso)
 * o por correo (mailto, sin dirección fija salvo CONFIG.CORREO_SUGERENCIAS), o copia el texto. */
function corregir(i) {
  const e = estado.datos.elementos[i];
  const { cuerpo: c } = abrirCapa("sugerir", "Sugerir foto o corrección");
  c.innerHTML = `<div class="texto">
    <p><b>${esc(e.n)}</b> · <span class="num">${esc(e.i)}</span></p>
    <fieldset class="tipo-sug"><legend>¿Qué quieres sugerir?</legend>
      <label><input type="radio" name="tipo" value="Corrección" checked> Corregir un dato</label>
      <label><input type="radio" name="tipo" value="Foto"> Proponer una foto (de Wikimedia Commons, con licencia libre)</label></fieldset>
    <label>Explicación, enlace a la foto o fuente del dato<textarea rows="4" data-sug></textarea></label>
    <p class="botones-exp">
      ${CONFIG.REPO_GITHUB ? `<button class="btn" data-envio="github">Abrir en GitHub</button>` : ""}
      <button class="btn" data-envio="correo">Enviar por correo</button>
      <button class="btn plano" data-envio="copiar">Copiar el texto</button></p>
    <p class="nota-peq">GitHub necesita una cuenta con acceso al repositorio. Si no la tienes, envíalo por correo o copia el texto.</p></div>`;
  c.onclick = (ev) => {
    const b = ev.target.closest("[data-envio]"); if (!b) return;
    const tipo = c.querySelector("input[name=tipo]:checked").value, nota = c.querySelector("[data-sug]").value.trim();
    const titulo = `[${tipo}] ${e.n} (${e.i})`;
    const texto = `**Elemento:** ${e.n}\n**Identificador:** ${e.i}\n**Enlace a la ficha:** ${urlBase()}#e=${encodeURIComponent(e.i)}\n**Tipo:** ${tipo}\n` +
      (e.f ? `**Foto actual:** ${urlCommons(e)}\n` : "**Foto actual:** ninguna\n") +
      `\n### ${tipo === "Foto" ? "Foto propuesta" : "Qué está mal"}\n${nota || "(sin explicación)"}\n\n` +
      `<details><summary>Datos actuales</summary>\n\n\`\`\`\n${pieCompleto(e)}\n\`\`\`\n</details>\n`;
    if (b.dataset.envio === "github") {
      window.open(`https://github.com/${CONFIG.REPO_GITHUB}/issues/new?labels=${tipo === "Foto" ? "foto" : "correccion"}&title=${encodeURIComponent(titulo)}&body=${encodeURIComponent(texto)}`, "_blank", "noopener");
    } else if (b.dataset.envio === "correo") {
      const plano = texto.replace(/<\/?details>|<\/?summary>|```|\*\*/g, "");
      location.href = `mailto:${encodeURIComponent(CONFIG.CORREO_SUGERENCIAS || "")}?subject=${encodeURIComponent(ATLAS.nombre + " · " + titulo)}&body=${encodeURIComponent(plano)}`;
    } else {
      navigator.clipboard?.writeText(titulo + "\n\n" + texto).then(() => aviso("Texto copiado"), () => aviso("No se pudo copiar"));
    }
  };
}
