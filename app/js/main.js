// Arranque de la aplicación: carga los datos e inicia cada módulo.
import { estado, emit } from "./store.js";
import { cargarDatos, cederTurno, prepararTextosEnReposo } from "./data.js";
import { iniciarUI, aviso } from "./ui.js";
import { iniciarMapa, prepararMapa } from "./mapa.js";
import { CONFIG } from "./config.js";
import { iniciarRutasMapa } from "./rutasmapa.js";
import { iniciarFiltros } from "./filtros.js";
import { iniciarLista } from "./lista.js";
import { iniciarFicha } from "./ficha.js";
import { iniciarPortada } from "./portada.js";
import { iniciarBuscador } from "./buscador.js";
import { iniciarPase } from "./pase.js";
import { iniciarNavegacion } from "./navegacion.js";
import { personalizar } from "./personalizar.js";
import { ATLAS } from "../atlas/atlas.js";
import { iniciarGaleria } from "./galeria.js";
import { iniciarExtras } from "./extras.js";
// Fase 2
import { iniciarMis } from "./mis.js";
import { iniciarRutas } from "./rutas.js";
import { iniciarDiario } from "./diario.js";
import { iniciarComparador } from "./comparador.js";
import { iniciarStats } from "./stats.js";
import { iniciarTarjeta } from "./tarjeta.js";
import { iniciarImprimir } from "./imprimir.js";
import { iniciarPlanificador } from "./planificador.js";
import { iniciarHistoria } from "./historia.js";
import { iniciarClima } from "./clima.js";
import { iniciarVista3d } from "./vista3d.js";
import { iniciarViaje } from "./viaje.js";
import { iniciarAccesibilidad } from "./accesibilidad.js";
import { iniciarAdvocacion } from "./advocacion.js";
import { iniciarQuiz } from "./quiz.js";
import { iniciarCalor } from "./calor.js";
import { iniciarTour } from "./tour.js";
import { iniciarCerca } from "./cerca.js";
import { iniciarLocalidades } from "./localidades.js";
import { iniciarFotos } from "./fotos.js";
import { iniciarMisFotos } from "./misfotos.js";
import { iniciarWikipedia } from "./wikipedia.js";
import { iniciarAudioguia } from "./audioguia.js";
import { iniciarGuiada } from "./guiada.js";
import { iniciarLugares } from "./lugares.js";
import { iniciarDetalle } from "./detalle.js";
import { iniciarTiempo } from "./tiempo.js";
import { iniciarCronicas } from "./cronicas.js";
import { iniciarLectura } from "./lectura.js";
import { traducir, irA, heredarCuaderno } from "./enlaces.js";
import { cargarDetalle, repuesto } from "./data.js";

