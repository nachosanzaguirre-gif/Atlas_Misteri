# Plantilla común de atlas

Todos los atlas usan la misma aplicación. Lo que cambia de uno a otro está en pocas carpetas:

| Común: no se toca en cada atlas | Propio de cada atlas |
|---|---|
| `app/js`, salvo `config.js` | `app/atlas/atlas.js`: nombre, palabras, categorías, colores, barra, época y ciudades |
| `app/css`, `app/lib` | `app/atlas/textos.js`: «Acerca de», créditos, cobertura |
| `app/index.html`, salvo el título y la descripción | `app/atlas/glosario.js` |
| `app/sw.js`, salvo la versión y los ficheros propios | `app/js/config.js`: versión, autor y repositorio |
| `scripts/probar_atlas.py`, `scripts/validar_atlas.py` | `app/atlas/propio.js`: funciones que solo tiene ese atlas |
| `vercel.json`, `scripts/servir.py` | `app/manifest.webmanifest`, `app/icons` y `data/` |

La usan tres atlas: románico (este repositorio, de donde salen las mejoras), crimen (`atlas-crimen`) y misterio (`atlas_misteri`).

Una mejora de la interfaz se hace una vez, en este repositorio, y se lleva a los demás.

## Crear un atlas

1. Escribe `ficha.json`:

```json
{
  "nombre": "Atlas del Crimen", "nombreLargo": "Atlas del Crimen en España", "corto": "Crimen",
  "tema": "crimen", "uno": "caso", "varios": "casos",
  "descripcion": "Mapa y fichas de…",
  "categorias": { "Robo": "#f87171", "Estafa": "#facc15" }
}
```

2. Prepara `fichas.csv`, separado por «;». Las columnas están al principio de `scripts/nuevo_atlas.py`.
3. `python3 scripts/nuevo_atlas.py ../atlas-crimen ficha.json fichas.csv`
4. En el atlas nuevo: `python3 scripts/validar_atlas.py` y `python3 scripts/servir.py`.
5. Cambia los iconos, el autor (`app/js/config.js`) y los textos (`app/atlas/textos.js`), que salen de partida.

Si cambian las fichas: `python3 scripts/nuevo_atlas.py --datos ../atlas-crimen fichas.csv`

## Llevar una mejora a otro atlas

Desde este repositorio: `python3 scripts/nuevo_atlas.py --plantilla ../atlas-crimen`. Sustituye la parte común y conserva
la propia. Después sube la versión en `app/js/config.js` y `app/sw.js`, pasa `validar_atlas.py` y, con el servidor en
marcha, `python3 scripts/probar_atlas.py http://localhost:8080/`, que se adapta a lo que tenga cada atlas.

Los ficheros propios que deben funcionar sin conexión se apuntan en `archivos`, en el `ficha.json` del atlas.

## Claves de atlas.js

- `id`: prefijo de lo que se guarda en el navegador. No se cambia con usuarios: perderían favoritos y notas.
- `uno`, `varios`: cómo se llama cada ficha. En masculino, porque las frases dicen «un…» y «ningún…».
- `tema`: se usa en frases como «Quiz del…» y «ver qué… tiene cerca».
- `marca`: rótulo de arriba a la izquierda, en dos líneas: `["Atlas del", "crimen"]`.
- `iconos`: icono de cada categoría en el mapa, la lista y la portada (nombres de `app/js/iconos.js`). Al crear un atlas salen todos como `punto`.
- `vista`: lo que enseña el mapa al abrir, esquinas suroeste y noreste.
- `barra`: hasta seis botones, `[acción, texto, icono]`. Las acciones son las `data-accion` del menú, más `mapa` y `lista`.
  Los iconos están en `app/js/iconos.js`. El cuarto botón es el propio de cada atlas.
- `barraMovil`: otra barra para el móvil, donde también valen `inicio` (la portada) y `menu` (todas las secciones). Activa además el botón atrás
  del teléfono y el aviso de filtros (`app/js/movil.js`).
- `ocultar`: entradas del menú que el atlas no usa.
- `epoca`: `una` y `varias` son las palabras («siglo», «año»). Los valores de los datos pueden ser siglos en romanos o años.
- `visitables`: categorías que entran en las rutas guiadas.
- `ciudades`: municipios con ruta a pie. Vacío, desaparece del menú.
- `acento`: color de botones y enlaces en modo claro y oscuro. Conviene comprobar que contrasta con el fondo.

### Para atlas de relatos (crimen y misterio)

Son opcionales. Sin ellas, la aplicación se comporta como en el románico.

- `detalle: true`: la segunda parte de cada ficha está en `data/detalle.json` y se carga después.
- `entradilla: true`: la descripción es una frase de presentación y va destacada.
- `lectura`: modo de lectura (`js/lectura.js`): las fichas enteras y seguidas, por capítulos. `true` o un objeto con lo que cambie de `OPC` (clases de capítulos, palabras, tamaño de las partes, avisos).
- `facetas`: clasificaciones con color, además de la categoría. Cada una lleva `id`, `titulo`, `portada`, `explica` y
  `valores`: `[clave, nombre, [color claro, color oscuro], explicación, relleno]`. La que tiene `marcador: true` da color al mapa;
  `orden: true` permite ordenar la lista por ella.
