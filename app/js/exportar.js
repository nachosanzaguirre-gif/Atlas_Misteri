// Exportación de una selección de elementos a CSV, Excel (.xlsx) y GPX, sin librerías externas.
// El .xlsx se genera con un ZIP «almacenado» (sin compresión) escrito aquí mismo: Excel, LibreOffice y Google lo abren.
import { estado } from "./store.js";
import { urlCommons, conSiglo, mayuscula, FACETAS, valorFaceta } from "./data.js";
import { ATLAS } from "../atlas/atlas.js";

/** Descarga un Blob con un nombre de fichero. */
export function descargar(blob, nombre) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Nombre de fichero seguro a partir de un texto. */
export const nombreFichero = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_").replace(/_+/g, "_").slice(0, 60) || "atlas";

/** Filas de datos (cabecera + una fila por elemento). */
function filas(indices) {
  const { elementos: E, tablas: T } = estado.datos;
  const cab = ["Nombre", "Municipio", "Provincia", "Comunidad", "Categoría", "Subcategoría", mayuscula(ATLAS.epoca.una), "Año", ...FACETAS.map((f) => f.titulo), "Latitud", "Longitud",
    "Ruta o zona", "Aviso", "Foto (Commons)", "Autor de la foto", "Licencia de la foto", "Wikidata", "Fuente", "Google Maps"];
  const f = indices.map((i) => {
    const e = E[i];
    return [e.n, e.m || "", T.prov[e.p], T.ccaa[e.ca], T.cat[e.c], T.sub[e.s], T.siglo[e.si], e.y || "", ...FACETAS.map((f) => valorFaceta(f, e.x[f.id])?.[1] || ""), e.la, e.lo,
      e._z.map((z) => T.zona[z]).join(" · "), e.av || "", e.f ? urlCommons(e) : "", e.a || "", e.f ? T.lic[e.l] : "",
      /^Q\d+$/.test(e.i) ? "https://www.wikidata.org/wiki/" + e.i : "", e.u || "", `https://www.google.com/maps/search/?api=1&query=${e.la},${e.lo}`];
  });
  return [cab, ...f];
}

// ---------- CSV ----------
export function csv(indices, nombre = ATLAS.fichero) {
  const q = (v) => (typeof v === "number" ? String(v).replace(".", ",") : /[;"\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v);
  const txt = filas(indices).map((r) => r.map(q).join(";")).join("\r\n");
  descargar(new Blob(["\ufeff" + txt], { type: "text/csv;charset=utf-8" }), nombre + ".csv");
}

// ---------- GPX ----------
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/** GPX con puntos de paso y, si 'comoRuta', también una ruta en ese orden. */
export function gpx(indices, nombre = ATLAS.fichero, comoRuta = false) {
  const { elementos: E, tablas: T } = estado.datos;
  const wpt = (e, etiqueta) => `<${etiqueta} lat="${e.la}" lon="${e.lo}"><name>${x(e.n)}</name><desc>${x(`${T.sub[e.s]} · ${e.m || T.prov[e.p]} · ${T.siglo[e.si] === "Sin fecha" ? "sin fecha" : conSiglo(T.siglo[e.si])}`)}</desc>` +
    (/^Q\d+$/.test(e.i) ? `<link href="https://www.wikidata.org/wiki/${e.i}"><text>Wikidata</text></link>` : "") + `<sym>${ATLAS.simboloGpx || "Flag, Blue"}</sym></${etiqueta}>`;
  const cuerpo = indices.map((i) => wpt(E[i], "wpt")).join("\n") +
    (comoRuta ? `\n<rte><name>${x(nombre)}</name>\n${indices.map((i) => wpt(E[i], "rtept")).join("\n")}\n</rte>` : "");
  const txt = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${ATLAS.nombreLargo}" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${x(nombre)}</name><time>${new Date().toISOString()}</time></metadata>
${cuerpo}
</gpx>`;
  descargar(new Blob([txt], { type: "application/gpx+xml" }), nombreFichero(nombre) + ".gpx");
}

// ---------- XLSX ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** ZIP sin compresión: [{ nombre, texto }] -> Blob. */
function zip(ficheros) {
  const enc = new TextEncoder(), partes = [], central = [];
  let off = 0;
  for (const f of ficheros) {
    const nom = enc.encode(f.nombre), dat = enc.encode(f.texto), crc = crc32(dat);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
    loc.setUint32(14, crc, true); loc.setUint32(18, dat.length, true); loc.setUint32(22, dat.length, true); loc.setUint16(26, nom.length, true);
    partes.push(loc, nom, dat);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, dat.length, true); cen.setUint32(24, dat.length, true); cen.setUint16(28, nom.length, true);
    cen.setUint32(42, off, true);
    central.push(cen, nom);
    off += 30 + nom.length + dat.length;
  }
  const tam = central.reduce((s, p) => s + p.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, ficheros.length, true); fin.setUint16(10, ficheros.length, true);
  fin.setUint32(12, tam, true); fin.setUint32(16, off, true);
  return new Blob([...partes, ...central, fin], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Excel con una hoja, cabecera en negrita, filtro automático y fila superior fija. */
export function xlsx(indices, nombre = ATLAS.fichero) {
  const F = filas(indices);
  const col = (n) => { let s = ""; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const celda = (v, r, c, cab) => {
    const ref = col(c) + (r + 1);
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (v === "" || v === undefined) return "";
    return `<c r="${ref}" t="inlineStr"${cab ? ' s="1"' : ""}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const anchos = [40, 22, 14, 18, 22, 22, 9, 7, 11, 11, 26, 40, 50, 24, 16, 36, 40, 50];
  const ultima = col(F[0].length - 1) + F.length;
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${F.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => celda(v, i, c, i === 0)).join("")}</row>`).join("")}</sheetData>
<autoFilter ref="A1:${ultima}"/>
</worksheet>`;
  const ficheros = [
    { nombre: "[Content_Types].xml", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { nombre: "_rels/.rels", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nombre: "xl/workbook.xml", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Atlas" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Atlas!$A$1:$${col(F[0].length - 1)}$${F.length}</definedName></definedNames></workbook>` },
    { nombre: "xl/_rels/workbook.xml.rels", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nombre: "xl/styles.xml", texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>` },
    { nombre: "xl/worksheets/sheet1.xml", texto: hoja },
  ];
  descargar(zip(ficheros), nombre + ".xlsx");
}
