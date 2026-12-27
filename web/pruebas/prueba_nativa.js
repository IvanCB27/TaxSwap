/* Medición automática con ML Kit en el emulador. Compara dos formas de preparar la foto y repite sin usar el QR.
   Al final deja abierta la boleta de ejemplo para la captura de pantalla. */
(async () => {
const di = t => Nativo.registrar(t);
try {
  await Nativo.guardar({ g: [], com: {}, pres: 12345 }); const v = await Nativo.cargar(); await di('GUARDADO ' + (v && v.pres === 12345 ? 'OK' : 'FALLA')); await Nativo.guardar({ g: [], com: {}, pres: 0 });
  const T = await (await fetch('fotos/casos.json')).json(), R = {};
  for (const c of T) {
    const f = await (await fetch('fotos/' + c.f)).blob();
    for (const aplana of [true, false]) {
      const o = await Motor.leer(f, 0, aplana);
      for (const qr of [true, false]) {
        const b = qr ? o : Lector.leerBoleta(o.palabras, null), g = { total: b.total, items: b.items.map(i => i.importe), fecha: b.fecha, num: b.serie + '-' + b.numero, ruc: b.ruc };
        const mal = Object.keys(g).filter(k => JSON.stringify(g[k]) !== JSON.stringify(c[k])), k = (aplana ? 'corregida' : 'natural') + (qr ? ' conQR' : ' sinQR');
        const r = R[k] ||= { ok: 0, n: 0, ms: 0, sinAviso: 0 }; r.n++; r.ms += o.ms; if (!mal.length) r.ok++; else if (b.revision.every(x => x[0] !== 'mal')) r.sinAviso++;
        if (mal.length) await di(`FALLA ${c.f} ${k} ` + JSON.stringify(Object.fromEntries(mal.map(k => [k, g[k]]))) + (qr ? '' : ' TEXTO ' + b.filas.join(' / ').slice(0, 900)));
      }
    }
  }
  for (const k in R) await di(`RESUMEN ${k}: ${R[k].ok}/${R[k].n}, ${Math.round(R[k].ms / R[k].n)} ms, errores sin aviso: ${R[k].sinAviso}`);
  document.getElementById('ejemplo').click(); for (let i = 0; i < 60 && document.getElementById('v-revisar').hidden; i++) await new Promise(r => setTimeout(r, 500));
  await di(document.getElementById('v-revisar').hidden ? 'EJEMPLO FALLA' : 'EJEMPLO OK');
} catch (e) { await di('ERROR ' + (e && e.message || e)); }
await di('FIN');
})();
