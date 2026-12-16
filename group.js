// Какие сыры к какому коробу относятся. Учитывает, что этикетку снимают то до сыров, то после них.
// ev: фото по порядку {f, s: номер выгрузки, bx: [этикетки], it: [сыры], bad: нечитаемых кодов, none: фото не прочитано}
const Grouping = (() => {
  const body = g => g.slice(1, 13), top = a => { const c = {}; a.forEach(x => { if (x) c[x] = (c[x] || 0) + 1; }); return Object.keys(c).sort((x, y) => c[y] - c[x])[0] || ''; };
  function plan(ev, fit, qty = 10, pin = () => '') { // pin: короб, который человек уже указал для этих сыров
    const G = [], seen = new Map(), labels = new Map(); let g = null, L = [], pend = '', s = null, ph = 0;
    const open = () => { const n = {items: [], n: 0, before: L, after: [], pend, gap: false, s, files: []}; if (g && g.s === s) g.after = g.after.concat(L); G.push(g = n); L = []; pend = ''; return n; };
    const close = () => { if (g && g.s === s && !g.done) { g.after = g.after.concat(L); } };
    for (const e of ev) {
      ph++;
      if (e.s !== s) { close(); g = null; L = []; pend = ''; s = e.s; }
      const fresh = e.it.filter(i => !seen.has(i.key));
      // Повторное фото уже учтённых сыров: возвращаемся к их коробу, следующие сыры могут быть из него же
      if (e.it.length && !fresh.length) { g = seen.get(e.it[0].key); g.closed = false; g.gap = false; g.s = s; L = []; pend = ''; continue; }
      if (e.bx.length) {
        if (g && !g.closed) g.closed = true;
        for (const b of e.bx) { if (!labels.has(b.id)) labels.set(b.id, {b, n: 0, g: []}); L.push({id: b.id, ph}); }
        pend = '';
      }
      if (!e.bx.length && !e.it.length) { if (g && !g.closed) g.gap = e.f; else pend = e.f; continue; }
      if (fresh.length) {
        const alien = g && !g.closed && g.items.length && fresh.every(i => body(i.g) != body(g.items[0].g) || i.batch && g.items[0].batch && i.batch != g.items[0].batch);
        if (!g || g.closed || g.n >= qty || g.gap && alien) { if (g && !g.closed && g.gap && (g.n >= qty || alien)) pend = g.gap; open(); }
        // Код, уже снятый в другом коробе, оставляем и здесь: проверка покажет повтор
        for (const i of e.it) { if (seen.get(i.key) === g) continue; if (!seen.has(i.key)) seen.set(i.key, g); g.items.push(i); g.n++; }
        g.n += e.bad || 0; g.files.push(e.f);
      }
    }
    close();
    const P = [];
    // Выгрузка начинается с сыров и кончается этикеткой: значит, в ней этикетку снимали после сыров
    const ends = {}; for (const e of ev) if (e.bx.length || e.it.length) { const t = ends[e.s] = ends[e.s] || {a: !e.bx.length}; t.z = !e.it.length; }
    const rev = x => ends[x.s] && ends[x.s].a && ends[x.s].z;
    for (const x of G) {
      x.g = top(x.items.map(i => i.g)); x.batch = top(x.items.map(i => i.batch)); x.fit = fit(x.items);
      // Последний короб паллеты и первый следующей идут подряд (176 и 177): их снимают как границы, сыры обычно не из них
      const near = new Set([...x.before, ...x.after].map(l => { const b = labels.get(l.id).b; return body(b.g) + '|' + b.batch + '|' + b.sn; }));
      const edge = b => [1, -1].some(d => near.has(body(b.g) + '|' + b.batch + '|' + (+b.sn + d)));
      const rate = (id, rel, k) => { // k: на сколько фото с этикетками дальше ближайшего
        const b = labels.get(id).b; if (body(b.g) != body(x.g)) return;
        let v = 0, log = false; const F = x.fit;
        if (F && F.k == body(b.g) + '|' + b.batch) {
          const ex = F.sn.filter(n => n === +b.sn).length / x.items.length;
          if (F.est != null) { const d = Math.abs(F.est - b.sn); if (d > 3 && ex < .6) return; v = 800 - Math.min(d, 3) * 2 + ex; } else if (ex >= .3 || F.sn.some(n => n && Math.abs(n - b.sn) <= 1)) v = 800 + ex; else return;
          log = true;
        } else if (b.batch == x.batch) v = edge(b) ? 40 : 100; else return;
        if (!log && x.pend) return; // перед сырами нечитаемое фото: скорее всего, это и была их этикетка
        P.push({x, id, log, k, edge: edge(b), v: v + ((rel == 'b') != rev(x) ? 50 : 20) - Math.min(k, 4) * 10 - (k && !log ? 50 : 0) + Math.min(x.items.length, 10) / 10, rel});
      };
      const step = (a, rel) => { const p = [...new Set(a.map(l => l.ph))].sort((m, n) => rel == 'b' ? n - m : m - n), u = new Set(); for (const l of rel == 'b' ? [...a].reverse() : a) if (!u.has(l.id)) { u.add(l.id); rate(l.id, rel, p.indexOf(l.ph)); } };
      step(x.before, 'b'); step(x.after, 'a');
    }
    for (const x of G) { const id = pin(x.items); if (id) { x.label = id; x.how = 'выбрано вручную'; x.pin = 1; if (labels.has(id)) labels.get(id).n += x.items.length; } }
    P.sort((a, b) => b.v - a.v);
    for (const p of P) { if (p.x.label) continue; const l = labels.get(p.id); if (l.n && !(p.log && l.log && l.n + p.x.items.length <= qty)) continue; p.x.label = p.id; p.x.how = p.rel == 'a' ? 'этикетка после сыров' : 'этикетка перед сырами'; l.n += p.x.items.length; l.log = p.log; }
    // Без лога рядом осталась ещё одна подходящая этикетка, и её сыров нет: выбор надо подтвердить глазами
    for (const x of G) if (x.label && !x.pin) { const c = P.filter(p => p.x === x), me = c.find(p => p.id == x.label); if (me && !me.log) { const o = c.find(p => p.id != x.label && !p.k && !p.edge && !labels.get(p.id).n); if (o) x.alt = o.id; } }
    // Осталось без пары: короб перед сырами, если между ними не было нечитаемого фото. Несовпадение покажет проверка.
    for (const x of G) if (!x.label && !x.pend && x.before.length) { const id = x.before[x.before.length - 1].id; if (!labels.get(id).n) { x.label = id; x.how = 'этикетка перед сырами'; labels.get(id).n += x.items.length; } }
    return {groups: G, labels: [...labels.values()].map(l => l.b)};
  }
  return {plan};
})();
if (typeof module != 'undefined') module.exports = Grouping;
