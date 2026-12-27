// test_lector.js — pruebas unitarias rápidas para lector.js (sin navegador).
// Uso: node pruebas/test_lector.js
const assert = require('node:assert/strict');
const path = require('node:path');
require(path.join(__dirname, '..', 'lector.js'));
const L = globalThis.Lector;

let pasadas = 0;
function test(nombre, fn) {
  fn();
  pasadas++;
  console.log('OK  ' + nombre);
}

const rucConDigito = base10 => {
  const f = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let s = 0;
  f.forEach((x, i) => (s += x * Number(base10[i])));
  return base10 + ((11 - (s % 11)) % 10);
};
const w = (t, x0, y0, x1 = x0 + Math.max(10, t.length * 8), y1 = y0 + 12, c = 95) => ({ t, x0, y0, x1, y1, c });

// ---- cent()
test('cent: formatos estándar, coma decimal, miles y negativos', () => {
  assert.equal(L.cent('1,250.00'), 125000);
  assert.equal(L.cent('20,00'), 2000);
  assert.equal(L.cent('200.000'), 20000);
  assert.equal(L.cent('-5.50'), -550);
  assert.equal(L.cent('5.50-'), -550);
  assert.equal(L.cent('(5.00)'), -500);
  assert.equal(L.cent('S/ (12.35)'), -1235);
  assert.equal(L.cent('US$ (3.20)'), -320);
  assert.equal(L.cent('sin numero'), null);
  assert.equal(L.cent(''), null);
});

// ---- rucValido()
test('rucValido: módulo 11 válido e inválido', () => {
  const r20 = rucConDigito('2061234567');
  const r10 = rucConDigito('1045678912');
  assert.equal(L.rucValido(r20), true);
  assert.equal(L.rucValido(r10), true);
  const malo = r20.slice(0, 10) + ((Number(r20[10]) + 1) % 10);
  assert.equal(L.rucValido(malo), false);
  assert.equal(L.rucValido('99123456789'), false);
  assert.equal(L.rucValido('206123'), false);
});

// ---- fechaISO()
test('fechaISO: formatos válidos y rechazo de fechas imposibles', () => {
  assert.equal(L.fechaISO('2026-12-27'), '2026-12-27');
  assert.equal(L.fechaISO('03/12/2026'), '2026-12-03');
  assert.equal(L.fechaISO('20-12-26'), '2026-12-20');
  assert.equal(L.fechaISO('2026-02-28'), '2026-02-28');
  assert.equal(L.fechaISO('2024-02-29'), '2024-02-29'); // bisiesto
  assert.equal(L.fechaISO('2026-02-29'), null);
  assert.equal(L.fechaISO('31/04/2026'), null);
  assert.equal(L.fechaISO('15/13/2026'), null);
});

// ---- letrasACent()
test('letrasACent: variantes SUNAT con SOLES en medio y errores OCR', () => {
  assert.equal(L.letrasACent('VEINTE Y DOS 00/100 SOLES'), 2200);
  assert.equal(L.letrasACent('SESENTA Y CINCO CON 50/100 SOLES'), 6550);
  assert.equal(L.letrasACent('CIENTO VEINTICINCO CON 00/100 SOLES'), 12500);
  assert.equal(L.letrasACent('VEINTICINCO SOLES CON 50/100'), 2550);
  assert.equal(L.letrasACent('UN MIL DOSCIENTOS NUEVOS SOLES CON 30/100'), 120030);
  assert.equal(L.letrasACent('DIEZ CON 40/7100'), 1040);
  assert.equal(L.letrasACent('DIEZ CON 40/1OO'), 1040);
  assert.equal(L.letrasACent('PALABRA RARA CON 00/100'), null);
});

// ---- leerCodigo()
test('leerCodigo: QR válido, serie-número junto, total 0, rechazo NaN y descarte DNI comprador', () => {
  const r20 = rucConDigito('2061234567');
  const ok = L.leerCodigo(`${r20}|03|B014|00238841|9.99|65.50|2026-11-14|1|44556677|hash=`);
  assert.deepEqual(ok, { ruc: r20, tipo: '03', serie: 'B014', numero: '238841', igv: 999, total: 6550, fecha: '2026-11-14' });
  assert.equal('dni' in ok, false);
  assert.equal(JSON.stringify(ok).includes('44556677'), false);

  const junto = L.leerCodigo(`${r20}|7|BC01-00012|0.00|0.00|2026-12-01|1|12345678|h=`);
  assert.equal(junto.tipo, '07');
  assert.equal(junto.serie, 'BC01');
  assert.equal(junto.numero, '12');
  assert.equal(junto.total, 0);

  const vacioIgv = L.leerCodigo(`${r20}|03|B001|9||15.00|2026-12-01`);
  assert.equal(vacioIgv.igv, null);
  assert.equal(vacioIgv.total, 1500);

  assert.equal(L.leerCodigo(`${r20}|03|B001|ABC|1.80|11.80|2026-12-01`), null);
});

