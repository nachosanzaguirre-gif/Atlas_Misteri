// Service worker de la plantilla de atlas.
// - Código y datos: precargados al instalar ("app shell") y servidos con «red primero»: con conexión siempre llega
//   la versión nueva (nunca código viejo de la caché) y sin conexión se usa la copia guardada.
// - Fotos de Wikimedia y teselas de los mapas: stale-while-revalidate con límite de entradas.
const VERSION = "2026.12.28-4";
const SHELL = `atlas-shell-${VERSION}`;
const FOTOS = "atlas-fotos";
const TESELAS = "atlas-teselas";
const LIMITE = { [FOTOS]: 900, [TESELAS]: 1500 };
const PROVINCIA = "atlas-provincia";   // fotos (y teselas IGN) descargadas a propósito para usar sin conexión: sin límite automático

const ARCHIVOS = [
  "./", "index.html", "manifest.webmanifest", "css/app.css", "css/relatos.css",
  "js/main.js", "js/store.js", "js/data.js", "js/usuario.js", "js/ui.js", "js/navegacion.js", "js/movil.js", "js/portada.js", "js/personalizar.js", "js/iconos.js", "js/mapa.js", "js/filtros.js", "js/lista.js",
  "js/ficha.js", "js/visor.js", "js/pase.js", "js/galeria.js", "js/extras.js", "js/buscador.js",
  "js/config.js", "js/db.js", "js/mis.js", "js/rutas.js", "js/perfil.js", "js/imprimir.js", "js/exportar.js", "js/diario.js",
  "js/comparador.js", "js/stats.js", "js/tarjeta.js", "js/planificador.js",
  "js/rutasmapa.js", "js/historia.js", "data/wikidata_extra.json", "js/clima.js", "js/vista3d.js", "js/viaje.js", "js/accesibilidad.js", "js/advocacion.js", "data/advocacion.json", "js/quiz.js", "atlas/atlas.js", "atlas/textos.js", "atlas/glosario.js", "js/calor.js", "js/tour.js", "js/cerca.js", "js/localidades.js", "js/fotos.js", "js/misfotos.js", "js/lugares.js", "js/audioguia.js", "js/guiada.js", "js/detalle.js", "js/juegos.js", "js/tiempo.js", "js/cronicas.js", "js/lectura.js", "js/calorceldas.js", "js/enlaces.js", "atlas/propio.js", "atlas/esquemas.js", "icons/misterio.svg", "data/detalle.json", "data/revision_documental.json", "js/wikipedia.js", "lib/qrcode/qrcode.js", "lib/heat/leaflet-heat.js", "data/cobertura.json",
  "lib/leaflet/leaflet.js", "lib/leaflet/leaflet.css", "lib/markercluster/leaflet.markercluster.js",
  "data/elementos.json", "data/provincias.json", "data/rutas.json", "data/localidades.json", "data/galeria.json",
  "fonts/barlow-condensed-latin-600-normal.woff2", "fonts/barlow-condensed-latin-700-normal.woff2", "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-500-normal.woff2", "fonts/barlow-latin-600-normal.woff2", "fonts/jetbrains-mono-latin-400-normal.woff2", "fonts/jetbrains-mono-latin-700-normal.woff2",
  "icons/icono.svg", "icons/icono-192.png", "icons/icono-512.png",
];

self.addEventListener("install", (ev) => {
  // cache: "reload" salta la caché HTTP del navegador, para no guardar en el shell una copia vieja
  ev.waitUntil(caches.open(SHELL).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  // Borra lo guardado por versiones anteriores (las fotos, las teselas y lo descargado por provincia se conservan)
  ev.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => ![SHELL, FOTOS, TESELAS, PROVINCIA].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** Borra las entradas más antiguas de una caché si pasa del límite. */
async function recortar(nombre) {
  const c = await caches.open(nombre);
  const ks = await c.keys();
  for (let i = 0; i < ks.length - LIMITE[nombre]; i++) await c.delete(ks[i]);
}

/** Devuelve la copia guardada y la actualiza en segundo plano. */
async function swr(ev, nombre) {
  const c = await caches.open(nombre);
  const guardada = await c.match(ev.request);
  const red = fetch(ev.request);
  // La actualización de caché forma parte de la vida del evento: no se deja
  // una escritura ni el recorte ejecutándose como promesas desligadas.
  const actualizacion = red.then(async (r) => {
    if (r.ok) {
      await c.put(ev.request, r.clone());
      await recortar(nombre);
    }
  }).catch((e) => console.warn("No se pudo actualizar la caché", nombre, e));
  ev.waitUntil(actualizacion);
  if (guardada) return guardada;
  return red.catch(() => Response.error());
}

/** Lo descargado para usar sin conexión tiene prioridad; si no está, stale-while-revalidate normal. */
async function primeroProvincia(ev, nombre) {
  const p = await (await caches.open(PROVINCIA)).match(ev.request);
  return p || swr(ev, nombre);
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "upload.wikimedia.org") return ev.respondWith(primeroProvincia(ev, FOTOS));
  if (/(^|\.)ign\.es$|tile\.openstreetmap\.org$/.test(url.hostname)) return ev.respondWith(primeroProvincia(ev, TESELAS));
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/fotos/")) return ev.respondWith(primeroProvincia(ev, FOTOS));
  // Código y datos: red primero (revalidando con el servidor), y la caché solo sin conexión.
  // Navegación sin conexión -> index.html
  ev.respondWith(fetch(req, { cache: "no-cache" }).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(SHELL).then((c) => c.put(req, copia)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r ||
    (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
