// Introducciones de los artículos de Wikipedia: se piden en directo, se enseñan en la ficha y las lee la audioguía.
// El texto es de Wikipedia (CC BY-SA 4.0): siempre se muestra con el enlace al artículo y a la licencia.
import { estado, on } from "./store.js";
import { esc } from "./data.js";

export const IDIOMAS = { es: "", ca: " en catalán", gl: " en gallego", eu: " en euskera" };
const LARGO_FICHA = 1500;
const intros = new Map();            // url del artículo -> introducción ("" si no tiene)

/** Idioma de un enlace de Wikipedia ("" si no lo es o no lo mostramos). */
export function idiomaWiki(u) {
  const l = (u || "").match(/^https:\/\/(\w+)\.wikipedia\.org\/wiki\/./)?.[1];
  return l in IDIOMAS ? l : "";
}
const titulo = (u) => decodeURIComponent(u.split("/wiki/")[1].split("#")[0]).replace(/_/g, " ");
/** Introducción ya descargada: texto, "" si el artículo no tiene, undefined si no se ha pedido. */
export const intro = (u) => intros.get(u);

/** Quita avisos de «véase», notas, paréntesis vacíos y espacios sobrantes. */
const limpiar = (t) => t.replace(/\u200b/g, "").replace(/^\s*Para (?:ver )?otr[oa]s [^\n]*(?:véase|véanse)[^\n]*\n/i, "").replace(/\[[^\]]*\]/g, "").replace(/\(\s*[,;]?\s*\)/g, "").replace(/[ \t]+/g, " ").replace(/ ([,.;:])/g, "$1").replace(/\s*\n\s*/g, "\n").trim();

/** Recorta por el final de una frase. */
export function recortar(t, largo) {
  if (t.length <= largo) return t;
  const c = t.slice(0, largo), p = c.lastIndexOf(". ");
  return p > largo / 4 ? c.slice(0, p + 1) : c.slice(0, c.lastIndexOf(" ")) + "…";
}

/** Descarga las introducciones que falten, en grupos de 20 por idioma. Sin conexión o con error, se queda sin ellas. */
export async function pedirIntros(urls) {
  const faltan = [...new Set(urls)].filter((u) => idiomaWiki(u) && !intros.has(u));
  for (const l of Object.keys(IDIOMAS)) {
    const mias = faltan.filter((u) => idiomaWiki(u) === l);
    for (let k = 0; k < mias.length; k += 20) {
      const grupo = mias.slice(k, k + 20);
      const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", prop: "extracts", exintro: "1", explaintext: "1",
        exlimit: "20", redirects: "1", titles: grupo.map(titulo).join("|") });
      try {
        const r = await fetch(`https://${l}.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(12000) });
        if (!r.ok) return;
        const d = (await r.json()).query, cambio = new Map([...(d.normalized || []), ...(d.redirects || [])].map((x) => [x.from, x.to]));
        const textos = new Map(d.pages.map((p) => [p.title, p.extract || ""]));
        for (const u of grupo) { let t = titulo(u); for (let n = 0; n < 3 && cambio.has(t); n++) t = cambio.get(t); intros.set(u, limpiar(textos.get(t) || "")); }
      } catch { return; }
    }
  }
}

/** Pone el texto en la ficha, debajo de la descripción, si el elemento sigue abierto. */
export function iniciarWikipedia() {
  on("fichaPintada", async ({ i, cont }) => {
    const e = estado.datos.elementos[i], l = idiomaWiki(e.wp), hueco = cont.closest(".cuerpo")?.querySelector(".ficha-wiki");
    if (!l || !hueco || hueco.childElementCount) return;      // «fichaPintada» se repite al cambiar las marcas
    if (!intros.has(e.wp)) {
      await new Promise((ok) => setTimeout(ok, 250));         // al pasar fichas deprisa no se pide cada una
      if (!hueco.isConnected) return;
      await pedirIntros([e.wp]);
    }
    const t = recortar(intros.get(e.wp) || "", LARGO_FICHA);
    if (t.length < 40 || !hueco.isConnected || hueco.childElementCount) return;
    hueco.innerHTML = `<h3 class="sub">Según Wikipedia${IDIOMAS[l]}</h3>
      <div class="fw-texto" lang="${l}">${t.split("\n").map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <button class="enlace fw-mas" aria-expanded="false" hidden>Leer más</button>
      <p class="nota-peq">Texto de <a href="${esc(e.wp)}" target="_blank" rel="noopener">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener license">CC BY-SA 4.0</a></p>`;
    const caja = hueco.querySelector(".fw-texto"), mas = hueco.querySelector(".fw-mas");
    mas.hidden = caja.clientHeight > 0 && caja.scrollHeight <= caja.clientHeight + 4;
    mas.onclick = () => { const a = caja.classList.toggle("abierto"); mas.textContent = a ? "Leer menos" : "Leer más"; mas.setAttribute("aria-expanded", a); };
  });
}
