// Código y datos: red primero, y la copia guardada si no hay conexión. Fotos y teselas: copia guardada primero, con límite.
const VERSION = "10", SHELL = `misterio-${VERSION}`, FOTOS = "misterio-fotos", TESELAS = "misterio-teselas", LIMITE = { [FOTOS]: 900, [TESELAS]: 800 };
const ARCHIVOS = ["/", "/css/app.css", "/js/main.js", "/js/datos.js", "/js/mapa.js", "/js/ficha.js", "/js/vistas.js", "/js/juegos.js", "/js/esquemas.js",
  "/lib/leaflet/leaflet.js", "/lib/leaflet/leaflet.css", "/lib/markercluster/leaflet.markercluster.js", "/lib/markercluster/MarkerCluster.css",
  "/data/casos.json", "/data/detalle.json", "/data/rutas.json", "/data/provincias.json", "/icons/sprite.svg", "/icons/icono.svg", "/icons/misterio.svg", "/manifest.webmanifest",
  "/fonts/barlow-latin-400-normal.woff2", "/fonts/barlow-latin-500-normal.woff2", "/fonts/barlow-latin-600-normal.woff2", "/fonts/barlow-condensed-latin-600-normal.woff2",
  "/fonts/barlow-condensed-latin-700-normal.woff2", "/fonts/jetbrains-mono-latin-400-normal.woff2", "/fonts/jetbrains-mono-latin-700-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("misterio-") && ![SHELL, FOTOS, TESELAS].includes(n)).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
async function guardada(e, nombre) {
  const c = await caches.open(nombre), g = await c.match(e.request);
  if (g) return g;
  const r = await fetch(e.request);
  // Las respuestas opacas (sin CORS) tienen estado 0: se guardan para verlas sin conexión
  if (r.ok || r.type === "opaque") e.waitUntil(c.put(e.request, r.clone()).then(async () => { const k = await c.keys(); for (let i = 0; i < k.length - LIMITE[nombre]; i++) await c.delete(k[i]); }));
  return r;
}
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname) || u.pathname.startsWith("/fotos/")) return e.respondWith(guardada(e, FOTOS));
  if (/(^|\.)ign\.es$|tile\.openstreetmap\.org$/.test(u.hostname)) return e.respondWith(guardada(e, TESELAS));
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(SHELL).then((c) => c.put(e.request, k))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? caches.match("/") : Response.error())));
});
