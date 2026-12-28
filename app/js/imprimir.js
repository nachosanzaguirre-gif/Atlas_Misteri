// Impresión (y PDF desde el diálogo del navegador): ficha imprimible, cuaderno de ruta y diario.
/* global qrcode */
import { estado, on } from "./store.js";
import { esc, urlImagen, sitioFoto, lugar, conSiglo } from "./data.js";
import { pieCompleto } from "./ficha.js";
import { km } from "./data.js";
import { CONFIG } from "./config.js";
import { ATLAS } from "../atlas/atlas.js";

/** Código QR en SVG (librería qrcode-generator, MIT). */
export function qrSVG(texto, celda = 4) {
  const q = qrcode(0, "M"); q.addData(texto); q.make();
  return q.createSvgTag({ cellSize: celda, margin: 2, scalable: true, alt: "Código QR" });
}

/** Enlace público a la app con un hash. */
export const enlace = (hash) => (CONFIG.URL_PUBLICA || location.origin + location.pathname) + "#" + hash;

/** Imprime el HTML dado en una hoja limpia y espera a que carguen las fotos. */
export async function imprimir(html, titulo = ATLAS.nombre) {
  document.getElementById("impresion")?.remove();
  const d = document.createElement("div");
  d.id = "impresion"; d.innerHTML = html;
  document.body.appendChild(d);
  document.body.classList.add("imprimiendo");
  const tituloAntes = document.title; document.title = titulo;
  await Promise.all([...d.querySelectorAll("img")].map((im) => im.complete ? 0 : new Promise((ok) => { im.onload = im.onerror = ok; setTimeout(ok, 8000); })));
  const limpiar = () => { document.body.classList.remove("imprimiendo"); d.remove(); document.title = tituloAntes; window.removeEventListener("afterprint", limpiar); };
  window.addEventListener("afterprint", limpiar);
  window.print();
  if (navigator.webdriver) limpiar();   // en pruebas automáticas no hay diálogo
}

/** Bloque de una ficha para imprimir. */
function bloqueFicha(e, num) {
  const T = estado.datos.tablas;
  return `<article class="imp-ficha">
    <h2>${num ? `<span class="imp-num">${num}</span> ` : ""}${esc(e.n)}</h2>
    <p class="imp-lugar">${esc(lugar(e, T))} · ${esc(T.sub[e.s])} · ${T.siglo[e.si] === "Sin fecha" ? "sin fecha" : esc(conSiglo(T.siglo[e.si]))}</p>
    <div class="imp-cuerpo">
      ${e.f ? `<figure><img src="${urlImagen(e, 960)}" alt="" crossorigin="anonymous"><figcaption>Foto: ${esc(e.a)} · ${esc(T.lic[e.l])} · ${sitioFoto(e)}</figcaption></figure>` : ""}
      <div class="imp-datos">
        ${e.av ? `<p class="imp-aviso">Aviso: ${esc(e.av)}</p>` : ""}
        ${e.d ? `<p>${esc(e.d)}</p>` : ""}
        <p class="imp-coord">${e.la.toFixed(5)}, ${e.lo.toFixed(5)}</p>
        <div class="imp-qr">${qrSVG(enlace("e=" + encodeURIComponent(e.i)), 3)}<small>Ficha en la aplicación</small></div>
        <div class="imp-qr">${qrSVG(`https://www.google.com/maps/search/?api=1&query=${e.la},${e.lo}`, 3)}<small>Cómo llegar</small></div>
      </div>
    </div>
  </article>`;
}

export function imprimirFicha(i) {
  const e = estado.datos.elementos[i];
  imprimir(`<header class="imp-cab">${ATLAS.nombreLargo}</header>${bloqueFicha(e)}
    <pre class="imp-pie">${esc(pieCompleto(e))}</pre>`, e.n);
}

/** Cuaderno de ruta: portada, tabla de paradas con distancias y una ficha por parada. */
export function imprimirCuaderno(nombre, indices, extraHTML = "") {
  const E = estado.datos.elementos, T = estado.datos.tablas;
  let total = 0;
  const filas = indices.map((i, k) => {
    const e = E[i], d = k ? km(E[indices[k - 1]].la, E[indices[k - 1]].lo, e.la, e.lo) : 0;
    total += d;
    return `<tr><td>${k + 1}</td><td>${esc(e.n)}</td><td>${esc(e.m || T.prov[e.p])}</td><td class="num">${k ? d.toFixed(1) : "—"}</td><td class="num">${total.toFixed(1)}</td></tr>`;
  }).join("");
  imprimir(`<header class="imp-cab">${ATLAS.nombreLargo} · Cuaderno de ruta</header>
    <section class="imp-portada"><h1>${esc(nombre)}</h1>
      <p>${indices.length} paradas · ${total.toFixed(0)} km en línea recta (por carretera, aproximadamente ${(total * 1.3).toFixed(0)} km)</p>
      ${extraHTML}
      <table class="imp-tabla"><thead><tr><th>#</th><th>Parada</th><th>Lugar</th><th>km tramo</th><th>km total</th></tr></thead><tbody>${filas}</tbody></table>
    </section>
    ${indices.map((i, k) => bloqueFicha(E[i], k + 1)).join("")}`, nombre);
}

export function iniciarImprimir() {
  on("herramienta", ({ h, i }) => { if (h === "imprimir") imprimirFicha(i); });
}
