/* nativo.js — une la web con Android. En el navegador no hace nada y la app sigue usando Tesseract y localStorage. */
(function () {
const cap = window.Capacitor, es = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
const pedir = (m, o = {}) => cap.nativePromise('Boletas', m, o);
const base64 = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
window.Nativo = {
  es,
  async leer(lienzo) { // JPEG 92: unas 10 veces menos datos que PNG al pasar a Android, sin pérdida visible en el texto
    const b = await new Promise(ok => lienzo.toBlob(ok, 'image/jpeg', .92)); if (!b) throw Error('Sin memoria para la imagen');
    return (await pedir('leer', { imagen: await base64(b) })).palabras;
  },
  cargar: async () => { const r = await pedir('cargar'); return r && r.datos ? JSON.parse(r.datos) : null; },
  guardar: d => pedir('guardar', { datos: JSON.stringify(d) }),
  exportar: (nombre, texto, mime) => pedir('exportar', { nombre, texto, mime }),
  borrarFotos: () => es ? pedir('borrarFotos').catch(() => {}) : null,
  registrar: t => pedir('registrar', { texto: t })
};
})();
