# -*- coding: utf-8 -*-
"""Prueba de persistencia IndexedDB y copia de seguridad completa del Atlas."""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"


def comprobar(condicion, mensaje):
    print(("OK   " if condicion else "FALLO ") + mensaje, flush=True)
    if not condicion:
        raise AssertionError(mensaje)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(service_workers="block", locale="es-ES")
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_selector("#cargando", state="detached", timeout=30000)
    resultado = page.evaluate("""async () => {
      const db = await import('/js/db.js');
      const store = await import('/js/store.js');
      const marcaFallo = '__ci_marca_fallo_indexeddb__';
      await db.borrar('marcas', marcaFallo);
      store.estado.marcas.delete(marcaFallo);
      const putOriginal = IDBObjectStore.prototype.put;
      let fallarPut = true;
      IDBObjectStore.prototype.put = function(...args) {
        if (this.name === 'marcas' && fallarPut) { fallarPut = false; throw new DOMException('Fallo CI put marcas', 'QuotaExceededError'); }
        return putOriginal.apply(this, args);
      };
      let putRechazado = false;
      try { await db.marcar(marcaFallo, 'fav', true); } catch { putRechazado = true; }
      const marcaPutOk = putRechazado && !store.estado.marcas.has(marcaFallo) && !(await db.leer('marcas', marcaFallo));
      await db.marcar(marcaFallo, 'fav', true);
      const deleteOriginal = IDBObjectStore.prototype.delete;
      let fallarDelete = true;
      IDBObjectStore.prototype.delete = function(...args) {
        if (this.name === 'marcas' && fallarDelete) { fallarDelete = false; throw new DOMException('Fallo CI delete marcas', 'QuotaExceededError'); }
        return deleteOriginal.apply(this, args);
      };
      let deleteRechazado = false;
      try { await db.marcar(marcaFallo, 'fav', false); } catch { deleteRechazado = true; }
      const marcaDeleteOk = deleteRechazado && store.estado.marcas.get(marcaFallo)?.fav === true && (await db.leer('marcas', marcaFallo))?.fav === true;
      await db.marcar(marcaFallo, 'fav', false);
      const marcaDeleteCompleto = !store.estado.marcas.has(marcaFallo) && !(await db.leer('marcas', marcaFallo));
      const marca = '__ci_persistencia_marca__';
      const ruta = '__ci_persistencia_ruta__';
      const diario = '__ci_persistencia_diario__';
      const foto = '__ci_persistencia_foto__';
      const extra = '__ci_persistencia_extra__';
      const bytes = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
      await db.guardar('marcas', {id: marca, fav: true, nota: 'nota de prueba', fotos: [foto]});
      await db.guardar('rutas', {id: ruta, nombre: 'Ruta de prueba', puntos: [], cambio: 100});
      await db.guardar('diario', {id: diario, texto: 'Entrada de prueba', fotos: [foto], cambio: 100});
      await db.guardar('fotos', {id: foto, blob: new Blob([bytes], {type:'image/png'}), nombre:'prueba.png'});
      const copia = await db.exportarTodo();
      const exportOk = copia.version === 2 &&
        copia.almacenes.marcas.some(x => x.id === marca) &&
        copia.almacenes.rutas.some(x => x.id === ruta) &&
        copia.almacenes.diario.some(x => x.id === diario) &&
        typeof copia.almacenes.fotos.find(x => x.id === foto)?.blob === 'string' &&
        copia.almacenes.fotos.find(x => x.id === foto).blob.startsWith('data:image/png;base64,');
      await db.borrar('marcas', marca);
      await db.borrar('rutas', ruta);
      await db.borrar('diario', diario);
      await db.borrar('fotos', foto);
      await db.importarTodo(copia, 'reemplazar');
      const marcaRestaurada = await db.leer('marcas', marca);
      const rutaRestaurada = await db.leer('rutas', ruta);
      const diarioRestaurado = await db.leer('diario', diario);
      const fotoRestaurada = await db.leer('fotos', foto);
      const restoreOk = !!marcaRestaurada?.fav &&
        rutaRestaurada?.nombre === 'Ruta de prueba' &&
        diarioRestaurado?.texto === 'Entrada de prueba' &&
        fotoRestaurada?.blob instanceof Blob &&
        fotoRestaurada.blob.size === bytes.length &&
        fotoRestaurada.blob.type === 'image/png';
      await db.guardar('marcas', {id: extra, fav: true});
      const copiaMala = structuredClone(copia);
      copiaMala.almacenes.marcas.push({...copiaMala.almacenes.marcas[0]});
      let rechazada = false;
      try { await db.importarTodo(copiaMala, 'reemplazar'); }
      catch { rechazada = true; }
      const invalidAtomic = rechazada && !!(await db.leer('marcas', extra));
      const copiaRota = structuredClone(copia);
      copiaRota.almacenes.fotos = [];
      let referenciasRechazadas = false;
      try { await db.importarTodo(copiaRota, 'reemplazar'); }
      catch (e) { referenciasRechazadas = /fotografías inexistentes/.test(e.message); }
      const referenciasAtomic = referenciasRechazadas &&
        !!(await db.leer('marcas', marca)) && !!(await db.leer('fotos', foto));
      await db.guardar('diario', {id: diario, texto: 'Entrada local más reciente', fotos: [foto], cambio: 300});
      await db.guardar('rutas', {id: ruta, nombre: 'Ruta local más reciente', puntos: [], cambio: 300});
      await db.importarTodo(copia, 'unir');
      const mergeOk = !!(await db.leer('marcas', extra)) && !!(await db.leer('marcas', marca));
      const diarioFusionado = await db.leer('diario', diario);
      const rutaFusionada = await db.leer('rutas', ruta);
      const mergePreservaRecientes = diarioFusionado?.texto === 'Entrada local más reciente' &&
        rutaFusionada?.nombre === 'Ruta local más reciente';
      for (const [a,id] of [['marcas',marca],['marcas',extra],['rutas',ruta],['diario',diario],['fotos',foto]]) {
        await db.borrar(a,id);
      }
      return {marcaPutOk,marcaDeleteOk,marcaDeleteCompleto,exportOk,restoreOk,invalidAtomic,referenciasAtomic,mergeOk,mergePreservaRecientes};
    }""")
    comprobar(resultado["marcaPutOk"], "fallo al guardar marca no altera el estado en memoria")
    comprobar(resultado["marcaDeleteOk"], "fallo al borrar marca conserva el estado persistido y en memoria")
    comprobar(resultado["marcaDeleteCompleto"], "reintento de borrado de marca completa la operación")
    comprobar(resultado["exportOk"], "exportación completa de los cuatro almacenes y foto")
    comprobar(resultado["restoreOk"], "restauración de marcas, rutas, diario y Blob fotográfico")
    comprobar(resultado["invalidAtomic"], "rechazo de copia inválida sin alterar los datos existentes")
    comprobar(resultado["referenciasAtomic"], "rechazo de fotos ausentes referenciadas sin alterar IndexedDB")
    comprobar(resultado["mergeOk"], "unión de copia sin borrar registros locales")
    comprobar(resultado["mergePreservaRecientes"], "unión conserva diario y rutas locales más recientes")
    ctx.close()
    browser.close()
