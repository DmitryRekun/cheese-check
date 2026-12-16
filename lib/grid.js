// Запасное чтение датаматрикса, когда плёнка изогнута или замята: находим сетку по рамке кода, подгоняем её внутри
// и собираем код заново по клеткам. Верность проверяет сама читалка (коррекция ошибок) и контрольная цифра GTIN.
const Grid = (() => {
  // Местная нормировка яркости в окне вокруг кода
  function prepare(d, W, H, q) {
    const R = Math.hypot(q[0].x - q[2].x, q[0].y - q[2].y) / 2, cx = (q[0].x + q[2].x) / 2, cy = (q[0].y + q[2].y) / 2;
    const x0 = Math.max(0, Math.floor(cx - 1.8 * R)), y0 = Math.max(0, Math.floor(cy - 1.8 * R)), w = Math.min(W, Math.ceil(cx + 1.8 * R)) - x0, h = Math.min(H, Math.ceil(cy + 1.8 * R)) - y0;
    const g = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * W + x + x0) * 4; g[y * w + x] = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; }
    const r = Math.max(1, Math.round(R * .35)), blur = s => { let a = s; for (let z = 0; z < 3; z++) for (const [st, n, m, nx] of [[1, w, h, w], [w, h, w, 1]]) { const o = new Float32Array(a.length), k = 2 * r * .5 | 0 || 1; for (let l = 0; l < m; l++) { const b = l * nx; let v = 0, c = 0; const at = i => a[b + Math.max(0, Math.min(n - 1, i)) * st]; for (let i = -k; i <= k; i++) v += at(i); c = 2 * k + 1; for (let i = 0; i < n; i++) { o[b + i * st] = v / c; v += at(i + k + 1) - at(i - k); } } a = o; } return a; };
    const m = blur(g), e = new Float32Array(g.length); for (let i = 0; i < g.length; i++) e[i] = Math.abs(g[i] - m[i]); const dv = blur(e); for (let i = 0; i < g.length; i++) e[i] = (g[i] - m[i]) / (dv[i] + 4);
    const at = (x, y) => { x -= x0; y -= y0; x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y; const i = x | 0, j = y | 0, a = x - i, b = y - j, p = j * w + i; return (e[p] * (1 - a) + e[p + 1] * a) * (1 - b) + (e[p + w] * (1 - a) + e[p + w + 1] * a) * b; };
    return at;
  }
  // p: 4 угла (8 чисел) и сдвиги середин сторон: верх, право, низ, лево
  function map(p) {
    const tl = [p[0], p[1]], tr = [p[2], p[3]], br = [p[4], p[5]], bl = [p[6], p[7]], o = [];
    const ux = [0, 1].map(i => (tr[i] - tl[i] + br[i] - bl[i]) / 2), uy = [0, 1].map(i => (bl[i] - tl[i] + br[i] - tr[i]) / 2), md = (a, b, s, t) => [0, 1].map(i => (a[i] + b[i]) / 2 + s * ux[i] + t * uy[i]);
    const mt = md(tl, tr, p[8], p[9]), mr = md(tr, br, p[11], p[10]), mb = md(br, bl, p[8], p[12]), ml = md(bl, tl, p[13], p[10]);
    return (u, v) => {
      const a = (1 - u) * (1 - 2 * u), b = 4 * u * (1 - u), c = u * (2 * u - 1), d = (1 - v) * (1 - 2 * v), e = 4 * v * (1 - v), f = v * (2 * v - 1);
      for (let i = 0; i < 2; i++) o[i] = (1 - v) * (a * tl[i] + b * mt[i] + c * tr[i]) + v * (a * bl[i] + b * mb[i] + c * br[i]) + (1 - u) * (d * tl[i] + e * ml[i] + f * bl[i]) + u * (d * tr[i] + e * mr[i] + f * br[i]) - ((1 - v) * ((1 - u) * tl[i] + u * tr[i]) + v * ((1 - u) * bl[i] + u * br[i]));
      return o;
    };
  }
  function fit(z, q, n) {
    const pt = [], h = .5 / n; let S = 0; const add = (u, v, w) => { pt.push([u, v, w]); S += Math.abs(w); };
    for (let i = 0; i < n; i++) { const c = (i + .5) / n, s = i % 2 ? 1 : -1; add(h, c, -.8); add(c, 1 - h, -.8); add(c, h, 1.2 * s); add(1 - h, c, -1.2 * s); add(-2 * h, c, .5); add(c, 1 + 2 * h, .5); }
    const inn = []; for (let i = 1; i < n - 1; i++) for (let j = 1; j < n - 1; j++) inn.push([(j + .5) / n, (i + .5) / n]);
    const sc = p => { const m = map(p); let v = 0, w = 0; for (const t of pt) { const o = m(t[0], t[1]); v += Math.tanh(z(o[0], o[1]) * 1.5) * t[2]; } for (const t of inn) { const o = m(t[0], t[1]); w += Math.abs(Math.tanh(z(o[0], o[1]) * 1.2)); } return v / S + 1.2 * w / inn.length; };
    let p = [...q.flatMap(c => [c.x, c.y]), 0, 0, 0, 0, 0, 0], best = sc(p); const s = Math.hypot(p[0] - p[2], p[1] - p[3]) / n, D = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
    const go = f => { const o = p.slice(); if (f(o) === false) return false; const v = sc(o); if (v > best + 1e-4) { best = v; p = o; return true; } return false; };
    for (const st of [2.5, 1.5, 1, .6, .35, .2, .1]) for (let it = 0; it < 12; it++) {
      let imp = false;
      for (let i = 0; i < 4; i++) for (const d of D) imp = go(o => { o[2 * i] += d[0] * st * s; o[2 * i + 1] += d[1] * st * s; }) || imp;
      if (st < 2) for (let i = 8; i < 14; i++) for (const d of [1, -1]) imp = go(o => { o[i] += d * st * .5 / n; return Math.abs(o[i]) <= .12; }) || imp;
      for (const d of D.slice(0, 4)) imp = go(o => { for (let i = 0; i < 8; i += 2) { o[i] += d[0] * st * s; o[i + 1] += d[1] * st * s; } }) || imp;
      if (!imp) break;
    }
    return {best, p, n, s};
  }
  // Подгонка внутри кода: K*K опорных сдвигов, каждая клетка должна стать однотонной
  function warp(z, F, K) {
    const {p, n, s} = F, N = 3 * n, m = map(p), X = new Float32Array(N * N), Y = new Float32Array(N * N), U = []; for (let i = 0; i < n; i++) for (const a of [-.3, 0, .3]) U.push((i + .5 + a) / n);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const o = m(U[j], U[i]); X[i * N + j] = o[0]; Y[i * N + j] = o[1]; }
    const dx = new Float32Array(K * K), dy = new Float32Array(K * K);
    const cell = (r, c) => { let v = 0; for (let i = 3 * r; i < 3 * r + 3; i++) { const t = U[i] * (K - 1), a = Math.min(K - 2, t | 0), f = t - a; for (let j = 3 * c; j < 3 * c + 3; j++) { const w = U[j] * (K - 1), b = Math.min(K - 2, w | 0), g = w - b, k = a * K + b, A = (1 - f) * (1 - g), B = (1 - f) * g, C = f * (1 - g), E = f * g; v += Math.tanh(1.5 * z(X[i * N + j] + dx[k] * A + dx[k + 1] * B + dx[k + K] * C + dx[k + K + 1] * E, Y[i * N + j] + dy[k] * A + dy[k + 1] * B + dy[k + K] * C + dy[k + K + 1] * E)); } } return v / 9; };
    const val = (a, b) => { let v = 0; const r0 = Math.max(0, Math.floor((a - 1) / (K - 1) * n)), r1 = Math.min(n, Math.ceil((a + 1) / (K - 1) * n)), c0 = Math.max(0, Math.floor((b - 1) / (K - 1) * n)), c1 = Math.min(n, Math.ceil((b + 1) / (K - 1) * n)); for (let i = r0; i < r1; i++) for (let j = c0; j < c1; j++) v += Math.abs(cell(i, j));
      const k = a * K + b; for (const [c, e] of [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]) if (c >= 0 && e >= 0 && c < K && e < K) { const l = c * K + e; v -= 1.2 * ((dx[k] - dx[l]) ** 2 + (dy[k] - dy[l]) ** 2) / s / s; } return v; };
    for (const st of [.6, .35, .2, .1]) for (let it = 0; it < 6; it++) { let imp = false; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { const k = a * K + b; let best = val(a, b); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { dx[k] += x * st * s; dy[k] += y * st * s; const v = val(a, b); if (v > best + 1e-3) { best = v; imp = true; } else { dx[k] -= x * st * s; dy[k] -= y * st * s; } } } if (!imp) break; }
    const M = new Float32Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) M[i * n + j] = cell(i, j); return M;
  }
  function render(M, n, th) {
    const k = 8, B = 4 * k, W = n * k + 2 * B, d = new Uint8ClampedArray(W * W * 4).fill(255);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const dark = j == 0 || i == n - 1 ? true : i == 0 ? j % 2 == 0 : j == n - 1 ? i % 2 == 1 : M[i * n + j] <= th; if (dark) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const o = ((B + i * k + y) * W + B + j * k + x) * 4; d[o] = d[o + 1] = d[o + 2] = 0; } }
    return new ImageData(d, W, W);
  }
  // read(ImageData) -> текст или пусто
  return async function (d, W, H, q, read) {
    const z = prepare(d, W, H, q), F = [22, 24, 26].map(n => fit(z, q, n)).sort((a, b) => b.best - a.best).slice(0, 2);
    for (const f of F) for (const K of [2, 5, 7]) { const M = warp(z, f, K); for (const th of [0, -.15, .15, -.3, .3]) { const t = await read(render(M, f.n, th)); if (t) return {text: t, q: [0, 2, 4, 6].map(i => ({x: f.p[i], y: f.p[i + 1]}))}; } }
    return null;
  };
})();
