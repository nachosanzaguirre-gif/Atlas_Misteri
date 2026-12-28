// Galería completa de un elemento: todas las fotos, planos y documentos libres de su categoría en Wikimedia Commons.
// Se consulta Commons en directo al abrirla (no se guarda nada en el repositorio), así que siempre está al día.
// Cada fichero lleva su autor, su licencia y el enlace a su página; lo que no tiene licencia libre reconocible no se muestra.
import { estado, on } from "./store.js";
import { esc, urlImagen, urlCommons } from "./data.js";
import { abrirCapa } from "./ui.js";
import { abrirVisor } from "./visor.js";

const API = "https://commons.wikimedia.org/w/api.php";
const POR_PAGINA = 50;
const LIBRE = /^(CC BY|CC0|Public domain|PDM|PD|Copyrighted free use|GFDL|Attribution|No restrictions|FAL)/i;
const NO_LIBRE = /(\bNC\b|-NC|NonCommercial|\bND\b|-ND|NoDerivs)/i;
// Planos y dibujos: se reconocen por el nombre del fichero («primer plano» es una foto)
const PLANO = "/plano|planta|floor ?plan|ground ?plan|alzado|al[çc]at|secci[oó]n|croquis|dibujo|grabado|engraving|drawing/i";
const SECCIONES = [
  ["fotos", "Fotos", `-filetype:office -filetype:drawing -filetype:video -filetype:audio`],
  ["planos", "Planos y dibujos", `-filetype:office -intitle:"primer plano" intitle:${PLANO}`],
  ["documentos", "Documentos", `filetype:office`],
];

let categorias = null, cargando = null;
async function cargarCategorias() {
  if (!categorias) {
    cargando ||= fetch("data/galeria.json").then((r) => { if (!r.ok) throw new Error("galeria.json"); return r.json(); });
    try { categorias = (await cargando).e; } finally { cargando = null; }
  }
  return categorias;
}

const texto = (html) => new DOMParser().parseFromString(html || "", "text/html").body.textContent.replace(/\s+/g, " ").trim();
const urlSegura = (u) => (/^(https?:)?\/\//.test(u || "") ? u.replace(/^\/\//, "https://") : "");

async function pedir(params, senal, intentos = 3) {
  const q = new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params });
  for (let n = 1; ; n++) {
    const r = await fetch(`${API}?${q}`, { signal: senal });
    if (r.ok) {
      const d = await r.json();
      if (d.error) throw new Error(d.error.info);
      return d;
    }
    if (r.status !== 429 || n >= intentos) throw new Error(r.status === 429 ? "limite" : "HTTP " + r.status);
    const espera = Math.min(+r.headers.get("retry-after") || 3, 15);   // Commons limita la velocidad: se espera lo que pide
    await new Promise((ok) => setTimeout(ok, espera * 1000));
  }
}

/** Pasa una página de la API al formato que usan urlImagen y el visor. Devuelve null si no tiene licencia libre. */
export function fichero(p) {
  const ii = p.imageinfo?.[0];
  if (!ii) return null;
  const m = ii.extmetadata || {}, lic = texto(m.LicenseShortName?.value);
  if (!LIBRE.test(lic) || NO_LIBRE.test(lic)) return null;
  const h = /\/commons\/(?:thumb\/)?([0-9a-f]\/[0-9a-f]{2})\//.exec(ii.url)?.[1];
  if (!h) return null;
  const f = p.title.replace(/^File:/, "").replace(/ /g, "_");
  return {
    f, h, w: ii.width, mime: ii.mime, mini: urlSegura(ii.thumburl),
    n: f.replace(/_/g, " ").replace(/\.[a-z0-9]+$/i, ""),
    a: (texto(m.Attribution?.value) || texto(m.Artist?.value) || "Autor no indicado").slice(0, 160),
    lic, licu: urlSegura(m.LicenseUrl?.value), d: texto(m.ImageDescription?.value).slice(0, 400), o: p.index ?? 0,
  };
}

