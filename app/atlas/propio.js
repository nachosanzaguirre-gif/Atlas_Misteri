// Funciones propias del atlas del misterio: qué lleva cada ficha, el juego «¿Verdad o cuento?» y la noche de historias.
// Qué puede haber aquí y qué recibe cada función: docs/PLANTILLA.md.
import { ESQUEMAS, activarCuadrado } from "./esquemas.js";

const PRECISION = { e: "Punto exacto o casi exacto", m: "Punto aproximado dentro del municipio", z: "Punto orientativo: la zona es amplia o el lugar exacto no se conoce" };
const REAL = { doc: "real", exp: "real", abi: "real", ley: "leyenda", fra: "engaño" };

export const propio = {
  // ---------- portada, lista y filtros ----------
  cifras: (E) => [[E.filter((e) => e.x.v === "abi").length, "sin resolver"]],
  casillas: [{ id: "s", texto: "Ocultar casos con víctimas", si: (e) => !e.se }],
  tituloCasillas: "Contenido",
  buscar: (e, d) => (d ? [d.C, d.S].join(" ") : ""),

  // ---------- ficha ----------
  sinFoto: (e) => (e.se ? "Sin imágenes, por respeto a las víctimas" : "No hemos encontrado una imagen libre"),
  ficha: (e, d, { esc, icono, seccion, parrafo, esquema, botonMapa }) => [
    e.se && `<p class="aviso">${icono("info")} Este caso tiene víctimas reales. No aparece en los juegos ni en la noche de historias.</p>`,
    seccion("Lo que se cuenta", parrafo(d.C)),
    seccion("Lo que se sabe", parrafo(d.S), "hechos"),
    seccion("Para seguir pensando", parrafo(d.P)),
    esquema(ESQUEMAS[e.i]),
    d.z && seccion(esc(d.z.t), `${botonMapa}${d.z.n ? `<p class="pie">${esc(d.z.n)}</p>` : ""}`),
  ].filter(Boolean).join(""),
  escenarios: (e, d) => ({ l: d.z?.l || [], m: d.z?.m || [] }),
  /** Resume las alertas de revisión sin convertir el número de enlaces en una nota de fiabilidad. */
  lectura: (e, d, { esc }) => {
    const F = d.e || [], w = F.some((x) => x.t.startsWith("Wikipedia: ")), n = F.length, otras = n - w;
    const alertas = [
      d.sc && "Pendiente de cotejo: el resumen aún no se ha comparado con el documento original.",
      d.rv && "Contraste pendiente: algunas cifras del texto no aparecen en la referencia de Wikipedia enlazada.",
      e.uf && "Fuente única localizada: conviene buscar otras investigaciones o documentos independientes.",
      d.fd && "Fuentes por reforzar: la información localizada procede de prensa, turismo o páginas divulgativas.",
    ].filter(Boolean);
    return `<section class="lectura-doc"><h2>Lectura documental</h2>
      <p><b>${n} ${n === 1 ? "referencia enlazada" : "referencias enlazadas"}</b> en esta ficha (${w ? "incluye Wikipedia" : "sin enlace a Wikipedia"}${otras ? `; ${otras} ${otras === 1 ? "adicional" : "adicionales"}` : ""}).</p>
      ${alertas.length ? `<ul class="alertas-doc">${alertas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="estado-doc">No constan alertas automáticas de revisión para esta ficha. Esto no equivale a una verificación independiente de todas sus afirmaciones.</p>`}
      <p class="pie">Los enlaces indican dónde ampliar la información, no que las fuentes sean independientes ni que respalden por igual todos los detalles. El apartado «Lo que se sabe» resume el contraste editorial; los testimonios, hipótesis e interpretaciones deben leerse según lo que expresamente se indica en el texto.</p>
    </section>`;
  },
  cola: (e, d, { fuentes, relacionados }) => {
    const w = (d.e || []).find((x) => x.t.startsWith("Wikipedia: "))?.t.slice(11);
    return fuentes([...(d.e || []), { u: `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(w || e.n)}`, t: "Más imágenes en Commons" }],
      `<p class="pie">${PRECISION[e.pc]}. <span class="num">${e.la.toFixed(4)}, ${e.lo.toFixed(4)}</span></p>`) + relacionados(d.r, "Expedientes parecidos");
  },
  alPintar: (raiz) => activarCuadrado(raiz),
  /** Modo de lectura: el cuerpo de cada caso. */
  leer: (e, d, { esc, parrafo, esquema }) => [
    e.se && `<p class="l-calle">Este caso tiene víctimas reales.</p>`,
    parrafo(d.C),
    d.S && `<h3>Lo que se sabe</h3>${parrafo(d.S)}`,
    d.P && `<p class="l-calle"><b>Para seguir pensando.</b> ${esc(d.P)}</p>`,
    esquema(ESQUEMAS[e.i]),
  ].filter(Boolean).join(""),
  notasLectura: (e, d) => [d.sc && "El resumen aún no se ha comparado con el documento original.", d.rv && "Algunas cifras del texto no aparecen en la referencia de Wikipedia enlazada.",
    e.uf && "Fuente única localizada: conviene buscar otras.", d.fd && "Fuentes por reforzar: proceden de prensa, turismo o páginas divulgativas."],
  voz: (e, d) => [e.d, "Lo que se cuenta.", d.C, "Lo que se sabe.", d.S, d.P],

  // ---------- juego «¿Verdad o cuento?» ----------
  veredicto: {
    titulo: "¿Verdad o cuento?", icono: "scale", texto: "¿Pasó de verdad, es una leyenda o fue un engaño? Diez casos.", faceta: "v",
    grupo: REAL, reparto: [["real", 4], ["leyenda", 3], ["engaño", 3]],
    opciones: [["real", "Ocurrió de verdad"], ["leyenda", "Es una leyenda"], ["engaño", "Fue un engaño o un mito inventado"]],
    relato: (e, d) => d.C, solucion: (e, d) => d.S,
  },

  // ---------- noche de historias ----------
  enRelatos: (e) => e.hn,
  relato: (e, d) => ({ parrafos: [d.C], pregunta: "¿Y qué hay de cierto?", respuesta: d.S }),
};
