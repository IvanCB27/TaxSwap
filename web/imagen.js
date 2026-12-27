/* imagen.js — prepara la foto antes del OCR y lee el código.
   MOTIVO: el OCR falla sobre todo por fondo, sombra, inclinación y letra pequeña. Se corrige en ese orden.
   Todo ocurre en el teléfono: la foto no se envía ni se guarda. */
(function () {
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const ctx = c => c.getContext('2d', { willReadFrequently: true });
function dibujar(src, w, h, sx = 0, sy = 0, sw = src.width, sh = src.height, ang = 0) {
  const c = lienzo(w, h), g = ctx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  if (ang) { g.translate(c.width / 2, c.height / 2); g.rotate(ang); g.translate(-c.width / 2, -c.height / 2); }
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height); return c;
}
function gris(c) { const d = ctx(c).getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; j < o.length; i += 4, j++) o[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; return o; }
function otsu(g) { const h = new Float64Array(256); for (const v of g) h[v]++; let s = 0; h.forEach((n, i) => s += n * i); let sb = 0, wb = 0, m = 0, t = 128; for (let i = 0; i < 256; i++) { wb += h[i]; if (!wb) continue; const wf = g.length - wb; if (!wf) break; sb += i * h[i]; const x = wb * wf * (sb / wb - (s - sb) / wf) ** 2; if (x > m) { m = x; t = i; } } return t; }
// Recorte: la mancha clara más grande es el papel
function papel(src) {
  const k = 240 / Math.max(src.width, src.height), c = dibujar(src, src.width * k, src.height * k), W = c.width, H = c.height, g = gris(c), t = otsu(g) * .92, v = new Uint8Array(W * H); let mejor = null;
  for (let i = 0; i < g.length; i++) if (!v[i] && g[i] > t) { const p = [i]; v[i] = 1; let n = 0, a = W, b = 0, e = H, f = 0; while (p.length) { const q = p.pop(), x = q % W, y = (q / W) | 0; n++; if (x < a) a = x; if (x > b) b = x; if (y < e) e = y; if (y > f) f = y; for (const r of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (r >= 0 && r < g.length && !v[r] && g[r] > t) { v[r] = 1; p.push(r); } } if (!mejor || n > mejor.n) mejor = { n, a, b, e, f }; }
  if (!mejor) return [0, 0, src.width, src.height]; const { a, b, e, f, n } = mejor, ar = (b - a) * (f - e);
  if (ar < W * H * .12 || n < ar * .45) return [0, 0, src.width, src.height]; // recorte dudoso: usar todo
  // Margen extra: con sombra, un borde del papel queda oscuro y se perdía el último dígito de los precios
  const mx = (b - a) * .09, my = (f - e) * .03, x = Math.max(0, a - mx) / k, y = Math.max(0, e - my) / k;
  return [x, y, Math.min(src.width - x, (b - a + 2 * mx) / k), Math.min(src.height - y, (f - e + 2 * my) / k)];
}
// Quita sombras: divide cada punto entre el brillo del papel a su alrededor
function aplanar(c) {
  const W = c.width, H = c.height, k = 8, m = dibujar(c, Math.ceil(W / k), Math.ceil(H / k)), w = m.width, h = m.height, g = gris(m), f = new Uint8Array(w * h), R = 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let M = 0; for (let j = Math.max(0, y - R); j <= Math.min(h - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) if (g[j * w + i] > M) M = g[j * w + i]; f[y * w + x] = M; }
  const G = gris(c), id = ctx(c).createImageData(W, H), d = id.data;
  for (let y = 0; y < H; y++) { const fy = Math.min(h - 1.001, y / k), y0 = fy | 0, ty = fy - y0, y1 = Math.min(h - 1, y0 + 1); for (let x = 0; x < W; x++) { const fx = Math.min(w - 1.001, x / k), x0 = fx | 0, tx = fx - x0, x1 = Math.min(w - 1, x0 + 1); const b = (f[y0 * w + x0] * (1 - tx) + f[y0 * w + x1] * tx) * (1 - ty) + (f[y1 * w + x0] * (1 - tx) + f[y1 * w + x1] * tx) * ty; let q = G[y * W + x] / Math.max(40, b); q = (q - .25) / .65; const o = (y * W + x) * 4; d[o] = d[o + 1] = d[o + 2] = q <= 0 ? 0 : q >= 1 ? 255 : q * 255; d[o + 3] = 255; } }
  ctx(c).putImageData(id, 0, 0); return c;
}
// Inclinación: ángulo en que las filas de texto quedan más marcadas (±10°)
function angulo(c) {
  const k = 500 / Math.max(c.width, c.height), m = dibujar(c, c.width * k, c.height * k), W = m.width, H = m.height, g = gris(m), px = []; for (let i = 0; i < g.length; i++) if (g[i] < 140) px.push(i % W, (i / W) | 0);
  const nota = a => { const s = Math.tan(a * Math.PI / 180), h = new Float64Array(H + 400); for (let i = 0; i < px.length; i += 2) h[Math.round(px[i + 1] - (px[i] - W / 2) * s) + 200]++; let r = 0; for (let i = 1; i < h.length; i++) r += (h[i] - h[i - 1]) ** 2; return r; };
  let b = 0, n = nota(0) * 1.02; for (let a = -10; a <= 10; a += .5) { const v = nota(a); if (v > n) { n = v; b = a; } } for (let a = b - .4; a <= b + .4; a += .1) { const v = nota(a); if (v > n) { n = v; b = a; } } return Math.abs(b) < .2 ? 0 : b;
}
// Nitidez: diferencia entre vecinos en los bordes más marcados. Baja = borrosa.
function nitidez(c) {
  const W = Math.min(900, Math.round(c.width)), m = dibujar(c, W, Math.max(3, Math.round(c.height * W / c.width))), g = gris(m);
  const h = new Uint32Array(1021); let n = 0, s = 0; // histograma en vez de sort(): mismo percentil 98, sin ordenar (máximo posible: 4 x 255)
  for (let y = 1; y < m.height - 1; y += 2) for (let x = 1; x < W - 1; x += 2) { const i = y * W + x; h[Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W])]++; n++; }
  if (!n) return 0;
  const k = (n * .98) | 0; for (let i = 0; i < 1021; i++) { s += h[i]; if (s > k) return i; } return 1020;
}
function rotarCompleto(src, rad) {
  const co = Math.abs(Math.cos(rad)), si = Math.abs(Math.sin(rad));
  const nw = Math.ceil(src.width * co + src.height * si), nh = Math.ceil(src.width * si + src.height * co);
  const c = lienzo(nw, nh), g = ctx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  g.translate(c.width / 2, c.height / 2); g.rotate(rad); g.drawImage(src, -src.width / 2, -src.height / 2); return c;
}
// aplana=false deja la foto con sus tonos: sirve para comparar qué prefiere cada lector de texto
function preparar(src, aplana = true) {
  const [x, y, w, h] = papel(src);
  // Ancho objetivo 1400 px; en boletas muy largas se permite más alto para no encoger el ancho y perder legibilidad
  const maxH = h / w > 4.2 ? 5600 : 4200, maxPx = 6500000;
  const k = Math.min(1400 / w, maxH / h, Math.sqrt(maxPx / (w * h)), 4), base = dibujar(src, w * k, h * k, x, y, w, h), nit = nitidez(base);
  let a; if (aplana) { aplanar(base); a = angulo(base); } else { const m = aplanar(dibujar(base, base.width / 2, base.height / 2)); a = angulo(m); }
  const fin = a ? rotarCompleto(base, -a * Math.PI / 180) : base;
  return { lienzo: fin, angulo: a, nitidez: nit };
}
async function leerCodigo(src, prep) { // orden: zona inferior (QR SUNAT), original/reducida, ampliada, corregida
  const base = typeof src.getContext === 'function' ? src : dibujar(src, src.width, src.height);
  const t = Math.max(base.width, base.height), ops = { formats: ['QRCode', 'PDF417'], tryHarder: true, maxNumberOfSymbols: 4 };
  const pr = [
    () => base.height > base.width * 1.4 ? dibujar(base, Math.min(1800, base.width), Math.min(1800, base.width) * (base.height * .45) / base.width, 0, base.height * .55, base.width, base.height * .45) : null,
    () => t > 2200 ? dibujar(base, base.width * 1800 / t, base.height * 1800 / t) : base,
    () => t > 2200 ? base : null,
    () => t < 2400 ? dibujar(base, base.width * Math.min(3, 3000 / t), base.height * Math.min(3, 3000 / t)) : null,
    () => prep && prep.lienzo
  ];
  let otro = null;
  for (const f of pr) {
    try {
      const c = f(); if (!c) continue;
      for (const r of await ZXingWASM.readBarcodes(ctx(c).getImageData(0, 0, c.width, c.height), ops)) {
        if (Lector.leerCodigo(r.text)) return r.text;
        otro = otro || r.text;
      }
    } catch (e) { console.warn('leerCodigo paso falló', e); }
  }
  return otro;
}
window.Imagen = { dibujar, preparar, leerCodigo };
})();
