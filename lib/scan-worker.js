// Чтение кодов в отдельном потоке, чтобы большие пачки фото шли быстрее и страница не зависала.
importScripts('zxing.js', 'grid.js');
const ready = ZXingWASM.prepareZXingModule({overrides: {locateFile: f => new URL(f, self.location.href).href}, fireImmediately: true});

// Подготовка снимка. На этикетках бывают тонкие белые полоски поперёк кода (пропуски печати) и полутень: из-за них рвётся контур кода.
// c: выравнивание местного контраста, s: резкость, o: заклеить тонкие светлые полоски
function clahe(g, w, h, clip) {
  const N = 8, tw = w / N, th = h / N, L = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = Math.floor(i * tw), x1 = Math.max(x0 + 1, Math.floor((i + 1) * tw)), y0 = Math.floor(j * th), y1 = Math.max(y0 + 1, Math.floor((j + 1) * th)), H = new Float32Array(256);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) H[g[y * w + x]]++;
    const n = (x1 - x0) * (y1 - y0), m = Math.max(1, clip * n / 256); let ex = 0, s = 0; const t = new Float32Array(256);
    for (let k = 0; k < 256; k++) if (H[k] > m) { ex += H[k] - m; H[k] = m; }
    for (let k = 0; k < 256; k++) { s += H[k] + ex / 256; t[k] = s * 255 / n; }
    L.push(t);
  }
  const o = new Uint8ClampedArray(g.length);
  for (let y = 0; y < h; y++) {
    const v = Math.min(N - 1, Math.max(0, y / th - .5)), j = Math.min(N - 2, v | 0), b = v - j;
    for (let x = 0; x < w; x++) {
      const u = Math.min(N - 1, Math.max(0, x / tw - .5)), i = Math.min(N - 2, u | 0), a = u - i, p = g[y * w + x], q = j * N + i;
      o[y * w + x] = (L[q][p] * (1 - a) + L[q + 1][p] * a) * (1 - b) + (L[q + N][p] * (1 - a) + L[q + N + 1][p] * a) * b;
    }
  }
  return o;
}
function line(g, w, h, r, f) { // проход по строкам и столбцам: f(min или max) в окне 2r+1
  let a = g;
  for (const [st, n, m, nx] of [[1, w, h, w], [w, h, w, 1]]) {
    const o = new Uint8ClampedArray(a.length);
    for (let l = 0; l < m; l++) for (let i = 0, p = l * nx; i < n; i++, p += st) { let v = a[p]; for (let k = 1; k <= r; k++) { if (i >= k) v = f(v, a[p - k * st]); if (i + k < n) v = f(v, a[p + k * st]); } o[p] = v; }
    a = o;
  }
  return a;
}
function sharp(g, w, h, r) {
  let a = Float32Array.from(g);
  for (let z = 0; z < 2; z++) for (const [st, n, m, nx] of [[1, w, h, w], [w, h, w, 1]]) {
    const o = new Float32Array(a.length);
    for (let l = 0; l < m; l++) { const b = l * nx; let s = 0, c = 0; for (let i = 0; i < Math.min(r, n); i++) { s += a[b + i * st]; c++; } for (let i = 0; i < n; i++) { if (i + r < n) { s += a[b + (i + r) * st]; c++; } if (i > r) { s -= a[b + (i - r - 1) * st]; c--; } o[b + i * st] = s / c; } }
    a = o;
  }
  const o = new Uint8ClampedArray(g.length); for (let i = 0; i < g.length; i++) o[i] = 2.2 * g[i] - 1.2 * a[i]; return o;
}
function prep(d, w, h, how) {
  let g = new Uint8ClampedArray(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  for (const c of how) g = c == 'c' ? clahe(g, w, h, 3) : c == 's' ? sharp(g, w, h, Math.max(2, Math.round(Math.max(w, h) / 600))) : line(line(g, w, h, c == 'O' ? 2 : 1, Math.min), w, h, c == 'O' ? 2 : 1, Math.max);
  for (let i = 0; i < g.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i];
}
onmessage = async e => {
  const {id, w, h, buf, opt, pre, quad} = e.data;
  try {
    await ready;
    const d = new Uint8ClampedArray(buf);
    if (quad) {
      const g = await Grid(d, w, h, quad, async im => { const r = await ZXingWASM.readBarcodes(im, {formats: ['DataMatrix'], tryHarder: true, textMode: 'Plain', maxNumberOfSymbols: 1}); return r.length && r[0].isValid ? r[0].text : ''; });
      return postMessage({id, r: g ? [g] : []});
    }
    if (pre) prep(d, w, h, pre);
    const r = await ZXingWASM.readBarcodes(new ImageData(d, w, h), opt);
    postMessage({id, r: r.map(x => ({text: x.text, isValid: x.isValid, format: x.format, position: x.position}))});
  } catch (err) { postMessage({id, r: [], err: String(err)}); }
};
