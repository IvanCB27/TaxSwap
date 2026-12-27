/* app.js — pantallas, guardado y resumen.
   GUARDADO: localStorage de este navegador, en JSON y con montos en céntimos. Es suficiente para probar;
   en la app instalada se cambiará por una base cifrada. La foto no se guarda. */
{
const $ = i => document.getElementById(i), CLAVE = 'boletas.v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sol = (c, m) => (c < 0 ? '−' : '') + (m === 'USD' ? 'US$ ' : 'S/ ') + (Math.abs(c) / 100).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fecha = f => f.split('-').reverse().join('/');
const CATS = {
  Restaurantes: /RESTAUR|POLLER|CEVICH|CHIFA|CAFE|CAFETER|PIZZ|MENU|BURGER|SANGUCH|PASTELER|HELADER/,
  Comida: /MERCADO|MARKET|MINIMARKET|BODEGA|PLAZA VEA|TOTTUS|METRO|WONG|MASS|TAMBO|PANADER|SUPERMERC|LECHE|ARROZ|YOGURT/,
  Transporte: /TRANSPORT|GRIFO|GASOLIN|GASOHOL|DIESEL|GNV|GLP|PEAJE|TAXI|PASAJE|REPSOL|PRIMAX|PECSA|UBER/,
  Salud: /BOTICA|FARMACIA|INKAFARMA|MIFARMA|CLINICA|HOSPITAL|LABORATOR|MEDIC|PARACETAMOL|IBUPROFEN|AMOXICILIN|TABLETA|CAPSULA|JARABE/,
  Servicios: /INTERNET|TELEFON|CLARO|MOVISTAR|ENTEL|BITEL|LUZ|SEDA|ELECTRIC|AGUA|GAS /,
  Ropa: /POLO |ROPA|CALZADO|ZAPAT|PANTALON|TEXTIL|CAMISA|VESTIDO/,
  Hogar: /SODIMAC|PROMART|MAESTRO|FERRETER|MUEBLE|DETERGENTE|LIMPIEZA/,
  Otros: /$^/
};
const TIPO_NOM = { '01': 'Factura', '03': 'Boleta', '07': 'Nota de crédito', '08': 'Nota de débito' };
const signo = g => g && g.tipo === '07' ? -1 : 1;
const claveDe = g => Lector.claveUnica(g) || (g.ruc && g.serie && g.numero ? `${g.ruc}|${g.tipo || '03'}|${String(g.serie).trim().toUpperCase()}|${String(g.numero).trim()}` : '');
$('r-cat').innerHTML = Object.keys(CATS).map(c => `<option>${c}</option>`).join('');

let D = { g: [], com: {}, pres: 0 }, b = null, foto = null, giro = 0, ocupado = false, tAviso;
try { D = Object.assign(D, JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch (e) { console.warn(e); }
// En Android los gastos van a un archivo privado de la app. Si no se pudieron leer al abrir, no se
// guarda encima: así un fallo de lectura no borra el historial.
let cargado = !Nativo.es;
function persistir() {
  if (Nativo.es) {
    if (!cargado) { avisar('No se pudieron leer tus gastos. Cierra y abre la app antes de guardar.'); return false; }
    Nativo.guardar(D).catch(() => avisar('No se pudo guardar. Exporta un respaldo.')); return true;
  }
  try { localStorage.setItem(CLAVE, JSON.stringify(D)); return true; } catch (e) { avisar('No se pudo guardar en este navegador. Copia o descarga el respaldo.'); return false; }
}
function avisar(t) { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').hidden = true, 3500); }
async function copiar(t, ok) { try { await navigator.clipboard.writeText(t); avisar(ok); } catch (e) { avisar('El navegador no permitió copiar.'); } }
async function descargar(nombre, contenido, mime) {
  if (Nativo.es) { try { return (await Nativo.exportar(nombre, contenido, mime.split(';')[0])).ok; } catch (e) { avisar('No se pudo exportar.'); return false; } }
  const u = URL.createObjectURL(new Blob([contenido], { type: mime })), a = document.createElement('a');
  a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); return true;
}
function ver(v) { for (const x of ['escanear', 'revisar', 'gastos', 'resumen']) $('v-' + x).hidden = x !== v; document.querySelectorAll('nav button').forEach(n => n.dataset.v === v ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current')); if (v === 'gastos') lista(); if (v === 'resumen') meses(); scrollTo(0, 0); }
document.querySelectorAll('nav button').forEach(n => n.onclick = () => n.dataset.v === 'escanear' && b && !b.id ? ver('revisar') : ver(n.dataset.v));

// ---- Escanear
Motor.avance((t, p) => { $('prog-t').textContent = `${t}: ${Math.round(p * 100)} %`; $('prog-b').style.width = p * 100 + '%'; });
async function procesar(f) {
  if (!f || ocupado) return; ocupado = true; foto = f; ver('escanear'); $('error').hidden = true; $('prog').hidden = false; $('prog-t').textContent = 'Preparando';
  try {
    const r = await Motor.leer(f, giro); if (!r.palabras.length) throw Error('vacia');
    const m = D.com[r.ruc]; // lo que corregiste antes para este RUC tiene prioridad
    if (m && m.n) r.comercio = m.n;
    r.cat = m && m.c ? m.c : adivinar(r); b = r; revisar();
  } catch (e) { console.error(e); $('error').textContent = e.message === 'vacia' ? 'No se encontró texto. Acerca más la cámara y vuelve a intentarlo.' : 'No se pudo leer la imagen. Prueba con otra foto en JPG o PNG.'; $('error').hidden = false; }
  $('prog').hidden = true; ocupado = false; Nativo.borrarFotos();
}
const adivinar = r => {
  const com = Lector.limpiar(r.comercio || ''), t = com + ' | ' + Lector.limpiar(r.items.map(i => i.desc).join(' | '));
  return Object.keys(CATS).find(c => CATS[c].test(com)) || Object.keys(CATS).find(c => CATS[c].test(t)) || 'Otros';
};
for (const i of ['camara', 'galeria']) $(i).onchange = e => { const f = e.target.files[0]; e.target.value = ''; giro = 0; procesar(f); };
$('ejemplo').onclick = async () => { giro = 0; try { procesar(await (await fetch('ejemplo.jpg')).blob()); } catch (e) { avisar('No se pudo cargar el ejemplo.'); } };
$('manual').onclick = () => { foto = null; b = { manual: true, comercio: '', fecha: hoy(), cat: 'Otros', ruc: '', tipo: '03', serie: '', numero: '', total: null, moneda: 'PEN', items: [{ desc: '', cant: 1, importe: null }], origen: {}, avisos: [], igv: 0 }; revisar(); };
$('girar').onclick = () => { giro = (giro + 90) % 360; procesar(foto); };

// ---- Revisar
const dec = c => c === null || c === undefined ? '' : (c / 100).toFixed(2);
function revisar() {
  ver('revisar'); $('rev-t').textContent = b.id ? 'Editar gasto' : b.manual ? 'Registrar a mano' : 'Revisa la boleta';
  $('r-comercio').value = b.comercio; $('r-fecha').value = b.fecha || ''; $('r-cat').value = b.cat; $('r-ruc').value = b.ruc;
  $('r-num').value = b.serie ? (b.numero ? b.serie + '-' + b.numero : b.serie) : (b.numero || '');
  $('r-tipo').value = b.tipo || '03'; $('r-moneda').value = b.moneda === 'USD' ? 'USD' : 'PEN';
  $('r-total').value = dec(b.total); $('r-mon').textContent = b.moneda === 'USD' ? 'Total US$' : 'Total S/';
  $('girar').hidden = !foto || !!b.id; $('det').hidden = !b.lienzo; $('descartar').textContent = b.id ? 'Cancelar' : 'Descartar';
  if (b.lienzo) { $('prev').replaceChildren(b.lienzo); $('leido').textContent = b.filas.join('\n'); }
  pintarItems(); comprobar();
}
function pintarItems() {
  $('its').innerHTML = b.items.map((i, k) => `<div class="it"><input data-k="${k}" data-c="desc" aria-label="Producto ${k + 1}" value="${esc(i.desc)}" placeholder="Producto"><div><input data-k="${k}" data-c="cant" class="n" inputmode="decimal" aria-label="Cantidad" value="${esc(i.cant)}"><input data-k="${k}" data-c="importe" class="n" inputmode="decimal" aria-label="Importe" value="${dec(i.importe)}" placeholder="Importe"><button class="txt q" data-q="${k}">Quitar</button></div></div>`).join('');
}
$('its').oninput = e => { const { k, c } = e.target.dataset; if (!c) return; const v = e.target.value; b.items[k][c] = c === 'desc' ? v : c === 'cant' ? +v.replace(',', '.') || 1 : v.trim() ? Lector.cent(v) : null; comprobar(); };
$('its').onclick = e => { const q = e.target.dataset.q; if (q !== undefined) { b.items.splice(q, 1); pintarItems(); comprobar(); } };
$('mas').onclick = () => { b.items.push({ desc: '', cant: 1, importe: null }); pintarItems(); comprobar(); $('its').lastElementChild.querySelector('input').focus(); };
function tomar() {
  b.comercio = $('r-comercio').value.trim(); b.fecha = $('r-fecha').value; b.cat = $('r-cat').value; b.ruc = $('r-ruc').value.trim();
  b.tipo = $('r-tipo').value || '03'; b.moneda = $('r-moneda').value === 'USD' ? 'USD' : 'PEN';
  const raw = $('r-num').value.trim().toUpperCase(), idx = raw.indexOf('-');
  if (idx >= 0) {
    b.serie = raw.slice(0, idx).trim();
    const num = raw.slice(idx + 1).trim();
    b.numero = /^\d+$/.test(num) ? String(+num) : num;
  } else {
    b.serie = raw; b.numero = '';
  }
  b.total = $('r-total').value.trim() ? Lector.cent($('r-total').value) : null;
  $('r-mon').textContent = b.moneda === 'USD' ? 'Total US$' : 'Total S/';
}
for (const i of ['r-comercio', 'r-fecha', 'r-cat', 'r-ruc', 'r-num', 'r-tipo', 'r-moneda', 'r-total']) $(i).addEventListener('input', () => {
  tomar();
  if (i === 'r-total') { b.origen.total = 'manual'; b.avisos = []; }
  comprobar();
});
const doble = () => { const k = claveDe(b); return k ? D.g.find(g => g.id !== b.id && claveDe(g) === k) : null; };
function comprobar() {
  const v = Lector.verificar(b), o = b.origen.total;
  if (o === 'codigo') v.unshift(['ok', 'Total, fecha y número confirmados con el código']); else if (o === 'doble') v.unshift(['ok', 'El total coincide con el importe en letras']); else if (o === 'ocr' && !b.id) v.push(['', 'Sin código legible: compara el total con la boleta']);
  if (b.calidad && !b.id && (b.calidad.nitidez < 42 && b.calidad.confianza < 72)) v.push(['', 'Foto poco nítida: si hay errores, conviene repetirla']);
  if (doble()) v.unshift(['mal', 'Este comprobante ya está registrado']);
  $('ver').innerHTML = v.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
  $('r-total').classList.toggle('dud', b.total === null); $('r-fecha').classList.toggle('dud', !b.fecha);
  const S = b.items.reduce((s, i) => s + (i.importe || 0), 0); $('usar').hidden = !S || S === b.total || o === 'codigo'; $('usar').textContent = 'Usar la suma de los productos: ' + sol(S, b.moneda);
  $('guardar').disabled = !!doble() || b.total === null || !b.fecha; $('guardar').style.opacity = $('guardar').disabled ? .5 : 1;
  $('guardar').textContent = v.some(x => x[0] === 'mal' && /suman (?:S\/|US\$)/.test(x[1])) ? 'Guardar aunque no cuadre' : 'Guardar gasto';
}
$('usar').onclick = () => { b.total = b.items.reduce((s, i) => s + (i.importe || 0), 0); b.origen.total = 'manual'; b.avisos = []; $('r-total').value = dec(b.total); comprobar(); };
$('guardar').onclick = () => {
  tomar();
  const nombre = b.comercio || 'Sin nombre';
  const g = { id: b.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), comercio: nombre, fecha: b.fecha, cat: b.cat, ruc: b.ruc, tipo: b.tipo || '03', serie: b.serie, numero: b.numero, igv: b.igv, total: b.total, moneda: b.moneda, items: b.items.filter(i => i.importe !== null).map(i => ({ desc: i.desc.trim() || 'Producto', cant: i.cant, importe: i.importe })) };
  D.g = D.g.filter(x => x.id !== g.id).concat(g).sort((a, c) => c.fecha.localeCompare(a.fecha));
  if (g.ruc && nombre !== 'Sin nombre') D.com[g.ruc] = { n: nombre, c: g.cat };
  if (persistir()) avisar('Gasto guardado'); b = null; ver('gastos');
};
$('descartar').onclick = () => { const e = b && b.id; b = null; ver(e ? 'gastos' : 'escanear'); };
const enmascararToken = t => /^(?:[0-9]{8}|[0-9]{11})[,.:;]?$/.test(t) ? '*'.repeat(t.replace(/\D/g, '').length) : t.replace(/\b\d{8}\b/g, '********');
$('diag').onclick = () => { // texto + posición, ocultando DNI/cliente y números de documento
  const oc = new Set(b.filas.map((f, i) => /oculto|\*{4}/.test(f) ? i : -1));
  const F = Lector.enFilas(b.palabras).map((l, i) => oc.has(i) || /oculto|\*{4}/.test(Lector.tapar(l.t)) ? '(oculto)' : l.p.map(w => `${enmascararToken(w.t)}@${Math.round(w.x0)},${Math.round(w.y0)},${Math.round(w.x1)},${Math.round(w.y1)},${Math.round(w.c)}`).join(' '));
  copiar(JSON.stringify({ v: 2, calidad: b.calidad, ms: b.ms, tipo: b.tipo, codigo: b.codigo, total: b.total, items: b.items.map(({ desc, cant, importe }) => [desc, cant, importe]), filas: F }), 'Diagnóstico copiado');
};

// ---- Gastos
function lista() {
  const q = Lector.limpiar($('buscar').value), G = D.g.filter(g => !q || Lector.limpiar(g.comercio + ' ' + g.items.map(i => i.desc).join(' ')).includes(q));
  const extra = G.length > 200 ? `<p class="sub" style="margin-top:8px">Mostrando 200 de ${G.length} gastos. Usa el buscador para filtrar.</p>` : '';
  $('lista').innerHTML = G.length ? G.slice(0, 200).map(g => {
    const nc = g.tipo === '07', etqTipo = g.tipo && g.tipo !== '03' ? `, ${TIPO_NOM[g.tipo] || g.tipo}` : '';
    return `<button class="fila" data-id="${esc(g.id)}"><span><b>${esc(g.comercio)}</b><span class="sub">${esc(fecha(g.fecha))}, ${esc(g.cat)}${esc(etqTipo)}, ${g.items.length} ${g.items.length === 1 ? 'producto' : 'productos'}</span></span><span class="n${nc ? ' neg' : ''}">${nc ? '−' : ''}${sol(g.total, g.moneda)}</span></button>`;
  }).join('') + extra : `<p>${D.g.length ? 'Ningún gasto coincide.' : 'Aún no hay gastos. Escanea tu primera boleta.'}</p>`;
}
$('buscar').oninput = lista;
$('lista').onclick = e => { const f = e.target.closest('[data-id]'); if (!f) return; const g = D.g.find(x => x.id === f.dataset.id); foto = null; b = { ...structuredClone(g), tipo: g.tipo || '03', origen: {}, avisos: [] }; revisar(); const x = document.createElement('button'); x.textContent = 'Eliminar gasto'; x.id = 'borrar'; $('borrar')?.remove(); $('descartar').after(x); let s = 0; x.onclick = () => { if (!s++) { x.textContent = 'Toca otra vez para eliminar'; return; } D.g = D.g.filter(y => y.id !== g.id); persistir(); x.remove(); b = null; ver('gastos'); avisar('Gasto eliminado'); }; };
new MutationObserver(() => { if ($('v-revisar').hidden || !b || !b.id) $('borrar')?.remove(); }).observe($('v-revisar'), { attributes: true });
function importarTexto(txt) {
  try {
    const n = JSON.parse(txt);
    const ok = (n.g || []).filter(g => g && typeof g.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(g.fecha) && Number.isInteger(g.total) && Array.isArray(g.items) && g.items.every(i => Number.isInteger(i.importe)));
    if (!ok.length) throw 0;
    const ids = new Set(D.g.map(g => g.id)), claves = new Set(D.g.map(claveDe).filter(Boolean));
    const nv = ok.filter(g => { const k = claveDe(g); if (ids.has(g.id) || (k && claves.has(k))) return false; ids.add(g.id); if (k) claves.add(k); return true; });
    D.g = D.g.concat(nv).sort((a, c) => c.fecha.localeCompare(a.fecha));
    if (n.com && typeof n.com === 'object') D.com = { ...n.com, ...D.com };
    D.pres ||= +n.pres || 0; persistir(); $('rest-t').value = ''; $('rest').hidden = true; lista();
    const omit = ok.length - nv.length;
    avisar(omit ? `${nv.length} agregados, ${omit} duplicados omitidos` : `${nv.length} gastos agregados`);
  } catch (e) { avisar('Ese archivo o texto no es un respaldo válido.'); }
}
const csvCelda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
$('bajar-json').onclick = async () => { if (await descargar(`boletas-${hoy()}.json`, JSON.stringify(D, null, 2), 'application/json;charset=utf-8')) avisar('Respaldo JSON descargado'); };
$('imp-json').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importarTexto(await f.text()); };
$('bajar-csv').onclick = async () => {
  if (!D.g.length) { avisar('No hay gastos para exportar.'); return; }
  const cab = ['fecha', 'tipo', 'comercio', 'ruc', 'serie', 'numero', 'categoria', 'moneda', 'igv', 'total', 'productos'];
  const filas = D.g.map(g => [g.fecha, TIPO_NOM[g.tipo || '03'] || g.tipo, g.comercio, g.ruc, g.serie, g.numero, g.cat, g.moneda || 'PEN', g.igv != null ? (g.igv / 100).toFixed(2) : '', ((signo(g) * g.total) / 100).toFixed(2), g.items.map(i => `${i.cant}x ${i.desc} (${(i.importe / 100).toFixed(2)})`).join(' | ')].map(csvCelda).join(','));
  if (await descargar(`boletas-${hoy()}.csv`, '\uFEFF' + [cab.join(','), ...filas].join('\n'), 'text/csv;charset=utf-8')) avisar('CSV exportado');
};
$('copiar').onclick = () => copiar(JSON.stringify(D), 'Respaldo copiado. Pégalo en un lugar seguro.');
$('abrir-rest').onclick = () => { $('rest').hidden = !$('rest').hidden; };
$('rest-ok').onclick = () => importarTexto($('rest-t').value);

// ---- Resumen (soles separados de dólares; notas de crédito restan)
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const mover = (m, k) => { const [a, n] = m.split('-').map(Number), d = new Date(a, n - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }, nom = m => `${MES[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
function meses() { const M = [...new Set([hoy().slice(0, 7), ...D.g.map(g => g.fecha.slice(0, 7))])].sort().reverse(), a = $('mes').value; $('mes').innerHTML = M.map(m => `<option value="${esc(m)}">${esc(nom(m))}</option>`).join(''); $('mes').value = M.includes(a) ? a : D.g.length ? D.g[0].fecha.slice(0, 7) : M[0]; resumen(); }
$('mes').onchange = resumen;
function resumen() {
  if (!D.g.length) { $('res').innerHTML = '<p style="margin-top:16px">Guarda tu primera boleta y aquí verás el gasto por mes, categoría y tienda.</p>'; return; }
  const m = $('mes').value, S = D.g.filter(g => g.moneda !== 'USD'), de = x => S.filter(g => g.fecha.startsWith(x)), sum = a => a.reduce((s, g) => s + signo(g) * g.total, 0), A = de(m), t = sum(A), p = sum(de(mover(m, -1)));
  const grupo = f => Object.entries(A.reduce((o, g) => (o[f(g)] = (o[f(g)] || 0) + signo(g) * g.total, o), {})).sort((a, c) => c[1] - a[1]);
  const barras = E => {
    if (!E.length) return '<p class="sub">Sin gastos este mes.</p>';
    const mx = Math.max(1, ...E.map(x => Math.abs(x[1])));
    const extra = E.length > 8 ? `<p class="sub">+${E.length - 8} más no mostrados.</p>` : '';
    return E.slice(0, 8).map(([n, v]) => `<div class="bar"><span>${esc(n)}</span><i${v < 0 ? ' class="neg"' : ''} style="width:${Math.max(0, Math.abs(v) / mx * 100)}%"></i><span class="n">${sol(v)}</span></div>`).join('') + extra;
  };
  const H = [5, 4, 3, 2, 1, 0].map(k => mover(m, -k)).map(x => [x, sum(de(x))]), mx = Math.max(1, ...H.map(h => Math.abs(h[1])));
  const dif = p > 0 ? Math.round((t - p) / p * 100) : null;
  const usdArr = D.g.filter(g => g.moneda === 'USD' && g.fecha.startsWith(m)), usdTot = sum(usdArr);
  // Precio unitario de un mismo producto en compras distintas
  const P = {};
  for (const g of S) if (signo(g) > 0) for (const i of g.items) if (i.importe > 0) {
    const k = Lector.limpiar(i.desc).replace(/\s+/g, ' ').trim();
    if (k) (P[k] ||= []).push({ f: g.fecha, c: g.comercio, u: i.importe / (i.cant || 1) });
  }
  const R = Object.entries(P).filter(x => x[1].length > 1).sort((a, c) => c[1].length - a[1].length);
  $('res').innerHTML = `<p class="gran n" style="margin-top:20px">${sol(t)}</p><p>${A.length} ${A.length === 1 ? 'comprobante' : 'comprobantes'}${dif === null ? ', sin gastos el mes anterior para comparar' : `, ${Math.abs(dif)} % ${dif >= 0 ? 'más' : 'menos'} que el mes anterior`}.${usdArr.length ? ` Además, ${usdArr.length} en dólares (${sol(usdTot, 'USD')}).` : ''}</p>
  ${D.pres && t > D.pres ? `<p class="nota">Superaste tu presupuesto por ${sol(t - D.pres)}.</p>` : D.pres ? `<p>Te quedan <b class="n">${sol(D.pres - t)}</b> de tu presupuesto.</p>` : ''}
  <label>Presupuesto mensual (S/)<input id="pres" inputmode="decimal" value="${D.pres ? dec(D.pres) : ''}" placeholder="Sin definir"></label>
  <h2>Por categoría</h2>${barras(grupo(g => g.cat))}<h2>Por tienda</h2>${barras(grupo(g => g.comercio))}
  <h2>Últimos seis meses</h2><div class="meses">${H.map(([x, v]) => `<div class="${x === m ? 'hoy' : ''}"><span class="n">${v ? Math.round(v / 100).toLocaleString('es-PE') : ''}</span><i style="height:${Math.max(2, Math.abs(v) / mx * 110)}px"></i>${MES[+x.slice(5) - 1]}</div>`).join('')}</div>
  <h2>Precio de un producto</h2>${R.length ? `<label>Producto<select id="prod">${R.map((x, k) => `<option value="${k}">${esc(x[0])}</option>`).join('')}</select></label><div id="hist"></div>` : '<p class="sub">Aparece cuando compras el mismo producto dos veces.</p>'}`;
  $('pres').onchange = e => { D.pres = e.target.value.trim() ? Math.max(0, Lector.cent(e.target.value) || 0) : 0; persistir(); resumen(); };
  if (R.length) {
    const h = () => {
      const l = [...R[$('prod').value][1]].sort((a, c) => c.f.localeCompare(a.f)).slice(0, 10);
      const us = l.map(x => x.u), mn = Math.min(...us), M = Math.max(...us);
      const ant = us[us.length - 1], ult = us[0], varP = ant > 0 ? Math.round((ult - ant) / ant * 100) : 0;
      $('hist').innerHTML = `<div class="kpi"><span>Mín: <b class="n">${sol(mn)}</b></span><span>Máx: <b class="n">${sol(M)}</b></span><span>Variación: <b class="n">${varP > 0 ? '+' : ''}${varP} %</b></span></div>` +
        l.map(x => `<div class="bar"><span>${esc(fecha(x.f))}<br><span class="sub">${esc(x.c)}</span></span><i style="width:${x.u / M * 100}%"></i><span class="n">${sol(x.u)}</span></div>`).join('');
    };
    $('prod').onchange = h; h();
  }
}
ver('escanear');
if (Nativo.es) {
  $('nota-datos').textContent = 'Los datos están solo en este teléfono. Si desinstalas la app, se pierden: guarda una copia.';
  Nativo.cargar().then(d => { if (d) D = Object.assign(D, d); cargado = true; if (!$('v-gastos').hidden) lista(); if (!$('v-resumen').hidden) meses(); }).catch(e => { console.error(e); avisar('No se pudieron leer tus gastos guardados.'); });
}
// Conservar la boleta en revisión si la página se recarga por una versión nueva
const hot = window.claude?.hot; hot?.snapshot?.(() => { if (b) tomar(); return { b: b ? { ...b, lienzo: undefined, palabras: undefined, filas: undefined } : null }; });
const vuelve = d => { if (d?.b) { b = d.b; foto = null; revisar(); } }; hot?.ready ? hot.ready(vuelve) : vuelve(hot?.data);
}
