/* motor.js — une todo: foto -> imagen corregida -> código + OCR -> boleta ordenada.
   El OCR corre en un "worker" (hilo aparte) para no congelar la pantalla, y se carga una sola vez. */
(function () {
let listo = null, alAvanzar = () => {};
const PESO = { spa: 2800260, zxing: 1278396 };
async function bajar(n, cb) {
  const r = await fetch(`lib/${n}.json`); if (!r.ok) throw Error('No se pudo cargar ' + n);
  const l = r.body.getReader(), p = []; let k = 0; for (;;) { const { done, value } = await l.read(); if (done) break; p.push(value); k += value.length; cb(k); }
  const s = JSON.parse(await new Blob(p).text())[0]; return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
function iniciar() {
  return listo ||= (async () => {
    const h = { spa: 0, zxing: 0 }, tot = PESO.spa + PESO.zxing, av = n => k => { h[n] = k; alAvanzar('Cargando lector', Math.min(1, (h.spa + h.zxing) / tot)); };
    const [spa, zx] = await Promise.all([bajar('spa', av('spa')), bajar('zxing', av('zxing'))]);
    ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: zx.buffer } });
    const u = f => new URL('lib/' + f, document.baseURI).href;
    const w = await Tesseract.createWorker([{ code: 'spa', data: spa }], 1, { workerPath: u('worker.min.js'), corePath: u('tesseract-core-simd-lstm.wasm.js'), cacheMethod: 'none', gzip: true, logger: m => { if (m.status === 'recognizing text') alAvanzar('Leyendo el texto', m.progress); } });
    // Modo 6 (bloque uniforme): conserva las filas "producto ... precio" en vez de separarlas en columnas
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1', user_defined_dpi: '300' });
    return w;
  })().catch(e => { listo = null; throw e; });
}
// En Android solo hace falta el lector de códigos: el texto lo lee ML Kit
let zxListo = null;
const iniciarCodigo = () => zxListo ||= bajar('zxing', () => {}).then(zx => ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: zx.buffer } })).catch(e => { zxListo = null; throw e; });
const palabrasDe = d => (d.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(w => ({ t: w.text, c: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 })))));
async function leer(archivo, giro = 0, aplana = true) {
  const t0 = performance.now(), w = Nativo.es ? await iniciarCodigo() : await iniciar(); alAvanzar('Mejorando la foto', .05);
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  // Tope adaptativo: 3000 px en fotos normales; en boletas muy largas se permite más alto para conservar ancho legible
  const k = bmp.height / bmp.width > 3 ? Math.min(1, 1800 / bmp.width, 5600 / bmp.height) : Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  let src = Imagen.dibujar(bmp, bmp.width * k, bmp.height * k); bmp.close();
  if (giro) { const c = document.createElement('canvas'), q = giro % 180 !== 0; c.width = q ? src.height : src.width; c.height = q ? src.width : src.height; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(c.width / 2, c.height / 2); g.rotate(giro * Math.PI / 180); g.drawImage(src, -src.width / 2, -src.height / 2); src = c; }
  const prep = Imagen.preparar(src, aplana); let codigo = null, palabras, confianza;
  const buscarCodigo = async () => { try { codigo = await Imagen.leerCodigo(src, prep); } catch (e) { console.warn('código', e); } };
  if (Nativo.es) { // ML Kit corre fuera del WebView: se lanza primero y el código se busca mientras tanto
    alAvanzar('Leyendo el texto', .4);
    const texto = Nativo.leer(prep.lienzo); texto.catch(() => {}); await buscarCodigo(); palabras = await texto;
    confianza = palabras.length ? palabras.reduce((s, x) => s + x.c, 0) / palabras.length : 0;
  } else {
    await buscarCodigo();
    const { data } = await w.recognize(prep.lienzo, {}, { blocks: true, text: false }); palabras = palabrasDe(data); confianza = data.confidence;
  }
  const b = Lector.leerBoleta(palabras, codigo);
  return Object.assign(b, { calidad: { nitidez: prep.nitidez, angulo: prep.angulo, confianza: Math.round(confianza) }, ms: Math.round(performance.now() - t0), hayCodigo: !!codigo, lienzo: prep.lienzo, palabras });
}
window.Motor = { iniciar, leer, avance: f => alAvanzar = f };
})();
