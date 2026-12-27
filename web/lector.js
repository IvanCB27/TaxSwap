/* lector.js — convierte palabras con posición (OCR) + código QR/PDF417 en una boleta ordenada.
   No toca la pantalla: solo funciones puras, para poder probarlo aparte y reutilizarlo en Capacitor.
   DECISIONES
   - Sin plantillas por tienda: se usa la posición de las palabras (filas y columna derecha de importes).
   - El código (QR o PDF417) manda sobre el OCR en total, IGV, fecha y número, porque no depende del diseño.
   - Montos en céntimos enteros, para evitar errores de redondeo con decimales.
   - El documento del comprador que viene en el código se descarta, y los DNI del texto se tapan. */
(function (raiz) {
const limpiar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const cent = s => { // "1,250.00" | "20,00" | "200.000" | "(5.00)" -> céntimos
  const raw = String(s).trim();
  const par = /^\s*(?:S\/\.?|US\$)?\s*\([^)]+\)\s*$/i.test(raw);
  s = raw.replace(/[^\d.,-]/g, ''); if (!/\d/.test(s)) return null;
  const neg = par || /^-|-$/.test(s); s = s.replace(/-/g, '');
  const p = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const n = p < 0 ? +s : +(s.slice(0, p).replace(/[.,]/g, '') + '.' + s.slice(p + 1));
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) : null;
};
const RE_MONTO = /^[-(]?(?:S\/\.?|US\$)?-?(?:\d{1,3}(?:[.,]\d{3})+|\d+)[.,]\d{1,3}\)?-?$/i; // 1 decimal: el OCR a veces pierde el último cero; la suma lo comprueba
const tokenMonto = t => RE_MONTO.test(t.replace(/[|:;'"]+$/,''));

// RUC: el último dígito es de control (módulo 11). Detecta un dígito mal leído.
function rucValido(r) {
  if (!/^(10|15|16|17|20)\d{9}$/.test(r)) return false;
  const f = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]; let s = 0; f.forEach((x, i) => s += x * r[i]);
  return (11 - s % 11) % 10 === +r[10];
}
function fechaISO(s) {
  let m = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s), a, b, c;
  if (m) [, a, b, c] = m; else { m = /(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/.exec(s); if (!m) return null; [, c, b, a] = m; if (a.length === 2) a = '20' + a; }
  const y = +a, mo = +b, d = +c;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2099) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${a}-${b.padStart(2, '0')}-${c.padStart(2, '0')}`;
}
// Código SUNAT: RUC|tipo|serie|número|IGV|total|fecha|(doc. comprador: se descarta)...
function leerCodigo(txt) {
  if (!txt) return null;
  const p = txt.split('|').map(x => x.trim());
  if (p.length < 6 || !/^\d{11}$/.test(p[0])) return null;
  let [ruc, tipo, serie, num, ...r] = p;
  const j = /^([A-Z0-9]{4})-(\d+)$/i.exec(serie); // algunos emisores juntan serie-número
  if (j) { r.unshift(num); serie = j[1]; num = j[2]; }
  if (!/^\d+$/.test(num)) return null;
  const fecha = r.slice(2).map(fechaISO).find(Boolean) || null;
  return { ruc, tipo: /^\d{1,2}$/.test(tipo) ? tipo.padStart(2, '0') : tipo, serie: serie.toUpperCase(), numero: String(+num), igv: cent(r[0]), total: cent(r[1]), fecha };
}
// "SON: VEINTE Y DOS 00/100 SOLES" -> 2200. Es una segunda lectura independiente del total.
const NUM = { CERO:0,UN:1,UNO:1,UNA:1,DOS:2,TRES:3,CUATRO:4,CINCO:5,SEIS:6,SIETE:7,OCHO:8,NUEVE:9,DIEZ:10,ONCE:11,DOCE:12,TRECE:13,CATORCE:14,QUINCE:15,DIECISEIS:16,DIECISIETE:17,DIECIOCHO:18,DIECINUEVE:19,VEINTE:20,VEINTIUN:21,VEINTIUNO:21,VEINTIDOS:22,VEINTITRES:23,VEINTICUATRO:24,VEINTICINCO:25,VEINTISEIS:26,VEINTISIETE:27,VEINTIOCHO:28,VEINTINUEVE:29,TREINTA:30,CUARENTA:40,CINCUENTA:50,SESENTA:60,SETENTA:70,OCHENTA:80,NOVENTA:90,CIEN:100,CIENTO:100,DOSCIENTOS:200,TRESCIENTOS:300,CUATROCIENTOS:400,QUINIENTOS:500,SEISCIENTOS:600,SETECIENTOS:700,OCHOCIENTOS:800,NOVECIENTOS:900 };
const PAL_MON = new Set(['Y', 'CON', 'SOL', 'SOLES', 'NUEVO', 'NUEVOS', 'DOLAR', 'DOLARES', 'PEN', 'USD']);
function letrasACent(t) {
  const m = /([A-Z\s]+?)\s*(?:CON|Y)?\s*(\d{2})\s*\/\s*7?1[0O]{2}/.exec(limpiar(t).replace(/[^A-Z0-9\/\s]/g, ' '));
  if (!m) return null; let tot = 0, g = 0, hay = false;
  for (const w of m[1].split(/\s+/)) {
    if (w === 'MIL') { tot += (g || 1) * 1000; g = 0; hay = true; }
    else if (w in NUM) { g += NUM[w]; hay = true; }
    else if (hay && w && !PAL_MON.has(w)) return null; // palabra mal leída: mejor no opinar
  }
  return hay ? (tot + g) * 100 + +m[2] : null;
}
// Une palabras en filas comparando con la palabra vecina más cercana: tolera papel algo curvo.
function enFilas(ws) {
  ws = ws.filter(w => w.t.trim() && !/^[|_—–\-=~.·'"“”‘’]+$/.test(w.t)); if (!ws.length) return [];
  const hs = ws.map(w => w.y1 - w.y0).sort((a, b) => a - b), h = hs[hs.length >> 1], L = [];
  for (const w of [...ws].sort((a, b) => a.x0 - b.x0)) {
    const y = (w.y0 + w.y1) / 2; let best = null, d0 = h * .75;
    for (const l of L) { const u = l[l.length - 1], d = Math.abs((u.y0 + u.y1) / 2 - y); if (d < d0 && w.x0 > u.x0 + (u.x1 - u.x0) * .5) { d0 = d; best = l; } }
    best ? best.push(w) : L.push([w]);
  }
  return L.map(p => ({ p, y: p.reduce((s, w) => s + w.y0 + w.y1, 0) / p.length / 2, t: p.map(w => w.t).join(' ') }))
    .map(l => (l.u = limpiar(l.t), l)).sort((a, b) => a.y - b.y);
}
const montos = l => l.p.filter(w => tokenMonto(w.t));
const ultimo = l => { const m = montos(l); return m.length ? cent(m[m.length - 1].t) : null; };
const letras = s => (s.match(/[A-ZÑ]/g) || []).length;
const RE_CAB = /\b(CANT|DESCRIP|PRECIO|P\.? ?UNIT|P\/U|IMPORT|PRODUCTO|ARTICULO)/;
const RE_FIN = /\b(OP(ER)?\w*\.? ?(GRAV|EXON|INAF|GRAT)|GRAVAD[AO]|EXONERAD[AO]|INAFECT[AO]|EXPORTACI|SUB ?-?TOTAL|TOTAL|I\.? ?G\.? ?V|IMPORTE EN LETRAS|SON ?:)/;
const RE_DESC = /\b(DSCTO|DESCUENTO|DCTO|DESC\.|PROMO|AHORRO)/;
const UNI = /^(UND?|UNIDAD(ES)?|NIU|ZZ|KGM?|KILOS?|LTS?|LITROS?|GLN?|CJA|BOL|PQT|X)\.?$/;
const tapar = s => s
  .replace(/\b((?:D\.?N\.?I\.?|DOC\.?\s*(?:DE\s+)?IDENTIDAD|IDENTIDAD|C\.?E\.?|PASAPORTE)\s*[:.#-]?\s*)[A-Z0-9]{6,12}\b/gi, '$1********')
  .replace(/\b((?:R\.?U\.?C\.?\s*(?:DEL\s+)?(?:CLIENTE|ADQUIR(?:I)?ENTE|COMPRADOR))\s*[:.#-]?\s*)\d{11}\b/gi, '$1***********')
  .replace(/^(.{0,3}(?:CLIENTE|ADQUIR(?:I)?ENTE|SE[ÑN]OR\(?E?S?\)?|NOMBRE|RAZ[OÓ]N\s+SOCIAL\s+CLIENTE)\b).*/i, '$1 (oculto)');
const claveUnica = b => b && b.ruc && b.serie && b.numero ? `${b.ruc}|${b.tipo || '03'}|${String(b.serie).trim().toUpperCase()}|${String(b.numero).trim()}` : '';

function items(filas) {
  // 1) Zona de productos: entre la cabecera de columnas y la primera línea de totales
  let ini = -1, cab = null;
  filas.forEach((l, i) => { const n = (l.u.match(/CANT|DESCRIP|PRECIO|UNIT|P\/U|IMPORT|TOTAL|PRODUCTO|ARTICULO|COD\b/g) || []).length;
    if (ini < 0 && n >= 2 && RE_CAB.test(l.u) && !montos(l).length) { ini = i + 1; cab = l; } });
  if (ini > 0) while (filas[ini] && RE_CAB.test(filas[ini].u) && !montos(filas[ini]).length && filas[ini].p.length <= 3) ini++;
  if (ini < 0) { // sin cabecera: empezar después de los datos generales
    filas.forEach((l, i) => { if (/\b(FECHA|HORA|R\.?U\.?C|DNI|CLIENTE|CAJER|MONEDA|TICKET|[BF][A-Z0-9]{3} ?- ?\d+)/.test(l.u) && !filas.slice(0, i).some(x => RE_FIN.test(x.u) && montos(x).length)) ini = i + 1; });
    if (ini < 0) ini = 0;
  }
  let fin = filas.findIndex((l, i) => i >= ini && RE_FIN.test(l.u) && (montos(l).length || /SON ?:|LETRAS|^\W*(SUB ?-?)?TOTAL|GRAVAD[AO]|EXONERAD/.test(l.u)));
  if (fin < 0) fin = filas.length;
  // Quitar manchas leídas como letras al inicio de la fila ("D 2 PARACETAMOL")
  const z = filas.slice(ini, fin).map(l => { let p = l.p; while (p.length > 1 && p[0].c < 75 && !/\d/.test(p[0].t) && p[0].t.length < 4 && !/^[\[(]/.test(p[0].t)) p = p.slice(1); return { ...l, p, t: p.map(w => w.t).join(' ') }; });
  if (!z.length) return [];
  // 2) Columna de importes: borde derecho común. Evita confundir números que son parte del nombre.
  let der = Math.max(...z.flatMap(l => montos(l).map(w => w.x1)), 0);
  // Si el OCR perdió el punto en TODOS los precios ("700", "890"), la columna se ubica con esos enteros
  if (!der) der = Math.max(...z.flatMap(l => l.p.filter(w => /^\d{3,6}$/.test(w.t)).map(w => w.x1)), 0);
  const ancho = Math.max(...filas.flatMap(l => l.p.map(w => w.x1))) - Math.min(...filas.flatMap(l => l.p.map(w => w.x0)));
  const bordes = z.filter(l => /^(\[\d{1,3}\].*|[\[(]?\d{1,4}([.,]\d{1,3})?[\])]?|\[)$/.test(l.p[0].t) && l.p.length > 1).map(l => l.p[0].x0).sort((a, b) => a - b);
  const izq = bordes.length ? bordes[bordes.length >> 1] : Math.min(...z.map(l => l.p[0].x0)); // mediana: no la mueve una mancha
  // Punto decimal perdido ("890" en vez de "8.90"): solo se acepta dentro de la columna de importes
  const sinPunto = w => /^\d{3,6}$/.test(w.t), valor = w => sinPunto(w) ? +w.t : cent(w.t);
  const an = z.map(l => {
    const imp = [...l.p].reverse().find(w => (tokenMonto(w.t) || (sinPunto(w) && Math.abs(w.x1 - der) < ancho * .03)) && w.x1 > der - ancho * .07);
    const porX = /(\d{1,4}(?:[.,]\d{1,3})?)\s*[xX*×]\s*(\d+[.,]\d{2,3})\b/.exec(l.t); // "3 x 4.20"
    // fuera de las columnas (a la derecha del importe o a la izquierda de la cantidad) solo hay ruido del fondo
    let p = l.p.filter(w => w !== imp && w.x0 < der && !(bordes.length && w.x1 < izq + 4)), cant = null, pu = null;
    // cantidad: número al borde izquierdo ("1", "[1]", "1.000"). Un código de barras no cuenta.
    const m0 = p[0] && /^[\[(]?(\d{1,4}(?:[.,]\d{1,3})?)[\])]?$/.exec(p[0].t);
    const pega = p[0] && /^\[(\d{1,3})\](\S+)$/.exec(p[0].t); // "[1]ZZ"
    if (pega) p = [{ ...p[0], t: '[' + pega[1] + ']' }, { ...p[0], t: pega[2] }, ...p.slice(1)];
    const m1 = pega ? [0, pega[1]] : m0, junto = p[1] && /^\[$/.test(p[0].t) && /^\d{1,3}$/.test(p[1].t);
    if (p[0] && Math.abs(p[0].x0 - izq) < ancho * .08 && !(imp && porX)) {
      if (junto) { cant = +p[1].t; p = p.slice(2); if (p[0] && /^\]$/.test(p[0].t)) p = p.slice(1); }
      else if (m1) { cant = +m1[1].replace(',', '.'); p = p.slice(1); }
    }
    if (imp && porX) { cant = +porX[1].replace(',', '.'); pu = cent(porX[2]); const k = p.findIndex(w => /^[xX*×]$/.test(w.t) || /\d[xX*×]\d/.test(w.t)); if (k >= 0) p = p.slice(0, Math.max(0, /^[xX*×]$/.test(p[k].t) ? k - 1 : k)); }
    else if (imp) { const u = [...p].reverse().find(w => (/[.,]\d{2,3}$/.test(w.t) && tokenMonto(w.t) || (sinPunto(w) && cant && Math.abs(+w.t * cant - valor(imp)) <= 2)) && w.x0 > izq + ancho * .3); if (u && !(cant === null && p.length > 1 && u === p[0])) { pu = valor(u); p = p.filter(w => w !== u); } }
    if (cant !== null) while (p[0] && (UNI.test(limpiar(p[0].t)))) p = p.slice(1);
    p = p.filter(w => !/^\d{7,14}$/.test(w.t) && !/^S\/\.?$/i.test(w.t) && !/^[\[\]|*]$/.test(w.t));
    return { porX: !!porX, imp: imp ? valor(imp) : null, conf: imp ? imp.c : null, cant, pu, txt: p.map(w => w.t).join(' '), u: l.u };
  });
  // 3) Unir líneas de un mismo producto
  const out = [], nuevo = a => ({ desc: a.txt, cant: a.cant, pu: a.pu, importe: a.imp, conf: a.conf });
  const conInicio = an[0].cant !== null && !an[0].porX; // "cantidad primero" frente a "nombre primero"
  if (conInicio) {
    let it = null;
    for (const a of an) {
      if (a.imp !== null && it && it.importe !== null && a.cant === null && (letras(limpiar(a.txt)) >= 3)) { it = nuevo(a); out.push(it); continue; }
      if (a.cant !== null && (!it || it.importe !== null)) { it = nuevo(a); out.push(it); continue; }
      if (!it) continue;
      it.desc = (it.desc + ' ' + (a.cant !== null ? a.cant + ' ' : '') + a.txt).trim();
      if (a.imp !== null && it.importe === null) { it.importe = a.imp; it.pu = a.pu; it.conf = a.conf; }
    }
  } else {
    let pend = '';
    for (const a of an) {
      if (a.imp === null) { pend = (pend + ' ' + a.txt).trim(); continue; }
      const n = nuevo(a);
      if (letras(limpiar(a.txt)) < 3) n.desc = pend || a.txt;       // "2 x 3.50 7.00": el nombre está arriba
      else if (pend) { out.length ? out[out.length - 1].desc += ' ' + pend : n.desc = pend + ' ' + n.desc; }
      pend = ''; out.push(n);
    }
    if (pend && out.length) out[out.length - 1].desc += ' ' + pend;
  }
  return out.filter(i => i.importe !== null && i.importe !== 0).map(i => {
    if (RE_DESC.test(limpiar(i.desc)) && i.importe > 0) i.importe = -i.importe; // descuento impreso sin signo
    if (i.cant === null || !i.cant) {
      const q = i.pu > 0 ? Math.abs(i.importe) / i.pu : 0;
      i.cant = q >= 0.001 && q <= 9999 && Math.abs(Math.round(q * 1000) - q * 1000) < 0.02 ? +q.toFixed(3) : 1;
    }
    i.desc = tapar(i.desc).replace(/^[^\wÁÉÍÓÚÑáéíóúñ]+/, '').replace(/\s+/g, ' ').trim() || 'Producto sin nombre';
    return i;
  });
}

function leerBoleta(palabras, codigoTxt) {
  const filas = enFilas(palabras), cod = leerCodigo(codigoTxt), todo = filas.map(l => l.u).join('\n');
  const r = { origen: {}, avisos: [] }, o = r.origen;
  // RUC del emisor: el primero válido (el del cliente aparece después)
  const rucs = [...todo.replace(/(\d)[ ](?=\d)/g, '$1').matchAll(/(?:^|\D)((?:10|15|16|17|20)\d{9})(?!\d)/g)].map(m => m[1]);
  const rv = rucs.find(rucValido); r.ruc = cod ? cod.ruc : rv || rucs[0] || ''; o.ruc = cod ? 'codigo' : rv ? 'ocr' : 'dudoso';
  r.tipo = cod ? cod.tipo : /NOTA\s+DE\s+CREDITO/.test(todo) ? '07' : /NOTA\s+DE\s+DEBITO/.test(todo) ? '08' : /\bFACTURA\b/.test(todo) ? '01' : '03';
  const sn = /\b([BFE](?=[A-Z0-9]{0,2}\d)[A-Z0-9]{3}) ?[-–— ] ?(\d{1,8}(?: \d{1,6}$)?)(?!\d)/m.exec(todo);
  r.serie = cod ? cod.serie : sn ? sn[1] : ''; r.numero = cod ? cod.numero : sn ? String(+sn[2].replace(' ', '').slice(0, 8)) : ''; o.numero = cod ? 'codigo' : sn ? 'ocr' : 'dudoso';
  const fl = filas.filter(l => fechaISO(l.t) && !/VENC|VIAJE/.test(l.u));
  const f = fl.find(l => /EMISI/.test(l.u)) || fl.find(l => /FECHA/.test(l.u)) || fl[0];
  r.fecha = (cod && cod.fecha) || (f ? fechaISO(f.t) : ''); o.fecha = cod && cod.fecha ? 'codigo' : f ? 'ocr' : 'dudoso';
  r.moneda = /\b(USD|DOLARES)\b|US\$/.test(todo) ? 'USD' : 'PEN';
  // Comercio: razón social antes del RUC; si no, la primera línea legible
  const iR = filas.findIndex(l => /R\.? ?U\.? ?C/.test(l.u)), arriba = filas.slice(0, iR > 0 ? iR + 1 : 6)
    .filter(l => letras(l.u) >= 4 && !/^R\.? ?U\.? ?C|\bTEL|WWW|@|\b(AV|JR|CALLE|MZ|URB|LIMA|SECTOR)\b|BOLETA|FACTURA/.test(l.u) && l.p.reduce((s, w) => s + w.c, 0) / l.p.length > 55);
  const rs = arriba.find(l => /\b(S\.? ?A\.? ?C?\.?|E\.? ?I\.? ?R\.? ?L\.?|S\.? ?R\.? ?L\.?)$/.test(l.u.trim())) || arriba[0];
  r.comercio = rs ? rs.p.filter((w, i, p) => !(w.c < 70 && w.t.length < 4 && (i === 0 || i === p.length - 1))).map(w => w.t).join(' ').replace(/R\.?U\.?C.*$/i, '').trim() : '';
  const gl = filas.find(l => /I\.? ?G\.? ?V/.test(l.u) && ultimo(l) !== null && !/GRAVAD/.test(l.u));
  r.igv = cod && cod.igv !== null ? cod.igv : gl ? ultimo(gl) : null;
  const dl = filas.find(l => /TOTAL/.test(l.u) && RE_DESC.test(l.u) && ultimo(l) !== null); r.descuento = dl ? Math.abs(ultimo(dl)) : 0;
  r.items = items(filas); r.codigo = cod; r.filas = filas.map(l => tapar(l.t));
  // Total: prioridad código (incluye 0.00) > coincidencia OCR + letras > desempate por suma de productos > aviso
  const tl = filas.filter(l => /TOTAL/.test(l.u) && !/GRAVAD|EXONER|INAFEC|I\.?G\.?V|DSCTO|DESCUENTO|SUB|AHORRO|EXPORT|ARTIC|ITEM/.test(l.u) && ultimo(l) !== null);
  const cand = tl.filter(l => !(RE_CAB.test(l.u) && !/IMPORTE TOTAL/.test(l.u)));
  const pref = cand.find(l => /IMPORTE TOTAL|TOTAL A PAGAR|TOTAL VENTA/.test(l.u)) || cand.sort((a, b) => ultimo(b) - ultimo(a))[0];
  const tOcr = pref ? ultimo(pref) : null;
  let tLet = null; filas.forEach((l, i) => { if (tLet === null && /\bSON\b|LETRAS|\/ ?7?100/.test(l.u)) tLet = letrasACent(l.t.replace(/^.*?(SON|LETRAS)\s*:?/i, '') + ' ' + (/\/ ?7?100/.test(l.u) ? '' : filas[i + 1] ? filas[i + 1].t : '')); });
  const S = r.items.reduce((s, i) => s + (i.importe || 0), 0);
  const cuadra = t => t !== null && r.items.length && (Math.abs(S - t) <= 2 || (r.igv && Math.abs(S + r.igv - t) <= 3) || (r.descuento && Math.abs(S - r.descuento - t) <= 2));
  const mon = r.moneda === 'USD' ? 'US$' : 'S/';
  if (cod && cod.total !== null) {
    r.total = cod.total; o.total = 'codigo';
  } else if (tOcr !== null && tLet !== null && tOcr === tLet) {
    r.total = tOcr; o.total = 'doble';
  } else if (tOcr !== null && tLet !== null && tOcr !== tLet) {
    const cO = cuadra(tOcr), cL = cuadra(tLet);
    if (cL && !cO) { r.total = tLet; o.total = 'ocr'; r.avisos.push(['', `Se usó el importe en letras (${mon} ${(tLet / 100).toFixed(2)}) porque coincide con los productos (OCR leyó ${mon} ${(tOcr / 100).toFixed(2)})`]); }
    else if (cO && !cL) { r.total = tOcr; o.total = 'ocr'; r.avisos.push(['', `El total (${mon} ${(tOcr / 100).toFixed(2)}) coincide con los productos, pero en letras se leyó ${mon} ${(tLet / 100).toFixed(2)}`]); }
    else { r.total = tOcr; o.total = 'dudoso'; r.avisos.push(['mal', `El total leído (${mon} ${(tOcr / 100).toFixed(2)}) no coincide con el importe en letras (${mon} ${(tLet / 100).toFixed(2)})`]); }
  } else {
    r.total = tOcr !== null ? tOcr : tLet;
    o.total = r.total !== null ? 'ocr' : 'dudoso';
  }
  return Object.assign(r, { revision: verificar(r) });
}
// Comprobaciones: se repiten en pantalla cada vez que se corrige un dato
function verificar(b) {
  const S = b.items.reduce((s, i) => s + (i.importe || 0), 0), v = [], d = b.total === null ? null : S - b.total;
  const mon = b.moneda === 'USD' ? 'US$' : 'S/';
  if (b.tipo === '07') v.push(['', 'Nota de crédito: se restará del gasto mensual en el resumen']);
  if (b.total === null) v.push(['mal', 'Falta el total']);
  else if (!b.items.length) v.push(['mal', 'No se reconocieron productos']);
  else if (Math.abs(d) <= 2) v.push(['ok', 'Los productos suman el total']);
  else if (b.igv && Math.abs(S + b.igv - b.total) <= 3) v.push(['ok', 'Los productos más IGV suman el total']);
  else if (b.descuento && Math.abs(S - b.descuento - b.total) <= 2) v.push(['ok', 'Los productos menos el descuento suman el total']);
  else v.push(['mal', `Los productos suman ${mon} ${(S / 100).toFixed(2)} y el total es ${mon} ${(b.total / 100).toFixed(2)}`]);
  if (!b.fecha) v.push(['mal', 'Falta la fecha']);
  else {
    const h = new Date(); h.setDate(h.getDate() + 1);
    const maxF = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
    if (b.fecha > maxF || b.fecha < '2010-01-01') v.push(['mal', 'Fecha inusual: revisa que no haya un dígito mal leído']);
  }
  if (b.ruc && (!b.origen || b.origen.ruc !== 'codigo') && !rucValido(b.ruc)) v.push(['mal', 'El RUC no pasa su dígito de control: puede tener un número mal leído']);
  if (b.igv !== null && b.igv !== undefined && b.total !== null && b.total > 0 && (b.igv < 0 || b.igv > b.total * 0.25)) v.push(['mal', `El IGV (${mon} ${(b.igv / 100).toFixed(2)}) parece inconsistente con el total`]);
  if (Array.isArray(b.avisos)) for (const a of b.avisos) v.push(a);
  return v;
}
raiz.Lector = { leerBoleta, leerCodigo, verificar, rucValido, letrasACent, cent, fechaISO, limpiar, enFilas, tapar, claveUnica };
})(typeof window !== 'undefined' ? window : globalThis);
