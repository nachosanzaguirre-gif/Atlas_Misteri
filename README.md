# Atlas del misterio en España

Casos, leyendas, crímenes históricos y enigmas de España sobre el mapa. Cada ficha separa **lo que se cuenta** de **lo que se sabe** y lleva un dictamen: documentado, explicado, leyenda, cuestión de fe, en disputa, sin resolver o fraude.

Aplicación estática (HTML, CSS y módulos de JavaScript). No hay compilación ni dependencias que instalar para publicarla.

## Publicar en Vercel

Importa el repositorio en <https://vercel.com/new> y deja las opciones como están. `vercel.json` ya define las rutas. Cada `git push` a la rama principal publica una versión nueva.

## Probar en local

    python scripts/servir.py        # http://localhost:8080

## Copias de seguridad del cuaderno

El cuaderno se guarda en el almacenamiento local del navegador. Desde «Cuaderno de campo» se puede descargar una copia JSON completa (favoritos, lecturas, visitas, notas, puntuaciones y preferencias). La restauración permite unir los datos con los existentes o reemplazarlos; el formato nuevo identifica el atlas y su versión, y sigue admitiendo los archivos antiguos. Antes de reemplazar se recomienda descargar la copia actual. El archivo debe guardarse fuera del navegador (por ejemplo, en el ordenador o una nube personal) para poder recuperarlo si se borran los datos del sitio.

## Registro de revisión por afirmaciones

`fuentes/revision_documental.json` recoge revisiones individualizadas. Cada afirmación se clasifica como hecho documentado, testimonio, interpretación, hipótesis alternativa o pendiente, con sus fuentes y límites. La existencia de un expediente oficial acredita la existencia de documentación, no necesariamente la explicación de un fenómeno. Este registro no modifica automáticamente el dictamen general de los casos.

## Criterios de lectura documental

Las fichas incorporan una sección de lectura documental que muestra el número de referencias enlazadas y las alertas editoriales registradas: pendiente de cotejo con el original, contraste pendiente para determinados datos, fuente única localizada o referencias principalmente divulgativas. La ausencia de alertas no significa que todas las afirmaciones hayan sido verificadas de forma independiente.

El número de enlaces no es una puntuación de fiabilidad. Varias páginas pueden repetir una misma fuente y una referencia puede respaldar solo una parte del relato. Hay que distinguir entre documentar que alguien hizo un testimonio, documentar la existencia de una tradición y demostrar el fenómeno que se interpreta a partir de ellos. El dictamen general del caso tampoco implica que todos sus detalles tengan idéntico grado de certeza.

### Tipos de afirmación que deben distinguirse

Al revisar un expediente, clasifica afirmaciones concretas —no el caso entero— como:
- **Hecho documentado:** respaldado por documentos contemporáneos, archivos o registros institucionales consultables.
- **Testimonio:** lo que una persona dijo haber visto, oído o vivido. Documentar la declaración no demuestra por sí solo la interpretación del testigo.
- **Interpretación:** explicación propuesta por autores, investigadores o divulgadores.
- **Hipótesis alternativa:** explicación posible que debe contrastarse con evidencias.
- **Pendiente o no explicado:** cuestión para la que las fuentes consultadas no ofrecen una respuesta suficiente.

Que exista documentación sobre un suceso o una declaración no demuestra automáticamente un fenómeno extraordinario. No se asignarán estas categorías por inferencia automática ni por el mero número de referencias.

## Añadir casos

1. Escribe la ficha en `fuentes/casos/*.txt`:

       # id|Título|categoría|dictamen|año|fecha|municipio|provincia|lat,lon,precisión|Artículo en es.wikipedia|etiquetas|url=Nombre;url=Nombre
       H: gancho de una línea
       C: lo que se cuenta
       S: lo que se sabe
       P: preguntas abiertas

   - Dictamen: `doc`, `exp`, `ley`, `fe`, `dis`, `abi`, `fra`. Precisión: `e` exacta, `m` municipio, `z` zona. Años antes de Cristo, en negativo.
   - La etiqueta `sensible` marca casos con víctimas reales y los saca de los juegos y de la noche de historias.
   - La etiqueta `sin-cotejar` avisa de que la ficha sale de un resumen y falta compararla con el documento original.
   - La etiqueta `una-fuente` avisa de que solo se ha encontrado un estudio que recoja el relato.
   - La etiqueta `fuente-debil` muestra en la ficha el aviso «Fuentes por reforzar»: relatos que solo aparecen en prensa, turismo o páginas divulgativas.