async function buscar(cat, filtro, desde, senal, directa) {
  const c = cat.replace(/"/g, '\\"');
  const d = await pedir({
    action: "query", generator: "search", gsrnamespace: "6", gsrlimit: POR_PAGINA, gsroffset: desde, gsrinfo: "totalhits",
    gsrsearch: `${directa ? "incategory" : "deepcat"}:"${c}" ${filtro}`,
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "330",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Attribution|ImageDescription",
  }, senal);
  const pags = (d.query?.pages || []).sort((a, b) => a.index - b.index);
  return { fs: pags.map(fichero).filter(Boolean), total: d.query?.searchinfo?.totalhits, sigue: d.continue?.gsroffset ?? null };
}

const credito = (x) => `${esc(x.a)} · ${x.licu ? `<a href="${esc(x.licu)}" target="_blank" rel="noopener license">${esc(x.lic)}</a>` : esc(x.lic)} · <a href="${esc(urlCommons(x))}" target="_blank" rel="noopener">Commons</a>`;

function abrir(e, cat) {
  const { capa, cuerpo } = abrirCapa("fotos-elemento", esc(e.n));
  const urlCat = "https://commons.wikimedia.org/wiki/Category:" + encodeURIComponent(cat.replace(/ /g, "_"));
  cuerpo.innerHTML = `
    <div class="fe-barra" role="tablist">${SECCIONES.map(([id, t]) => `<button class="btn chico" role="tab" data-sec="${id}" aria-selected="false">${t} <span class="num"></span></button>`).join("")}</div>
    <p class="fe-nota">Ficheros con licencia libre de la categoría <a href="${esc(urlCat)}" target="_blank" rel="noopener">«${esc(cat)}»</a> de Wikimedia Commons y sus subcategorías. Pueden incluir partes de otras épocas.</p>
    <div class="fe-lista" aria-live="polite"></div>
    <div class="fe-pie"></div>`;
  const lista = cuerpo.querySelector(".fe-lista"), pie = cuerpo.querySelector(".fe-pie");
  const corte = new AbortController();
  new MutationObserver((_, o) => { if (!capa.isConnected) { corte.abort(); o.disconnect(); } }).observe(document.body, { childList: true });
  const datos = Object.fromEntries(SECCIONES.map(([id, , filtro]) => [id, { filtro, fs: [], sigue: 0, directa: false, ocupado: false, error: "" }]));
  let actual = "fotos";

  function pintar() {
    const s = datos[actual];
    cuerpo.querySelectorAll("[data-sec]").forEach((b) => {
      const x = datos[b.dataset.sec], on = b.dataset.sec === actual;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", on);
      b.querySelector(".num").textContent = x.total === undefined ? "" : x.total.toLocaleString("es");
    });
    lista.innerHTML = s.fs.map((x, k) => {
      const doc = actual === "documentos";
      const src = doc || !/^image\/(jpeg|png|gif|webp|tiff|svg)/.test(x.mime) ? x.mini : urlImagen(x, 330);
      const img = `<img loading="lazy" decoding="async" crossorigin="anonymous" src="${esc(src)}" alt="${esc(x.n)}">`;
      return `<figure>${doc ? `<a class="fe-img" href="${esc(urlCommons(x))}" target="_blank" rel="noopener">${img}</a>` : `<button class="fe-img" data-k="${k}" aria-label="Ampliar: ${esc(x.n)}">${img}</button>`}
        <figcaption><b title="${esc(x.d || x.n)}">${esc(x.n)}</b><span>${credito(x)}</span></figcaption></figure>`;
    }).join("");
    pie.innerHTML = s.ocupado ? `<span class="fe-estado">Consultando Wikimedia Commons…</span>`
      : s.error ? `<span class="fe-estado">${s.error}</span><button class="btn chico" data-mas>Reintentar</button>`
      : s.sigue !== null ? `<button class="btn chico" data-mas>Cargar más</button>`
      : s.fs.length ? "" : `<span class="fe-estado">No hay ${actual === "fotos" ? "fotos" : actual === "planos" ? "planos ni dibujos" : "documentos"} con licencia libre en esta categoría.</span>`;
    const mas = pie.querySelector("[data-mas]");
    if (mas) mas.onclick = () => cargar(actual);
  }

  async function cargar(id) {
    const s = datos[id];
    if (s.ocupado || s.sigue === null) return;
    s.ocupado = true; s.error = ""; pintar();
    try {
      let r = await buscar(cat, s.filtro, s.sigue, corte.signal, s.directa);
      // Una categoría con demasiadas subcategorías no admite la búsqueda en profundidad: se mira solo la propia categoría
      if (id === "fotos" && !s.directa && !s.fs.length && !r.fs.length && r.sigue === null) {
        for (const x of Object.values(datos)) x.directa = true;
        r = await buscar(cat, s.filtro, 0, corte.signal, true);
      }
      const ya = new Set(s.fs.map((x) => x.f));
      s.fs.push(...r.fs.filter((x) => !ya.has(x.f)));
      s.sigue = r.sigue;
      if (r.total !== undefined) s.total = r.total;
      else if (r.sigue === null) s.total = s.fs.length;
    } catch (err) {
      if (err.name === "AbortError") return;
      s.error = !navigator.onLine ? "Sin conexión: esta galería necesita internet." : err.message === "limite" ? "Commons está limitando las consultas. Espera un minuto." : "No se pudo consultar Commons.";
    }
    s.ocupado = false;
    if (capa.isConnected) pintar();
  }

  cuerpo.querySelector(".fe-barra").onclick = (ev) => {
    const b = ev.target.closest("[data-sec]");
    if (!b) return;
    actual = b.dataset.sec; cuerpo.scrollTop = 0; pintar();
    if (!datos[actual].fs.length) cargar(actual);
  };
  lista.onclick = (ev) => {
    const b = ev.target.closest("button[data-k]");
    if (b) abrirVisor(datos[actual].fs[+b.dataset.k]);
  };
  cargar("fotos");
}

export function iniciarFotos() {
  on("fichaPintada", async ({ i, cont }) => {
    const e = estado.datos.elementos[i], ficha = cont.closest(".ficha");
    if (ficha.querySelector(".fe-abrir")) return;   // «fichaPintada» se repite al cambiar «Mis marcas»
    let cat;
    try { cat = (await cargarCategorias())[e.i]; } catch { return; }
    if (!cat || !ficha.isConnected || ficha.querySelector(".fe-abrir")) return;
    const b = document.createElement("button");
    b.className = "btn chico fe-abrir"; b.textContent = "Ver todas las fotos, planos y documentos";
    b.onclick = () => abrir(e, cat);
    ficha.querySelector(".cuerpo .enlaces").before(b);
  });
}
