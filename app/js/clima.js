// Tiempo y luz en la ficha: cálculo solar propio (salida, puesta, horas doradas y posición del sol, sin conexión)
// y previsión de 4 días de Open-Meteo (CC BY 4.0, uso no comercial, sin clave) que se pide solo al pulsar.
// No hay datos de orientación de portadas ni ábsides en el atlas: no se calcula a qué hora les da el sol.
import { estado, on } from "./store.js";
import { ATLAS } from "../atlas/atlas.js";

const RAD = Math.PI / 180;

/** Posición del sol (grados) para una fecha y un lugar: { elev, azim } con azimut desde el norte, en sentido horario.
 *  Algoritmo de baja precisión de NOAA/Meeus (error < 0,5° entre 1950 y 2050). */
export function posicionSol(fecha, la, lo) {
  const d = fecha.getTime() / 86400000 + 2440587.5 - 2451545.0;   // días desde J2000
  const g = (357.529 + 0.98560028 * d) * RAD;                     // anomalía media
  const q = 280.459 + 0.98564736 * d;                             // longitud media
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;                      // oblicuidad
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;       // tiempo sidéreo (horas)
  const H = ((gmst * 15 + lo) * RAD - ra);                        // ángulo horario
  const phi = la * RAD;
  const elev = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const azim = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { elev: elev / RAD, azim: (azim / RAD + 360) % 360 };
}

/** Salida, puesta y horas doradas de un día (búsqueda minuto a minuto alrededor de los cruces). */
export function diaSolar(fecha, la, lo) {
  const ini = new Date(fecha); ini.setHours(0, 0, 0, 0);
  const cruces = { salida: null, puesta: null, doradaFinManana: null, doradaIniTarde: null, mediodia: null };
  let prev = null, max = -90;
  for (let m = 0; m <= 1440; m += 2) {
    const t = new Date(ini.getTime() + m * 60000), { elev } = posicionSol(t, la, lo);
    if (prev !== null) {
      if (prev < -0.833 && elev >= -0.833) cruces.salida = t;
      if (prev >= -0.833 && elev < -0.833) cruces.puesta = t;
      if (prev < 6 && elev >= 6) cruces.doradaFinManana = t;
      if (prev >= 6 && elev < 6) cruces.doradaIniTarde = t;
    }
    if (elev > max) { max = elev; cruces.mediodia = t; }
    prev = elev;
  }
  cruces.alturaMax = max;
  return cruces;
}

const hora = (t) => (t ? t.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "—");
const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
const rumboTxt = (g) => RUMBOS[Math.round(g / 22.5) % 16];

// Códigos meteorológicos de la OMO (WMO) que usa Open-Meteo
const TIEMPO = { 0: ["☀️", "Despejado"], 1: ["🌤", "Casi despejado"], 2: ["⛅", "Nubes y claros"], 3: ["☁️", "Cubierto"], 45: ["🌫", "Niebla"], 48: ["🌫", "Niebla helada"],
  51: ["🌦", "Llovizna"], 53: ["🌦", "Llovizna"], 55: ["🌦", "Llovizna intensa"], 56: ["🌧", "Llovizna helada"], 57: ["🌧", "Llovizna helada"],
  61: ["🌧", "Lluvia débil"], 63: ["🌧", "Lluvia"], 65: ["🌧", "Lluvia fuerte"], 66: ["🌧", "Lluvia helada"], 67: ["🌧", "Lluvia helada"],
  71: ["🌨", "Nieve débil"], 73: ["🌨", "Nieve"], 75: ["❄️", "Nieve fuerte"], 77: ["🌨", "Granizo fino"], 80: ["🌦", "Chubascos"], 81: ["🌦", "Chubascos"], 82: ["⛈", "Chubascos fuertes"],
  85: ["🌨", "Chubascos de nieve"], 86: ["🌨", "Chubascos de nieve"], 95: ["⛈", "Tormenta"], 96: ["⛈", "Tormenta con granizo"], 99: ["⛈", "Tormenta con granizo"] };
const cache = new Map();

/** Previsión de Open-Meteo (se guarda 30 min en memoria por punto redondeado). */
export async function prevision(la, lo) {
  const k = la.toFixed(2) + "," + lo.toFixed(2), c = cache.get(k);
  if (c && Date.now() - c.t < 1800000) return c.d;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${la.toFixed(3)}&longitude=${lo.toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m` +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4";
  const r = await fetch(u);
  if (!r.ok) throw new Error("Open-Meteo " + r.status);
  const d = await r.json();
  cache.set(k, { t: Date.now(), d });
  return d;
}

export function iniciarClima() {
  if (ATLAS.clima === false) return;
  on("fichaPintada", ({ i, cont }) => {
    cont.closest(".cuerpo").querySelector(".ficha-luz")?.remove();
    const e = estado.datos.elementos[i];
    const hoy = new Date(), s = diaSolar(hoy, e.la, e.lo), ahora = posicionSol(hoy, e.la, e.lo);
    const div = document.createElement("section");
    div.className = "ficha-luz";
    div.innerHTML = `<h3 class="sub">Luz y tiempo</h3>
      <div class="luz-fila num">
        <span title="Salida del sol">🌅 ${hora(s.salida)}</span><span title="Puesta del sol">🌇 ${hora(s.puesta)}</span>
        <span title="Sol más alto">☀️ ${hora(s.mediodia)} · ${Math.round(s.alturaMax)}°</span></div>
      <p class="nota-peq">Luz dorada (sol por debajo de 6°): hasta las ${hora(s.doradaFinManana)} y desde las ${hora(s.doradaIniTarde)}.
        ${ahora.elev > 0 ? `Ahora el sol está a ${Math.round(ahora.elev)}° de altura, hacia el ${rumboTxt(ahora.azim)}.` : "Ahora es de noche."}
        No se conoce la orientación de la portada ni del ábside.</p>
      <div class="luz-prev"><button class="btn chico plano" data-a="prev">Ver la previsión del tiempo</button></div>`;
    div.querySelector('[data-a="prev"]').onclick = async (ev) => {
      const caja = div.querySelector(".luz-prev");
      ev.target.disabled = true; ev.target.textContent = "Consultando…";
      try {
        const d = await prevision(e.la, e.lo), dd = d.daily;
        const [ic, tx] = TIEMPO[d.current.weather_code] || ["", ""];
        caja.innerHTML = `<p><b>Ahora:</b> ${ic} ${tx}, <span class="num">${Math.round(d.current.temperature_2m)} °C</span>, viento <span class="num">${Math.round(d.current.wind_speed_10m)} km/h</span></p>
          <div class="dias">${dd.time.map((t, k) => { const [i2, t2] = TIEMPO[dd.weather_code[k]] || ["?", ""];
            return `<div title="${t2}"><b>${k === 0 ? "Hoy" : new Date(t + "T12:00").toLocaleDateString("es", { weekday: "short" })}</b><span class="ic">${i2}</span>
              <span class="num">${Math.round(dd.temperature_2m_min[k])}° / ${Math.round(dd.temperature_2m_max[k])}°</span><span class="num p">💧 ${dd.precipitation_probability_max[k] ?? "–"} %</span></div>`; }).join("")}</div>
          <p class="nota-peq">Previsión: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).</p>`;
      } catch {
        caja.innerHTML = '<p class="nota-peq">No se pudo consultar la previsión (¿sin conexión?).</p>';
      }
    };
    cont.closest(".cuerpo").querySelector(".ficha-despues").prepend(div);
  });
}
