// «Cerca de mí», «Sorpréndeme», rutas, estadísticas y créditos.
import { CONFIG } from "./config.js";
import { estado, emit, on } from "./store.js";
import { esc } from "./data.js";
import { abrirCapa, aviso, mostrarPestana, estadoPanel, esMovil } from "./ui.js";
import { aplicar, fijar } from "./filtros.js";
import { marcarYo, quitarMarcaLugar } from "./mapa.js";
import { ATLAS } from "../atlas/atlas.js";
import { retrato, acerca, creditos } from "../atlas/textos.js";

export function iniciarExtras() {
  document.getElementById("b-cerca").onclick = cercaDeMi;
  document.getElementById("b-azar").onclick = sorprendeme;
  on("pedirUbicacion", cercaDeMi);
  on("accion", (a) => {
    if (a === "cerca") cercaDeMi();
    else if (a === "azar") sorprendeme();
    else if (a === "creditos") abrirCreditos();
    else if (a === "acerca") acercaDe();
  });
  // Elegir una ruta desde la ficha: filtra sus elementos, la dibuja y ordena por parada
  on("elegirRuta", (z) => {
    fijar({ z: String(z) });
    estado.orden = "ruta"; document.getElementById("orden").value = "ruta"; aplicar();
    const conTrazado = estado.datos.rutas.some((r) => r.z === z);
    emit("rutaElegida", conTrazado ? z : null);          // las rutas se dibujan y abren su tarjeta
    if (!conTrazado) emit("encuadrar");                   // las comarcas sin trazado: solo filtro y vista
    mostrarPestana("lista"); if (esMovil()) estadoPanel("minimo");   // en el móvil, que se vea la ruta
    // La tarjeta de la ruta (rutasmapa.js) ya ofrece el pase de fotos: sin aviso que la tape
  });
}

/** Ordena los resultados por distancia a la posición del usuario. */
function cercaDeMi() {
  if (!navigator.geolocation) { aviso("Este navegador no da la ubicación"); return; }
  aviso("Buscando tu ubicación…", 1500);
  navigator.geolocation.getCurrentPosition((p) => {
    estado.origen = [p.coords.latitude, p.coords.longitude];
    estado.lugar = { n: "ti", sub: "", la: p.coords.latitude, lo: p.coords.longitude, yo: true };
    quitarMarcaLugar();
    estado.orden = "distancia"; document.getElementById("orden").value = "distancia";
    aplicar();
    marcarYo(p.coords.latitude, p.coords.longitude, p.coords.accuracy);
    mostrarPestana("lista"); if (estadoPanel() === "minimo") estadoPanel("medio");
    const e = estado.datos.elementos[estado.filtrados[0]];
    if (e) aviso(`El más cercano: ${e.n} (${e._dist.toFixed(1)} km)`, 4000);
  }, (err) => {
    aviso(err.code === 1 ? "Permiso de ubicación denegado" : "No se pudo obtener la ubicación");
    if (estado.orden === "distancia") { estado.orden = "nombre"; document.getElementById("orden").value = "nombre"; }
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
}

/** Abre un elemento al azar con foto, dentro de los filtros actuales. */
function sorprendeme() {
  const E = estado.datos.elementos;
  const con = estado.filtrados.filter((i) => E[i].f);
  const lista = con.length ? con : estado.filtrados;
  if (!lista.length) { aviso("No hay resultados con estos filtros"); return; }
  emit("seleccion", { i: lista[Math.floor(Math.random() * lista.length)], origen: "azar" });
}

/** «Acerca de»: autor, contacto y qué es el atlas. */
function acercaDe() {
  const { elementos: E } = estado.datos;
  const { cuerpo, cerrar } = abrirCapa("acerca", "Acerca de");
  cuerpo.innerHTML = `<div class="texto">
    <div class="autor">
      <img src="${retrato.src}" width="${retrato.ancho || 200}" height="${retrato.alto || 240}" alt="${retrato.alt}">
      <div><h3>${esc(CONFIG.AUTOR)}</h3><p>Autor del ${ATLAS.nombreLargo}</p>
        ${CONFIG.CORREO_AUTOR ? `<p><a class="btn" href="mailto:${esc(CONFIG.CORREO_AUTOR)}?subject=${encodeURIComponent(ATLAS.asunto || ATLAS.nombre)}">✉ Escribir</a></p>
        <p class="correo"><a href="mailto:${esc(CONFIG.CORREO_AUTOR)}">${esc(CONFIG.CORREO_AUTOR)}</a></p>` : ""}</div>
    </div>
    ${acerca(E.length.toLocaleString("es"), E, CONFIG)}
    ${ATLAS.asunto ? "" : `<p>¿Has visto un error o tienes una foto mejor? ${CONFIG.CORREO_AUTOR ? "Escribe al correo de arriba o usa" : "Usa"} las opciones de sugerencia de cada ficha.</p>`}
    <p><button class="btn chico" data-a="creditos">Créditos y licencias</button></p>
    <p class="nota-peq">Versión <span class="num">${CONFIG.VERSION}</span>. ${retrato.nota}</p></div>`;
  cuerpo.querySelector('[data-a="creditos"]').onclick = () => { cerrar(); abrirCreditos(); };
}

/** Créditos, fuentes y licencias. */
function abrirCreditos() {
  const { elementos: E, tablas: T, version, generado } = estado.datos;
  const { cuerpo } = abrirCapa("creditos", "Créditos y licencias");
  cuerpo.insertAdjacentHTML("afterbegin", `<p class="nota-peq">Versión de la aplicación: <b class="num">${CONFIG.VERSION}</b></p>`);
  const lic = new Map();
  for (const e of E) if (e.f) lic.set(e.l, (lic.get(e.l) || 0) + 1);
  const filasLic = [...lic].sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `<tr><td><a href="${T.licurl[l] || "#"}" target="_blank" rel="noopener license">${esc(T.lic[l])}</a></td><td class="num">${n.toLocaleString("es")}</td></tr>`).join("");
  const fu = new Map(); for (const e of E) fu.set(e.fu, (fu.get(e.fu) || 0) + 1);
  cuerpo.innerHTML = `<div class="texto">
    ${creditos.introduccion({ n: E.length.toLocaleString("es"), version: esc(version), generado: esc(generado) })}
    <h3>Fotografías</h3>
    ${creditos.fotos}
    <table class="lic"><tbody>${filasLic}</tbody></table>
    <h3>Datos</h3>
    ${creditos.datos}
    <p>Origen de los elementos: ${[...fu].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(T.fuente[k])} (<span class="num">${n}</span>)`).join(" · ")}.</p>
    ${creditos.exclusiones}
    <h3>Mapas</h3>
    ${creditos.mapas}
    <h3>Avisos</h3>
    ${creditos.avisos}
  </div>`;
}

