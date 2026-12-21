// Разбор текста из приложения-сканера или мессенджера. Имя, время и ник отбрасываются, нужны только коды и подписи.
// Одна отправка сканера (заголовок «BarcodeScanners History») это либо границы паллета (два короба), либо короб и его сыры.
const TextIn = (() => {
  const ORD = [['перв', 1], ['втор', 2], ['трет', 3], ['четв', 4], ['пят', 5], ['шест', 6], ['седьм', 7], ['восьм', 8], ['девят', 9], ['десят', 10]];
  // Подпись: «П123 короб первого паллета», «П123 четвертый паллет(84 короба)». Номер партии за число коробов не считается
  function caption(t) {
    const l = t.toLowerCase().replace(/ё/g, 'е'), b = l.match(/(?:^|[\s,;(])п(?:артия|арт)?\.?\s*№?\s*0*(\d{2,4})(?!\d)/), o = ORD.find(([r]) => l.includes(r)), d = l.match(/пал+ет\D{0,4}(\d{1,2})(?!\d)/), k = (b ? l.replace(b[0], ' ') : l).match(/(\d+)\s*короб/);
    return {text: t, batch: b ? b[1] : '', pal: o ? o[1] : d ? +d[1] : 0, n: k ? +k[1] : 0, box: /короб/.test(l) && !k, isPal: /пал+ет/.test(l)};
  }
  function parse(text, read) {
    const R = [], bad = []; let c = null, n = 0;
    const open = t => { c = {t, seq: [], caps: [], closed: 0, hd, sec: hd ? sec : ''}; hd = ''; R.push(c); };
    // Сканер ставит перед местом невидимый разделитель, при копировании он иногда становится переносом строки
    const L = text.replace(/\r/g, '').replace(/(37\d{4})[ \t]*\n[ \t]*(21\d{5})(?=\s|$)/g, '$1 $2').split('\n');
    // Заголовок группы стоит перед кодами и кончается двоеточием: «Не уложило в коробку:». Два заголовка подряд: раздел и группа в нём
    const isCode = s => /^\[([^\]]{2,40})\]\s*:?\s*\S/.test(s) || /^(\](d2|C1|Q3))?\(?01\)?\s?\d{6}/.test(s), clean = s => s.replace(/[\u200b-\u200f\ufeff]/g, '').trim();
    const head = j => { const s = clean(L[j]); if (!/^[^\[\]]{2,80}:$/.test(s) || /^\d{1,2}:\d{2}:?$/.test(s)) return 0; for (let i = j + 1; i < L.length; i++) { const t = clean(L[i]); if (t) return isCode(t) ? 2 : /:$/.test(t) && head(i) ? 1 : 0; } return 0; };
    let hd = '', sec = '';
    for (const [j, raw] of L.entries()) {
      n++;
      const h0 = head(j); if (h0) { const t = clean(raw).slice(0, -1).trim(); if (c && c.seq.length) c.closed = 1; if (h0 == 1) { sec = t; hd = ''; } else hd = t; continue; }
      // «[17/12/2026 11:14] Имя: текст» или «Имя, [17.12.2026 11:14]»
      let s = raw.replace(/[\u200b-\u200f\ufeff]/g, '').trim(), msg = 0; if (!s) continue;
      const p = s.match(/^\[\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]\s*(?:[^:\[]{1,80}:\s*)?/) || s.match(/^[^\[]{1,80},\s*\[\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]\s*/);
      if (p) { s = s.slice(p[0].length).trim(); msg = 1; if (c && c.seq.length) c.closed = 1; if (!s) continue; }
      const h = s.match(/^barcode\s*scanners?\s+history\b[,\s]*(.*)$/i); if (h) { open(h[1].replace(/,/g, '').trim()); continue; }
      const g = s.match(/^\[([^\]]{2,40})\]\s*:?\s*(.+)$/), code = g ? g[2] : /^(\](d2|C1|Q3))?\(?01\)?\s?\d{6}/.test(s) ? s : '';
      if (code) {
        if (!c || c.closed) open('');
        const r = read(code); if (r.err) { bad.push({n, line: s, why: r.err}); c.bad = (c.bad || 0) + 1; } else c.seq.push(r); continue;
      }
      if (/^\d{1,2}:\d{2}$/.test(s)) continue;
      // Подпись приходит следом за кодами и относится к ним
      if (c && (c.seq.length || c.bad)) { c.caps.push(s); c.closed = 1; }
    }
    const out = [];
    for (const c of R) {
      if (!c.seq.length && !c.bad) continue;
      const cap = c.caps.length ? caption(c.caps.join(' ')) : null, bx = c.seq.filter(r => r.box), it = c.seq.filter(r => r.item), mk = (B, I) => { const o = {t: c.t, cap, bx: [], it: [], warn: [], bad: c.bad || 0, hd: c.hd, sec: c.sec}; for (const r of B) if (!o.bx.some(x => x.id == r.box.id)) o.bx.push(r.box); for (const r of I) if (o.it.some(x => x.key == r.item.key)) o.warn.push(`Код ${r.item.s} отсканирован дважды, засчитан один раз`); else o.it.push(r.item); out.push(o); return o; };
      if (it.length && new Set(bx.map(r => r.box.id)).size > 1) {
        // Несколько коробов в одной отправке: сыры идут за своим коробом, а если отправка начата с сыров, то перед ним
        const after = !!c.seq[0].item, P = []; let q = {B: [], I: []};
        for (const r of c.seq) { if (r.box) { if (after) { q.B.push(r); P.push(q); q = {B: [], I: []}; } else { if (q.B.length && !(q.B[0].box.id == r.box.id)) { P.push(q); q = {B: [], I: []}; } q.B.push(r); } } else q.I.push(r); }
        if (q.B.length || q.I.length) P.push(q);
        P.forEach((q, i) => { const o = mk(q.B, q.I); if (!i) o.warn.push(`В одной отправке несколько коробов: сыры отнесены к коробу, отсканированному ${after ? 'после' : 'перед'} ними`); });
        continue;
      }
      const o = mk(bx, it);
      if (!it.length && o.bx.length == 2 && o.bx[0].batch == o.bx[1].batch && o.bx[0].g == o.bx[1].g) { const s = o.bx.map(b => +b.sn).sort((a, b) => a - b); o.pal = {g: o.bx[0].g, batch: o.bx[0].batch, lo: s[0], hi: s[1], no: cap ? cap.pal : 0, cap: cap ? cap.text : ''}; }
    }
    // Сверка подписей с кодами
    const pals = out.filter(o => o.pal).map(o => o.pal);
    for (const o of out) {
      const k = o.cap, b = o.bx[0]; if (o.bad) o.warn.push(`Не распознано кодов: ${o.bad}`); if (!b) { if (!o.hd) o.warn.push('В отправке нет кода короба'); continue; }
      if (k && k.batch && k.batch != b.batch) o.warn.push(`В подписи партия ${k.batch}, а в коде ${b.batch}`);
      if (o.pal) { const n = o.pal.hi - o.pal.lo + 1; if (k && k.n && k.n != n) o.warn.push(`В подписи коробов ${k.n}, а по номерам ${n}`); }
      else if (o.it.length) {
        const same = pals.filter(p => p.batch == b.batch && p.g == b.g), p = same.find(p => +b.sn >= p.lo && +b.sn <= p.hi);
        if (same.length && !p) {
          // Паллет из подписи не прислан: место должно стоять между соседними присланными паллетами
          const N = k && k.pal; if (!N || same.some(q => q.no == N)) o.warn.push(`Место ${b.sn} не входит ни в один из присланных паллетов`);
          else if (same.some(q => q.no && (q.no < N ? +b.sn <= q.hi : +b.sn >= q.lo))) o.warn.push(`По подписи паллет ${N}, а место ${b.sn} не стоит между соседними присланными паллетами`);
        } else if (p && k && k.pal && p.no && k.pal != p.no) o.warn.push(`По подписи паллет ${k.pal}, а место ${b.sn} входит в паллет ${p.no}`);
      } else if (k && k.box) o.warn.push('В подписи короб, но кодов сыров нет');
    }
    return {blocks: out, bad};
  }
  return {parse, caption};
})();
if (typeof module != 'undefined') module.exports = TextIn;