// ---- tapar()
test('tapar: oculta DNI, CE, DOC. IDENTIDAD, ADQUIRIENTE y RUC cliente', () => {
  assert.match(L.tapar('DNI: 44556677'), /\*{8}/);
  assert.match(L.tapar('DOC. IDENTIDAD 44556677'), /\*{8}/);
  assert.match(L.tapar('C.E. 001234567'), /\*{8}/);
  assert.match(L.tapar('CLIENTE: JUAN PEREZ'), /\(oculto\)/);
  assert.match(L.tapar('ADQUIRIENTE: MARIA LOPEZ'), /\(oculto\)/);
  assert.match(L.tapar('RUC CLIENTE: 10456789123'), /\*{11}/);
});

// ---- leerBoleta() + verificar()
test('leerBoleta: respeta total 0.00 cuando viene en código QR', () => {
  const r20 = rucConDigito('2061234567');
  const qr = `${r20}|03|B001|12|0.00|0.00|2026-12-01`;
  const b = L.leerBoleta([w('TOTAL', 0, 10), w('10.00', 100, 10)], qr);
  assert.equal(b.total, 0);
  assert.equal(b.igv, 0);
  assert.equal(b.origen.total, 'codigo');
});

test('leerBoleta: detecta conflicto OCR vs letras usando suma de productos o avisa', () => {
  const r20 = rucConDigito('2061234567');
  const ws = [
    w('BODEGA', 0, 0), w('PRUEBA', 60, 0), w('SAC', 120, 0),
    w('RUC', 0, 18), w(r20, 35, 18),
    w('B001-0005', 0, 36),
    w('FECHA:', 0, 54), w('01/12/2026', 60, 54),
    w('CANT', 0, 72), w('DESCRIPCION', 50, 72), w('IMPORTE', 220, 72),
    w('1', 0, 90), w('PAN', 50, 90), w('10.00', 220, 90),
    w('1', 0, 108), w('LECHE', 50, 108), w('5.50', 220, 108),
    w('TOTAL', 0, 126), w('15.50', 220, 126),
    w('SON:', 0, 144), w('VEINTE', 40, 144), w('CON', 100, 144), w('50/100', 135, 144), w('SOLES', 195, 144)
  ];
  const b = L.leerBoleta(ws, null);
  assert.equal(b.total, 1550);
  assert.equal(b.avisos.length, 1);
  assert.match(b.avisos[0][1], /coincide con los productos/);
});

test('leerBoleta: cantidad decimal inferida cuando importe/pu no es entero', () => {
  const ws = [
    w('CANT', 0, 0), w('DESCRIPCION', 45, 0), w('P.UNIT', 150, 0), w('TOTAL', 220, 0),
    w('QUESO', 45, 20), w('FRESCO', 95, 20), w('16.00', 150, 20), w('20.00', 220, 20),
    w('IMPORTE', 0, 40), w('TOTAL', 65, 40), w('20.00', 220, 40)
  ];
  const b = L.leerBoleta(ws, null);
  assert.equal(b.items.length, 1);
  assert.equal(b.items[0].cant, 1.25);
  assert.equal(b.items[0].importe, 2000);
});

test('verificar: moneda USD, nota de crédito, fecha inusual e IGV inconsistente', () => {
  const bUsd = L.leerBoleta([
    w('USD', 0, 0),
    w('CANT', 0, 18), w('DESCRIPCION', 45, 18), w('IMPORTE', 200, 18),
    w('1', 0, 36), w('LIBRO', 45, 36), w('5.00', 200, 36),
    w('TOTAL', 0, 54), w('10.00', 200, 54),
    w('FECHA', 0, 72), w('01/12/2086', 50, 72)
  ], null);
  assert.equal(bUsd.moneda, 'USD');
  assert.ok(bUsd.revision.some(([, t]) => t.includes('US$ 5.00') && t.includes('US$ 10.00')));
  assert.ok(bUsd.revision.some(([, t]) => /Fecha inusual/.test(t)));

  const nc = L.verificar({
    tipo: '07', moneda: 'PEN', fecha: '2026-12-01', ruc: rucConDigito('2061234567'),
    origen: { ruc: 'ocr' }, igv: 500, total: 1000, items: [{ desc: 'DEV', cant: 1, importe: 1000 }]
  });
  assert.ok(nc.some(([, t]) => /Nota de crédito/.test(t)));
  assert.ok(nc.some(([, t]) => /IGV/.test(t)));
});

test('claveUnica: combina ruc, tipo, serie y numero', () => {
  assert.equal(L.claveUnica({ ruc: '20612345671', tipo: '03', serie: ' b001 ', numero: '45' }), '20612345671|03|B001|45');
  assert.equal(L.claveUnica({ ruc: '20612345671', serie: 'B001', numero: '' }), '');
});

console.log(`\n${pasadas} pruebas pasaron.`);
