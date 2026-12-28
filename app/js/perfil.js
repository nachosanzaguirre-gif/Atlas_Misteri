// Perfil de altitud de una línea (ruta), con elevaciones de Open-Meteo (Copernicus DEM GLO-90, CC BY 4.0).
// Uso no comercial gratuito: menos de 10.000 llamadas al día. Cada perfil es una sola llamada de hasta 100 puntos.
import { km } from "./data.js";

const cache = new Map();
export const ATRIBUCION_ELEVACION = 'Elevación: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Copernicus DEM GLO-90 (<a href="https://doi.org/10.5270/ESA-c5d3d65" target="_blank" rel="noopener">ESA</a>, CC BY 4.0)';

/** Reparte n puntos a lo largo de la línea, a distancias iguales. Devuelve [[lat, lon, kmAcumulado]]. */
function muestrear(linea, n) {
  const acum = [0];
  for (let k = 1; k < linea.length; k++) acum.push(acum[k - 1] + km(linea[k - 1][0], linea[k - 1][1], linea[k][0], linea[k][1]));
  const total = acum[acum.length - 1];
  if (linea.length < 2 || total === 0) return linea.map((p) => [p[0], p[1], 0]);
  const r = [];
  for (let j = 0, k = 1; j < n; j++) {
    const d = (total * j) / (n - 1);
    while (k < linea.length - 1 && acum[k] < d) k++;
    const t = (d - acum[k - 1]) / (acum[k] - acum[k - 1] || 1);
    r.push([linea[k - 1][0] + (linea[k][0] - linea[k - 1][0]) * t, linea[k - 1][1] + (linea[k][1] - linea[k - 1][1]) * t, d]);
  }
  return r;
}

/** Pide las altitudes. Devuelve [{ d, h }] o lanza un error. */
export async function altitudes(linea, n = 100) {
  const pts = muestrear(linea, Math.min(100, Math.max(2, n)));
  const clave = pts.map((p) => p[0].toFixed(4) + "," + p[1].toFixed(4)).join(";");
  if (cache.has(clave)) return cache.get(clave);
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${pts.map((p) => p[0].toFixed(5)).join(",")}&longitude=${pts.map((p) => p[1].toFixed(5)).join(",")}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("El servicio de elevación no responde (" + r.status + ")");
  const { elevation } = await r.json();
  const res = pts.map((p, k) => ({ d: p[2], h: elevation[k] }));
  cache.set(clave, res);
  return res;
}

/** Dibuja el perfil en SVG. 'paradas' = [{ d, nombre }] para marcar cada parada. */
export function svgPerfil(datos, paradas = []) {
  const W = 640, H = 170, ml = 42, mb = 22, mt = 10, mr = 8;
  const dmax = datos[datos.length - 1].d || 1;
  const hs = datos.map((p) => p.h), hmin = Math.min(...hs), hmax = Math.max(...hs);
  const lo = Math.floor((hmin - 20) / 100) * 100, hi = Math.ceil((hmax + 20) / 100) * 100;
  const X = (d) => ml + ((W - ml - mr) * d) / dmax, Y = (h) => mt + ((H - mt - mb) * (hi - h)) / (hi - lo || 1);
  const linea = datos.map((p, k) => `${k ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.h).toFixed(1)}`).join("");
  let sube = 0, baja = 0;
  for (let k = 1; k < hs.length; k++) { const dh = hs[k] - hs[k - 1]; if (dh > 0) sube += dh; else baja -= dh; }
  const marcasY = []; for (let h = lo; h <= hi; h += Math.max(100, Math.round((hi - lo) / 4 / 100) * 100)) marcasY.push(h);
  const pasoX = dmax > 200 ? 50 : dmax > 80 ? 20 : dmax > 30 ? 10 : 5, marcasX = []; for (let d = 0; d <= dmax; d += pasoX) marcasX.push(d);
  return `<figure class="perfil">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Perfil de altitud: de ${Math.round(hmin)} a ${Math.round(hmax)} metros en ${dmax.toFixed(0)} km">
      ${marcasY.map((h) => `<line x1="${ml}" x2="${W - mr}" y1="${Y(h)}" y2="${Y(h)}" class="rej"/><text x="${ml - 4}" y="${Y(h) + 4}" text-anchor="end">${h}</text>`).join("")}
      ${marcasX.map((d) => `<text x="${X(d)}" y="${H - 6}" text-anchor="middle">${d} km</text>`).join("")}
      <path d="${linea}L${X(dmax)},${Y(lo)}L${X(0)},${Y(lo)}Z" class="area"/>
      <path d="${linea}" class="linea"/>
      ${paradas.map((p, k) => { const h = datos.reduce((a, b) => (Math.abs(b.d - p.d) < Math.abs(a.d - p.d) ? b : a)).h; return `<circle cx="${X(p.d)}" cy="${Y(h)}" r="4" class="parada"><title>${k + 1}. ${p.nombre}</title></circle>`; }).join("")}
    </svg>
    <figcaption><span class="num">${Math.round(hmin)}–${Math.round(hmax)} m</span> · <span class="num">↗ ${Math.round(sube)} m ↘ ${Math.round(baja)} m</span> (en línea recta entre paradas, no por carretera) · ${ATRIBUCION_ELEVACION}</figcaption>
  </figure>`;
}

/** Km acumulados de cada vértice de la línea. */
export function kmAcumulados(linea) {
  const r = [0];
  for (let k = 1; k < linea.length; k++) r.push(r[k - 1] + km(linea[k - 1][0], linea[k - 1][1], linea[k][0], linea[k][1]));
  return r;
}