2. `python scripts/imagenes.py` busca fotos con licencia libre y avisa de las cifras que no salen en el artículo enlazado. Revisa el resultado a ojo.
3. `python scripts/miniaturas.py` guarda las miniaturas.
4. `python scripts/construir.py` valida todo y genera `data/` y `app/caso/`. Va después de las miniaturas, para que la aplicación las use.
   `data/elementos.json` lleva lo que necesitan el mapa y el listado. `data/detalle.json` lleva el resto de cada ficha y se carga después.
5. `python scripts/validar_atlas.py` comprueba la coherencia y, con el servidor en marcha, `python scripts/probar_atlas.py http://localhost:8080/` prueba la aplicación (necesita Playwright).
6. Sube la versión en `app/js/config.js` y en `app/sw.js`. Tienen que coincidir.

Las rutas están en `fuentes/rutas.json` (las que llevan `"u"` son de una ciudad y salen en «Por ciudades»), los recorridos sobre el mapa en `fuentes/trazos.json` y los esquemas en `app/atlas/esquemas.js`.

## Plantilla común

Este atlas comparte el código con el del románico (`atlas-romanico`) y con el del crimen. Lo propio del misterio está en:

- `app/atlas/`: nombre, colores, categorías y dictámenes (`atlas.js`), textos (`textos.js`), esquemas y las partes de la ficha que solo tiene este atlas (`propio.js`).
- `fuentes/`, `scripts/construir.py` y los datos que genera.

El resto de `app/` es común. No lo cambies aquí: haz el cambio en `atlas-romanico` y tráelo con `python3 scripts/nuevo_atlas.py --plantilla RUTA_A_ESTE_REPOSITORIO`, que se ejecuta desde `atlas-romanico`. La guía está en `docs/PLANTILLA.md` de ese repositorio.

## Créditos

- Cifras: `fuentes/revision.json` guarda las que siguen sin segunda fuente (la ficha lo avisa) y `fuentes/contrastadas.json`, las comprobadas en otra fuente enlazada en la ficha.
- Imágenes: Wikimedia Commons. Autor y licencia de cada una, en su ficha y en `fuentes/imagenes.json`. Las miniaturas de `app/fotos/` son versiones reducidas de esas imágenes y conservan su licencia.
- Mapas: Instituto Geográfico Nacional (CC BY 4.0) y OpenStreetMap (ODbL). Contornos provinciales: [es-atlas](https://github.com/martgnz/es-atlas), con datos del IGN.
- [Leaflet](https://leafletjs.com), [Leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster), iconos [Lucide](https://lucide.dev), tipografías Barlow y JetBrains Mono (OFL).


### Segunda tanda de revisión individual

Se incorpora una nueva ficha de revisión individual, con sus afirmaciones, en `fuentes/revision_documental.json` (registro editorial maestro) y `data/revision_documental.json` (copia servida por la aplicación):
- Ummo, las cartas del espacio — 3 afirmaciones.
- Los estados reflejan el alcance de las fuentes consultadas; las revisiones no modifican automáticamente los datos del inventario.


### Identificación del expediente primario de Manises

La revisión del caso Manises incorpora el registro concreto de la Biblioteca Virtual de Defensa: expediente 791111/791117/791128, de 147 páginas, que agrupa incidentes de Valencia, Motril y Madrid de noviembre de 1979. La identificación del expediente no implica que todas las afirmaciones del relato estén verificadas: cada detalle debe vincularse a las páginas correspondientes.
