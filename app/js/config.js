// Configuración que cambia al publicar la aplicación.
export const CONFIG = {
  // Versión visible de la aplicación (menú y créditos). Súbela en cada cambio, junto con VERSION de sw.js.
  VERSION: "2026.12.28-2",
  // Autor y correo que se muestran en «Acerca de».
  AUTOR: "Nacho Sanz",
  CORREO_AUTOR: "nachosanzaguirre@gmail.com",
  // Repositorio público de GitHub donde se abren las propuestas de corrección (issues).
  // Si se deja vacío, las propuestas van por correo.
  REPO_GITHUB: "",
  // Correo al que se envían las sugerencias de foto o corrección desde la ficha (opción «por correo»).
  CORREO_SUGERENCIAS: "nachosanzaguirre@gmail.com",
  // Dirección pública de la aplicación (para QR y tarjetas). Vacío = la dirección actual del navegador.
  URL_PUBLICA: "",
  // Descarga de teselas del mapa base del IGN para usarlo sin conexión (fase 3).
  // Apagado hasta confirmar con el IGN/CNIG que permiten la descarga de una provincia (zoom <= 12).
  // OpenStreetMap lo prohíbe expresamente: nunca se descarga.
  DESCARGA_TESELAS_IGN: false,
};