async function arrancar() {
  // Direcciones de los atlas anteriores a la plantilla (#/caso/…)
  const viejo = traducir(location.hash);
  if (viejo) history.replaceState(null, "", viejo.hash || location.pathname);
  addEventListener("hashchange", (ev) => {
    const t = traducir(location.hash); if (!t) return;
    ev.stopImmediatePropagation();
    if (t.hash) location.replace(t.hash); else { history.replaceState(null, "", location.pathname); }
    if (estado.datos) irA(t);
  });
  // Si una imagen de Commons falla (límite de peticiones o sin red), se reintenta una vez y luego se usa la copia propia
  document.addEventListener("error", (ev) => {
    const img = ev.target; if (img.tagName !== "IMG" || img.dataset.fallo === "2") return;
    const copia = repuesto(img.currentSrc) || repuesto(img.src); if (!copia) return;
    if (!img.dataset.fallo) { img.dataset.fallo = "1"; const u = img.src; setTimeout(() => { if (img.src === u) { img.removeAttribute("src"); img.src = u; } }, 1200); return; }
    img.dataset.fallo = "2"; img.removeAttribute("srcset"); img.src = copia;
  }, true);
  const hashInicial = location.hash;   // los filtros reescriben el hash al iniciarse
  estado.hashInicial = hashInicial;
  personalizar();                      // nombre, palabras, menú y colores de este atlas
  const datos = cargarDatos();   // la descarga empieza ya…
  try { prepararMapa(); } catch (e) { console.error(e); }   // …y mientras, el mapa base y sus teselas
  try {
    estado.datos = await datos;
  } catch (e) {
    console.error(e);
    document.querySelector("#cargando span").textContent = "No se pudieron cargar los datos. Comprueba la conexión y recarga.";
    return;
  }
  await cederTurno();
  iniciarUI();
  await iniciarMapa(); iniciarRutasMapa();
  await cederTurno();     // el arranque va en trozos cortos: la página no se bloquea
  iniciarLista();
  iniciarFicha();
  iniciarPortada();
  iniciarPase();
  iniciarNavegacion();
  iniciarGaleria();
  iniciarExtras();
  await heredarCuaderno().catch((e) => console.warn("Cuaderno anterior:", e));
  await iniciarMis();     // marcas del usuario (IndexedDB) antes de filtrar
  await cederTurno();
  iniciarRutas(); iniciarDiario(); iniciarComparador(); iniciarStats(); iniciarTarjeta(); iniciarImprimir(); iniciarPlanificador();
  await cederTurno();
  iniciarHistoria();
  iniciarClima();
  iniciarVista3d();
  iniciarViaje();
  iniciarAccesibilidad();
  iniciarAdvocacion();
  iniciarQuiz();
  iniciarCalor();
  iniciarTour();
  iniciarCerca();
  if (ATLAS.localidades) iniciarLocalidades();
  iniciarFotos();
  iniciarMisFotos();
  iniciarWikipedia();
  iniciarAudioguia();
  iniciarGuiada();
  iniciarLugares();
  iniciarDetalle();
  iniciarTiempo();
  iniciarCronicas();
  iniciarLectura();
  await cederTurno();
  iniciarFiltros();       // aplica los filtros de la URL y pinta mapa y lista
  iniciarBuscador();
  emit("datos", estado.datos);
  // Enlace directo a una ficha (#e=Q…)
  if (estado.pendienteAbrir >= 0) emit("seleccion", { i: estado.pendienteAbrir, origen: "enlace" });
  else if (viejo) setTimeout(() => irA(viejo), 300);
  // Acceso directo de la PWA: #pase=1 abre el pase de fotos
  if (/(^|[#&])pase=1/.test(hashInicial)) setTimeout(() => emit("pase", {}), 300);
  document.getElementById("cargando").remove();
  // Versión visible (menú y créditos) para saber qué versión se está viendo
  document.getElementById("version-app").textContent = CONFIG.VERSION;
  console.info(ATLAS.nombre, CONFIG.VERSION);
  registrarSW();
  await cargarDetalle().catch(() => {});
  prepararTextosEnReposo(estado.datos.elementos, estado.datos.tablas);   // índice de búsqueda, sin prisa
}

/** Service worker: caché del código y los datos para funcionar sin conexión. */
function registrarSW() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  // Si una versión nueva del service worker toma el control de una página que ya tenía uno, recargamos
  // una sola vez para que se vea el código nuevo (no en la primera instalación ni en las pruebas automáticas).
  const habiaControl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!habiaControl || sessionStorage.getItem("atlas-recargado")) return;
    sessionStorage.setItem("atlas-recargado", "1");
    location.reload();
  });
  setTimeout(() => sessionStorage.removeItem("atlas-recargado"), 10000);   // permite otra recarga en futuras versiones
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    reg.update();
    document.getElementById("b-actualizar")?.addEventListener("click", async () => {
      aviso("Comprobando si hay una versión nueva…");
      try { await reg.update(); setTimeout(() => { if (!reg.installing && !reg.waiting) aviso("El atlas ya está actualizado."); }, 1800); }
      catch { aviso("No se pudo comprobar la actualización. Revisa la conexión."); }
    });
  })
    .catch((e) => console.warn("Service worker no registrado:", e));
}

arrancar();
