// LO PROPIO DE ESTE ATLAS. La aplicación (js/, css/, lib/) es la plantilla común a todos los atlas y se mantiene en
// atlas-romanico; qué significa cada clave está en docs/PLANTILLA.md. No importa nada.

const EPOCAS = ["Prehistoria", "Antigüedad", "Edad Media", "Siglos XVI y XVII", "Siglo XVIII", "Siglo XIX", "Siglo XX", "Siglo XXI"];
const CATEGORIAS = ["Ovnis", "Casas y fantasmas", "Criaturas y mitos", "Brujería e Inquisición", "Milagros y reliquias", "Crímenes", "Desapariciones", "Tesoros",
  "Arqueología", "Enigmas de la historia", "Símbolos y templarios", "Leyendas", "Pueblos perdidos", "Naturaleza insólita", "Fraudes célebres"];

export const ATLAS = {
  // ---------- identidad ----------
  id: "atlasmisterio",
  copia: "atlas-misterio",
  fichero: "atlas_misterio",
  nombre: "Atlas del misterio",
  marca: ["Atlas del", "misterio"],
  nombreLargo: "Atlas del misterio en España",
  ambito: "España",
  tema: "misterio",
  uno: "caso",
  varios: "casos",
  buscar: "Busca un caso, un pueblo…",
  acento: { claro: "", oscuro: "" },
  asunto: "Atlas del misterio",
  paginas: "caso",                          // cada caso tiene su página en app/caso, para compartirlo
  cuadernoAnterior: "atlas-misterio",       // cuaderno de la versión anterior a la plantilla: se hereda la primera vez
  juegoAnterior: { cierto: "veredicto" },

  // ---------- secciones ----------
  barra: [
    ["mapa", "Mapa", "mapa"], ["lista", "Casos", "lista"], ["rutas", "Rutas", "rutas"],
    ["lectura", "Leer", "libro"], ["tiempo", "Tiempo", "tiempo"],
    ["quiz", "Jugar", "jugar"], ["mis", "Cuaderno", "cuaderno"],
  ],
  // En el móvil: cinco botones; «inicio» abre la portada y «menu», todo lo demás
  barraMovil: [["inicio", "Inicio", "inicio"], ["mapa", "Mapa", "mapa"], ["lista", "Casos", "lista"], ["rutas", "Rutas", "rutas"], ["menu", "Más", "menu"]],
  menu: { quiz: "Juegos", mis: "Cuaderno de campo", estadisticas: "El atlas en datos", cronicas: "Noche de historias", "foto-dia": "Expediente del día" },
  ocultar: ["historia", "advocaciones", "glosario", "expansion"],
  localidades: false,
  cobertura: false,
  atajos: [
    ["cronicas", "moon_star", "Noche de historias", "Cinco relatos en voz alta"], ["quiz", "jugar", "Ponte a prueba", "Tres juegos"],
    ["rutas", "rutas", "Rutas", "Por ciudades y de viaje"], ["estadisticas", "datos", "El atlas en datos", "Gráficos por época y tipo"],
  ],
  tituloCategorias: "Elige tu misterio",

  // ---------- ficha ----------
  detalle: true,                            // segunda parte de cada ficha en data/detalle.json
  entradilla: true,                         // la descripción es una frase de presentación: va destacada
  sinOriginales: true,                      // de Commons, siempre miniaturas
  fotoContexto: "Contexto",
  voto: { pregunta: "¿Tú qué piensas?", opciones: [["creo", "Hay algo más"], ["dudo", "No lo tengo claro"], ["no", "Tiene explicación"]] },

  // ---------- facetas: [clave, nombre, [color claro, color oscuro], explicación, relleno] ----------
  facetas: [
    { id: "v", titulo: "Cuánto se sabe", portada: "Cómo leer el mapa", explica: "El color de cada punto dice cuánto se sabe. Toca uno para ver solo esos casos.", marcador: true,
      valores: [
        ["doc", "Documentado", ["#0e7490", "#22d3ee"], "Ocurrió y hay pruebas. Puede quedar alguna incógnita."],
        ["exp", "Explicado", ["#047857", "#34d399"], "Hay una explicación sólida y aceptada."],
        ["ley", "Leyenda", ["#51617a", "#a5b4cc"], "Relato tradicional o literario. No consta como hecho."],
        ["fe", "Cuestión de fe", ["#6d28d9", "#f1f5f9"], "Depende de la creencia. Contamos la historia y los estudios que haya."],
        ["dis", "En disputa", ["#a15c07", "#fbbf24"], "Los especialistas no se ponen de acuerdo."],
        ["abi", "Sin resolver", ["#c2410c", "#fb923c"], "Hechos reales sin una respuesta demostrada."],
        ["fra", "Fraude o mito falso", ["#c81e1e", "#f87171"], "Se ha demostrado que es una invención o un engaño."],
      ] },
  ],

  // ---------- categorías (mismos nombres que en scripts/construir.py) ----------
  // El color solo se usa en el gráfico de reparto: en el mapa, el color es cuánto se sabe
  categorias: {
    "Ovnis": "#0891b2", "Casas y fantasmas": "#7c3aed", "Criaturas y mitos": "#65a30d", "Brujería e Inquisición": "#ea580c", "Milagros y reliquias": "#ca8a04",
    "Crímenes": "#b91c1c", "Desapariciones": "#64748b", "Tesoros": "#d97706", "Arqueología": "#92400e", "Enigmas de la historia": "#2563eb",
    "Símbolos y templarios": "#c026d3", "Leyendas": "#db2777", "Pueblos perdidos": "#475569", "Naturaleza insólita": "#16a34a", "Fraudes célebres": "#e11d48",
  },
  iconos: {
    "Ovnis": "orbit", "Casas y fantasmas": "ghost", "Criaturas y mitos": "paw_print", "Brujería e Inquisición": "flame", "Milagros y reliquias": "church",
    "Crímenes": "fingerprint", "Desapariciones": "route", "Tesoros": "gem", "Arqueología": "landmark", "Enigmas de la historia": "scroll_text",
    "Símbolos y templarios": "eye", "Leyendas": "sparkles", "Pueblos perdidos": "house", "Naturaleza insólita": "mountain", "Fraudes célebres": "drama",
  },
  visitables: CATEGORIAS,

  // ---------- mapa ----------
  vista: [[36, -9.4], [43.8, 3.3]],
  zonas: [["Península", [[36, -9.4], [43.8, 3.3]], []], ["Canarias", [[27.6, -18.2], [29.3, -13.4]], ["Canarias"]], ["Baleares", [[38.6, 1.1], [40.1, 4.4]], ["Baleares"]]],

  lectura: {                                // modo de lectura: los casos seguidos, por capítulos (js/lectura.js)
    clases: [["temas", "Temas"], ["epocas", "Épocas"], ["lugares", "Lugares"], ["paseos", "Rutas"]],
    una: "caso", varias: "casos", leida: ["leído", "leídos", "leído entero"], lema: "Los misterios seguidos, como un libro",
  },

  // ---------- época ----------
  epoca: {
    una: "época", varias: "épocas", corta: "", pregunta: "¿De qué época es?",
    lista: EPOCAS, frecuentes: EPOCAS, central: "Edad Media",
    guiada: EPOCAS.map((x) => [x, x]), anterior: "",
    anios: [1, 2100], expansion: [1000, 2030, 1500],
  },

  // ---------- rutas, juegos y relatos ----------
  ciudades: [],                             // las rutas por ciudades vienen en los datos (rutas.json)
  notaRutas: "Antes de salir, comprueba horarios y accesos. Varias paradas son ruinas o fincas privadas y se ven solo desde fuera.",
  juegos: ["donde", "veredicto", "imagen"],
  tituloImagen: "¿Qué misterio es?",
  notaJuegos: "Los crímenes y los casos con víctimas no entran en los juegos.",
  frasesJuego: ["Podrías escribir tú las fichas.", "Buen olfato.", "El misterio te ha ganado esta vez."],
  relatos: { titulo: "Noche de historias", uno: "Historia", n: 5, otras: "Otras cinco" },
  niveles: [[0, "Curioso"], [10, "Aprendiz de investigador"], [30, "Buscador de rarezas"], [75, "Investigador de campo"], [150, "Archivero de lo oculto"], [260, "Maestro del misterio"]],
  hitos: [[1, "Primer sello"], [10, "Diez casos"], [50, "Medio centenar"], [100, "Centenario"]],

  // ---------- varios ----------
  simboloGpx: "Flag, Blue",
  nombresGenericos: /^$/,
  sobraEnTexto: /^$/,
};
