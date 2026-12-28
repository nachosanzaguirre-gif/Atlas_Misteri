// Textos propios de este atlas: «Acerca de» y créditos. Son HTML.

/** Dibujo de «Acerca de». */
export const retrato = {
  src: "icons/misterio.svg",
  alt: "Una persona con un farol camina de noche hacia un castillo en ruinas",
  ancho: 320, alto: 240,
  nota: "La ilustración es original y está hecha para este atlas. Tus notas, sellos y puntuaciones se quedan en este dispositivo.",
};

/** Qué es el atlas, en «Acerca de». n: número de fichas; E: las fichas. */
export const acerca = (n, E) => {
  const cuantos = (k) => E.filter((e) => e.pc === k).length;
  return `<h3>Qué entra</h3><p>El atlas reúne <b class="num">${n}</b> casos de toda España. Cada ficha separa lo que se cuenta de lo que se sabe. Los textos son propios y se han contrastado con los artículos y documentos enlazados. Si una cifra no aparece en el artículo de Wikipedia enlazado, la ficha lo avisa.</p>
  <p>La colección crece por tandas y no está cerrada. Se han dejado fuera los crímenes recientes con víctimas a las que este formato haría daño.</p>
  <p>¿Has visto un error o conoces un caso que falta? Escribe al correo de arriba y, si puedes, añade la fuente.</p>
  <h3>Precisión geográfica</h3><p>Las ubicaciones tienen distintos grados de precisión: <b class="num">${cuantos("e")}</b> exactas o casi exactas, <b class="num">${cuantos("m")}</b> aproximadas dentro del municipio y <b class="num">${cuantos("z")}</b> orientativas de una zona más amplia. En el mapa, el borde continuo indica ubicación exacta o casi exacta, el discontinuo aproximación municipal y el punteado una zona orientativa. La ficha de cada caso ofrece la explicación correspondiente. Un marcador no debe interpretarse como confirmación del punto exacto del suceso.</p>
  <h3>Cómo valorar las fuentes</h3>
  <p>Este atlas distingue entre la existencia de un relato y la demostración del fenómeno que describe. Un testimonio puede estar documentado como testimonio sin demostrar su interpretación; una leyenda puede estar bien documentada como tradición sin probar que ocurriera literalmente.</p>
  <p>En las fichas se muestran avisos editoriales cuando una entrada está pendiente de cotejo con el documento original, cuando solo se ha localizado una fuente, cuando faltan referencias independientes para ciertos datos o cuando las referencias encontradas son principalmente divulgativas.</p>
  <p>La cantidad de enlaces no constituye una puntuación de fiabilidad: varias páginas pueden repetir una misma fuente. Para valorar una afirmación hay que comprobar quién la formula, cuándo, con qué documentos, si las fuentes son independientes y qué parte concreta respalda cada una.</p>
  <p>Las categorías «Documentado», «Explicado», «Leyenda», «Cuestión de fe», «En disputa», «Sin resolver» y «Fraude o mito falso» son el dictamen editorial general del caso; no sustituyen la lectura de las pruebas ni implican que todos sus detalles tengan el mismo grado de certeza.</p>`;
};

export const creditos = {
  introduccion: ({ n, generado }) => `<p>Atlas de <b class="num">${n}</b> casos (datos del ${generado}). Proyecto personal sin ánimo de lucro.</p>`,
  fotos: `<p>Imágenes de <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>, con autor y licencia en cada una. La tabla cuenta la primera imagen de cada caso.</p>`,
  datos: `<ul>
      <li>Los textos son propios y se apoyan en las fuentes enlazadas al final de cada ficha.</li>
      <li>Las coordenadas llevan su grado de precisión en cada ficha.</li>
      <li>Previsión del tiempo y altitudes: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).</li>
    </ul>`,
  exclusiones: "",
  mapas: `<ul>
      <li>Mapa base, ortofoto PNOA y relieve: © <a href="https://www.ign.es" target="_blank" rel="noopener">Instituto Geográfico Nacional</a>, CC BY 4.0.</li>
      <li>OpenStreetMap: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a> (ODbL).</li>
      <li>Buscador de lugares: <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0).</li>
      <li>Contornos de las provincias: © Instituto Geográfico Nacional (CC BY 4.0), a través de <a href="https://github.com/martgnz/es-atlas" target="_blank" rel="noopener">es-atlas</a> (MIT).</li>
      <li>Bibliotecas: <a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a> (BSD-2), Leaflet.markercluster (MIT), Leaflet.heat (BSD-2), qrcode-generator (MIT) y MapLibre GL JS (BSD-3).</li>
      <li>Iconos: <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a> (ISC). Letra: Barlow, Barlow Condensed y JetBrains Mono (SIL OFL 1.1).</li>
    </ul>`,
  avisos: `<p>El borde de cada icono del mapa dice si el punto es exacto, aproximado dentro del municipio u orientativo.</p>`,
};
export const cobertura = { pregunta: "" };
export const localidades = { titulo: "", ayuda: "", que: "", enlace: "", base: "" };