- `voto`: `{ pregunta, opciones: [[clave, texto]] }`.
- `atajos`: accesos de la portada, `[acción, icono, título, texto]`. `tituloCategorias`: su rótulo.
- `menu`: otro nombre para una entrada del menú: `{ acción: "texto" }`.
- `epoca.lista`: épocas con nombre, en orden, cuando no son siglos.
- `zonas`: encuadres del mapa, `[nombre, esquinas, comunidades]`.
- `calorInicial`: el mapa de calor sale encendido.
- `juegos`: `donde`, `antes`, `veredicto`, `imagen`. Con `notaJuegos`, `frasesJuego` y `tituloImagen`.
- `relatos`: `{ titulo, uno, n, otras, leeRespuesta }`, relatos en voz alta.
- `niveles`: rangos del cuaderno, `[puntos, nombre]`.
- `notaRutas`, `asunto` (del correo), `sinOriginales`, `fotoContexto`, `simboloGpx`, `clima: false`.
- `paginas`: carpeta con una página por ficha para compartir. `cuadernoAnterior` y `juegoAnterior`: de dónde se hereda lo
  que el usuario guardó antes de la plantilla. No se quitan.

## propio.js

Exporta `propio`. Todas las funciones son opcionales; `e` es la ficha de `elementos.json` y `d` la de `detalle.json`.

| Función | Para qué |
|---|---|
| `cifras(E)` | cifras de la portada, `[número, texto]` |
| `casillas`, `tituloCasillas` | filtros propios: `{ id, texto, si(e) }` |
| `buscar(e, d)` | texto añadido al buscador |
| `sinFoto(e)`, `nota` | qué se lee cuando no hay imagen |
| `ficha(e, d, piezas)`, `cola(e, d, piezas)` | apartados de la ficha y su final. Las piezas están en `app/js/detalle.js` |
| `lectura(e, d, piezas)` | apartado «Lectura documental» |
| `escenarios(e, d)` | `{ l, m, unir }`: líneas y puntos de «Ver en el mapa» |
| `alPintar(raiz, e, d)` | se llama con la ficha ya en pantalla |
| `voz(e, d)` | lo que lee «Escuchar», por partes |
| `leer(e, d, piezas)` | el cuerpo de cada historia en el modo de lectura; sin él, la descripción y la introducción de Wikipedia |
| `enLectura(e)` | qué fichas entran en los capítulos del modo de lectura |
| `notasLectura(e, d)` | avisos junto a las fuentes en el modo de lectura |
| `veredicto` | juego de clasificar: grupos, reparto, opciones, relato y solución |
| `relato(e, d)`, `enRelatos(e)` | relatos en voz alta: texto y qué fichas entran |
| `calor` | modos, colores y recuento del mapa de calor |
| `datos(L)` | bloque propio de las estadísticas |

## Datos

En los atlas de relatos los genera `scripts/construir.py` de cada repositorio a partir de `fuentes/`. Los índices apuntan a `tablas`.

`elementos.json`: `i` id, `n` nombre, `la` y `lo` posición, `c` categoría, `s` subcategoría, `ca` comunidad, `p` provincia, `fu` fuente,
`si` época, `m` municipio, `d` descripción, `f` foto de Commons, `h` su carpeta, `w` ancho, `a` autor, `l` licencia, `av` aviso, `sf` sin foto.
Además, en los de relatos: `y` año, `fe` fecha escrita, `lu` lugar, `pc` precisión (`e`, `m`, `z`), `x` valores de las facetas, `tg` etiquetas,
`nj` fuera de juegos y selecciones automáticas, `uf` una sola fuente, `cx` la foto es de contexto, `mi` hay miniatura en `app/fotos/`.

`detalle.json`: por id, lo que use `propio.js`, más `im` (galería: `f`, `h`, `w`, `a`, `l`, `lu`, `p` pie, `ctx`).

`rutas.json`: `id`, `z` orden, `n` nombre, `ic` icono, `dias`, `txt`, `p` fichas y `u` ciudad.

## Aspecto común

Es el de los atlas del crimen y del misterio: Barlow, azul verdoso, portada con la ficha del día, tarjetas con foto,
barra de secciones (abajo en el móvil, a la izquierda desde 900 px) y mapa con las provincias dibujadas, que
pasa a la cartografía del IGN al acercarse. Los colores son las variables del principio de `app/css/app.css`.
Lo que solo usan los atlas de relatos está en `app/css/relatos.css`.

## Límites

- `nuevo_atlas.py` no genera rutas por comarcas, y esa lista sale vacía. Las guiadas por provincia sí funcionan.
- El mapa base y el buscador de lugares son de España.
- Los iconos son los del románico hasta que se cambien.
