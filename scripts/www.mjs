// Prepara www/ para Android: copia web/ sin lo que el teléfono no usa (Tesseract, unos 7 MB, y pruebas).
// Con PRUEBA=1 agrega las fotos ficticias y la medición automática para el emulador.
import { rm, mkdir, cp, readFile, writeFile } from 'node:fs/promises';
const prueba = process.env.PRUEBA === '1';
await rm('www', { recursive: true, force: true }); await mkdir('www/lib', { recursive: true });
for (const f of ['app.js', 'motor.js', 'imagen.js', 'lector.js', 'nativo.js', 'ejemplo.jpg', 'lib/zxing.js', 'lib/zxing.json']) await cp('web/' + f, 'www/' + f);
let h = await readFile('web/index.html', 'utf8');
const quitar = (a, b = '') => { if (!h.includes(a)) throw Error('No se encontró en index.html: ' + a); h = h.replace(a, b); };
quitar('<script src="lib/tesseract.min.js"></script>'); quitar('<link rel="manifest" href="manifest.json">');
// Segunda barrera además de quitar el permiso: la página solo puede cargar sus propios archivos
quitar('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:">`);
if (prueba) { await cp('web/pruebas/fotos', 'www/fotos', { recursive: true }); await cp('web/pruebas/prueba_nativa.js', 'www/prueba_nativa.js'); quitar('</body>', '<script src="prueba_nativa.js"></script></body>'); }
await writeFile('www/index.html', h);
console.log('www listo' + (prueba ? ' (con pruebas)' : ''));
