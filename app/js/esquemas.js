// Esquemas propios, dibujados en SVG. Son explicativos: no están a escala.
const t = (x, y, s, a = "middle", c = "") => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${s}</text>`;
const svg = (h, b) => `<svg viewBox="0 0 360 ${h}" role="img">${b}</svg>`;
const flecha = (x1, y1, x2, y2, c = "cian") => { const a = Math.atan2(y2 - y1, x2 - x1), p = (d) => `${x2 - 9 * Math.cos(a + d)},${y2 - 9 * Math.sin(a + d)}`; return `<path class="li ${c}" d="M${x1},${y1}L${x2},${y2}M${p(.5)}L${x2},${y2}L${p(-.5)}"/>`; };
const caja = (x, y, w, h, c = "") => `<rect class="ca ${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`;

export const ESQUEMAS = {
  galdar: ["Por qué un misil parece un ovni gigante", svg(200,
    `<path class="tierra" d="M0,176Q180,128 360,176V200H0z"/><circle class="sol" cx="24" cy="186" r="15"/><path class="luz" d="M30,176L252,30L300,66z"/>
     <circle class="halo" cx="262" cy="48" r="32"/><circle class="halo" cx="262" cy="48" r="18"/>${t(222, 26, "gases del motor", "end")}${t(222, 40, "a gran altura", "end")}
     ${flecha(300, 144, 276, 78, "ambar")}${t(306, 160, "Canarias")}${t(306, 173, "ya es de noche", "middle", "peq")}${t(84, 96, "el sol, bajo el horizonte,", "middle", "peq")}${t(84, 108, "aún ilumina lo alto", "middle", "peq")}`)],
  "san-borondon": ["Cómo puede aparecer una isla que no está", svg(180,
    `<path class="agua" d="M0,146H360V180H0z"/><path class="tierra" d="M262,146L292,112L322,146z"/>${t(292, 164, "isla o nube real")}
     <path class="fantasma" d="M262,66L292,32L322,66z"/>${t(292, 84, "imagen que ves")}<path class="li cian" d="M44,136Q170,34 280,124"/><path class="li punt" d="M44,136L280,52"/>
     <circle class="sol" cx="40" cy="138" r="6"/>${t(40, 164, "observador")}${t(130, 34, "aire cálido", "middle", "peq")}${t(158, 139, "aire frío: la luz se curva", "middle", "peq")}`)],
  "fuentes-tamaricas": ["La idea del sifón: llenar, vaciar y esperar", svg(210,
    `<path class="tierra" d="M0,20H360V210H0z"/><path class="agua" d="M50,84H170V150Q110,172 50,150z"/><path class="hueco" d="M50,40Q110,18 170,40V150Q110,172 50,150z"/>
     <path class="tubo" d="M166,142H200V72Q200,56 216,56Q232,56 232,72V178H310"/><path class="agua" d="M306,168H352V190H306z"/>${flecha(110, 4, 110, 34)}${t(150, 14, "entra agua sin parar", "start", "peq")}
     ${t(110, 116, "cavidad")}${t(216, 46, "codo", "middle", "peq")}${t(328, 160, "fuente")}${t(180, 203, "Al llegar al codo, se vacía de golpe. Luego vuelve a llenarse.", "middle", "peq")}`),
    "Es la explicación general de los manantiales intermitentes. En La Reana no se ha podido predecir el ritmo."],
  guadiana: ["El río no viaja bajo tierra: alimenta un depósito", svg(180,
    `<path class="tierra" d="M0,60Q90,40 180,62T360,58V180H0z"/><path class="agua" d="M0,112H360V152H0z"/>${flecha(60, 30, 60, 104)}${flecha(130, 34, 130, 104)}${flecha(262, 106, 262, 66, "verde")}
     ${t(95, 24, "el agua se filtra")}${t(262, 48, "los Ojos: rebosa")}${t(180, 137, "acuífero de La Mancha")}${flecha(330, 108, 330, 40, "rojo")}${t(326, 30, "pozos", "middle", "peq")}${t(180, 171, "Si los pozos sacan más de lo que entra, los Ojos se secan.", "middle", "peq")}`)],
  ardales: ["Datar una pintura sin tocarla", svg(170,
    `${caja(20, 30, 90, 90, "roca")}${caja(110, 30, 14, 90, "pint")}${caja(124, 30, 70, 90, "calc")}${t(65, 78, "roca")}${t(159, 78, "calcita")}${flecha(117, 146, 117, 124, "rojo")}${t(117, 160, "pigmento")}
     ${t(280, 48, "Se mide la costra:", "middle")}${t(280, 66, "uranio que se ha vuelto torio", "middle", "peq")}${t(280, 94, "La pintura está debajo,", "middle")}${t(280, 112, "así que es más antigua", "middle", "peq")}`),
    "La crítica principal: si la calcita ha perdido uranio, la fecha sale demasiado vieja."],
  "sagrada-familia": ["El cuadrado de Subirachs", `<div class="cuadrado">${[1, 14, 14, 4, 11, 7, 6, 9, 8, 10, 10, 5, 13, 2, 3, 15].map((n, i) => `<button type="button" data-n="${n}" aria-pressed="false" aria-label="${n}, casilla ${i + 1}">${n}</button>`).join("")}</div><p class="suma">Toca cuatro casillas: <b>0</b></p>`,
    "Repite el 10 y el 14, y faltan el 12 y el 16. Por eso suma 33 y no 34, como los cuadrados mágicos normales."],
  baldomera: ["Por qué una pirámide siempre se cae", svg(190,
    [[1, "mes 1"], [2, "mes 2"], [4, "mes 3"], [8, "mes 4"]].map(([n, m], f) => `${t(30, 38 + f * 40, m, "middle", "peq")}${Array.from({ length: n }, (_, i) => `<circle class="${f === 3 ? "sol" : "gente"}" cx="${210 + (i - (n - 1) / 2) * 34}" cy="${34 + f * 40}" r="9"/>`).join("")}`).join("") + t(200, 182, "Los intereses de los de arriba salen del dinero de los de abajo.", "middle", "peq"))],
  "motor-agua": ["Las cuentas del motor de agua", svg(150,
    `${caja(10, 40, 90, 50, "calc")}${t(55, 70, "agua")}${flecha(104, 65, 134, 65)}${caja(138, 40, 90, 50, "roca")}${t(183, 63, "hidrógeno")}${t(183, 78, "+ oxígeno", "middle", "peq")}${flecha(232, 65, 262, 65)}${caja(266, 40, 84, 50, "calc")}${t(308, 70, "agua")}
     ${t(118, 30, "hay que DAR energía", "middle", "rojo")}${t(248, 108, "devuelve, como mucho, la misma", "middle", "verde")}${t(180, 138, "Balance: cero en el mejor de los casos. La energía viene de otro sitio.", "middle", "peq")}`)],
  "cara-moro": ["Pareidolia: tres puntos bastan", svg(130,
    `<circle class="ca" cx="70" cy="60" r="42"/><circle class="sol" cx="55" cy="50" r="5"/><circle class="sol" cx="85" cy="50" r="5"/><path class="li ambar" d="M52,76H88"/><rect class="ca" x="150" y="20" width="64" height="80" rx="4"/><rect class="sol" x="162" y="38" width="12" height="12"/><rect class="sol" x="190" y="38" width="12" height="12"/><rect class="sol" x="172" y="72" width="20" height="28"/>
     <path class="tierra" d="M240,100Q262,30 292,34Q320,30 346,100z"/><circle class="sol" cx="282" cy="56" r="4"/><circle class="sol" cx="306" cy="58" r="4"/><path class="li ambar" d="M284,80Q294,74 306,80"/>${t(70, 122, "un círculo", "middle", "peq")}${t(182, 122, "una casa", "middle", "peq")}${t(294, 122, "un monte", "middle", "peq")}`),
    "El cerebro prefiere ver una cara de más antes que perderse una de verdad."],
};
ESQUEMAS["maltravieso"] = ESQUEMAS.ardales;
ESQUEMAS["belmez"] = ESQUEMAS["cara-moro"];
export function activarCuadrado(raiz) {
  const c = raiz.querySelector(".cuadrado"); if (!c) return;
  c.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.getAttribute("aria-pressed") === "false" && c.querySelectorAll('[aria-pressed="true"]').length === 4) return;
    b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "false");
    const s = [...c.querySelectorAll('[aria-pressed="true"]')], n = s.reduce((a, x) => a + +x.dataset.n, 0);
    raiz.querySelector(".suma").innerHTML = `${s.length < 4 ? `Llevas ${s.length} de 4` : n === 33 ? "¡La clave!" : "Prueba otras cuatro"}: <b>${n}</b>`;
  };
}
