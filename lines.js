// Логи линии. Читает два вида файлов:
//  1) готовый .log партии (записи NEW RECORD и раздел qboxPallet);
//  2) суточный .txt с событиями камер и датчиков (CamBuffer, PLC, CamBox), из него состав коробов восстанавливается теми же правилами, что и в .log.
// Кроме годных коробов запоминается, где остальные сыры (wh: номер кода -> [вид, номер]):
//  w брак по весу, c брак камеры этикетки, a аннулированный короб, r сброс упаковщика (сыры достали из сомика, раздел sreset_codes), q ещё на линии, когда лог выгружен.
// Третий элемент: раздел готового лога, где найден код. У сброшенных номер это короб в сомике, куда сыр попал до сброса.
// sr: номера кодов из раздела sreset_codes в порядке раздела (null, если итогового блока нет).
// wx: коды, которые в конце лога стоят больше чем в одном месте (короб p или очередь), со всеми местами.
// Правило заказчика: сыры ищутся и сверяются только в итоговом блоке после «finish codes» (sreset_codes, очереди, qboxPallet).
// Поэтому криптохвост берётся из этих разделов, а fin отмечает коды, которые там есть.
const LineLog = (() => {
  const PLC = {'Somic inlet sensor': 'inlet', 'Box left Somic': 'left', 'Box on scale': 'scale', 'Reject by weight': 'rejw', 'Push from printer': 'push', 'Packer reset request': 'reset', 'Reject by box cam': 'rejcam'};
  const KD = {204: 'inlet', 206: 'left', 207: 'scale', 201: 'rejw', 202: 'push', 209: 'reset'};
  const nz = s => s.replace(/^0+(?=.)/, '');
  const sec = t => Date.UTC(+t.slice(0, 4), t.slice(5, 7) - 1, +t.slice(8, 10), +t.slice(11, 13), +t.slice(14, 16), +t.slice(17, 19)) / 1000 + (+('0.' + (t.slice(20) || '0')) || 0);
  class Batch {
    constructor(batch) { Object.assign(this, {batch, g: '', codes: [], ct: [], tm: [], sn: [], lab: {}, ann: [], cam: {}, q: [], n: -4, somic: [], line: [], weight: [], prn: [], skip: 0, last: null, own: new Map(), pal: [], plc: 0, fail: 0, wh: {}, rw: 0}); }
    code(g, s, t, c) { this.g = this.g || g; this.q.push(this.codes.length); this.codes.push(s); this.ct.push(c || ''); this.tm.push(t); this.sn.push(0); }
    mv(a, b) { if (a.length) b.push(a.shift()); }
    mark(b, k, n) { for (const i of b.items) this.wh[i] = [k, n]; }
    ev(e) {
      this.plc++;
      if (e == 'inlet') { if (++this.n == 10) { this.n = 0; this.somic.push({items: this.q.splice(0, 10)}); } }
      else if (e == 'left') this.mv(this.somic, this.line);
      else if (e == 'scale') { if (this.skip) this.skip--; else this.mv(this.line, this.weight); }
      else if (e == 'rejw') { if (this.line.length) { this.mark(this.line.shift(), 'w', 0); this.skip++; } }
      else if (e == 'push') this.mv(this.weight, this.prn);
      else if (e == 'reset') { for (const i of this.q) this.wh[i] = ['r', 0]; for (const b of this.somic) this.mark(b, 'r', 0); this.q = []; this.n = -4; this.somic = []; }
      else if (e == 'rejcam' && this.prn.length) { const b = this.prn.shift(); if (this.last !== null) { this.last++; for (const i of b.items) this.cam[i] = this.last; } }
    }
    // Номера коробов идут подряд: если камера пропустила этикетку, номер принадлежит следующему коробу в очереди
    box(n, t) {
      while (this.last !== null && this.last + 1 < n && this.prn.length > 1 && n - this.last <= this.prn.length) this.put(++this.last);
      this.last = n; this.lab[n] = t; this.put(n);
    }
    put(n) {
      const b = this.prn.shift(); if (!b) return; b.n = n;
      // Упаковка снова прошла линию в другом коробе: прежний короб аннулируется
      for (const i of b.items) { const o = this.own.get(this.codes[i]); if (o && o !== b) o.ann = true; }
      for (const i of b.items) this.own.set(this.codes[i], b);
      this.pal.push(b);
    }
    done() {
      for (const b of this.pal) if (b.ann) { this.ann.push(b.n); this.mark(b, 'a', b.n); } else for (const i of b.items) this.sn[i] = b.n;
      for (const b of [...this.somic, ...this.line, ...this.weight, ...this.prn]) this.mark(b, 'q', 0);
      return this;
    }
  }
  // Обычное время от упаковщика до чтения этикетки, около 25 с. Берём нижнюю часть: при остановках и сдвигах учёта время только растёт.
  function transit(b) {
    const end = {}; b.sn.forEach((n, i) => { if (n) end[n] = Math.max(end[n] || 0, b.tm[i]); });
    const d = Object.keys(end).filter(n => b.lab[n]).map(n => b.lab[n] - end[n]).filter(x => x > 0 && x < 300).sort((x, y) => x - y);
    const v = d[d.length * .1 | 0]; return v >= 18 && v <= 32 ? v : 25;
  }
  function pack(b) {
    const boxes = new Set(b.sn); boxes.delete(0);
    return {k: b.g.slice(1, 13) + '|' + b.batch, g: b.g, batch: b.batch, codes: b.codes, ct: b.ct, tm: b.tm, sn: b.sn, lab: b.lab, ann: b.ann, cam: b.cam, wh: b.wh, wx: b.wx || {}, fin: b.fin || null, sr: b.sr || null, boxes: boxes.size, d: transit(b), src: b.src || ''};
  }
  function* lines(t) { let a = 0; while (a < t.length) { let e = t.indexOf('\n', a); if (e < 0) e = t.length; yield t.slice(a, t[e - 1] == '\r' ? e - 1 : e); a = e + 1; } }
  function ready(t) {
    // В конце лога очереди линии: qboxSomic, qboxLine, qboxWeight, qboxPrinter (ещё на линии), qboxErrWeight (брак по весу), qboxErrCamera (брак камеры), qboxPallet (короба)
    const QK = {qboxErrWeight: 'w', qboxErrCamera: 'c'};
    let b = null, pal = null, qs = '', cur = 0, sys = 0, ann = 0, over = null, vb = 0; const idx = new Map(), vb1 = {}, all = {}, put = (i, w) => (all[i] = all[i] || []).push(w);
    const at = v => { let i = idx.get(v.slice(18, 26)); if (i != null && v.slice(26, 28) == '93') b.ct[i] = v.slice(28, 32); if (i == null && b) { b.codes.push(v.slice(18, 26)); b.ct.push(v.slice(26, 28) == '93' ? v.slice(28, 32) : ''); b.tm.push(0); b.sn.push(0); i = b.codes.length - 1; idx.set(v.slice(18, 26), i); } return i; };
    for (const l of lines(t)) {
      const h = l.match(/===== (qbox\w+|sreset_codes)/);
      if (h) { if (!qs && b) { b.wh = {}; b.sr = []; } qs = h[1]; if (qs == 'qboxPallet') { pal = true; over = []; } cur = sys = ann = 0; continue; }
      if (qs) {
        const v = l.slice(l.lastIndexOf(' | ') + 3).replace(/\x1d/g, '');
        if (v.startsWith('sysn=')) {
          sys = +(v.match(/^sysn=(\d+)/) || [0, 0])[1];
          if (qs == 'qboxPallet') { const c = v.match(/sscc=(\d+)/); cur = c ? +c[1].slice(-5) : 0; ann = 0; if (cur && v.includes('ANNULLED')) { b.ann.push(cur); ann = cur; cur = 0; } }
        }
        else if (b && /^01\d{14}21/.test(v)) {
          const i = at(v);
          if (qs == 'qboxPallet') { if (cur) { over.push([i, cur]); put(i, ['p', cur, qs]); } else if (ann) put(i, b.wh[i] = ['a', ann, qs]); }
          else { put(i, b.wh[i] = qs == 'sreset_codes' ? ['r', vb1[i] || 0, qs] : [QK[qs] || 'q', sys, qs]); if (qs == 'sreset_codes' && !b.sr.includes(i)) b.sr.push(i); }
        }
        continue;
      }
      // Состав коробов в сомике: «new vbox in qboxSomic. sysn=N», следом его коды. Запоминаем первый короб каждого кода
      const n = l.indexOf('new vbox in qboxSomic'); if (n > 0) { vb = +(l.match(/sysn=(\d+)/) || [0, 0])[1]; continue; }
      if (vb) { const v = l.slice(l.lastIndexOf(' | ') + 3).replace(/\x1d/g, ''); if (/^01\d{14}21/.test(v)) { const i = idx.get(v.slice(18, 26)); if (i != null && !(i in vb1)) vb1[i] = vb; continue; } vb = 0; }
      const m = l.match(/NEW RECORD\. KD=(\d+), DTS=(\S+ [\d:.]+), TEXT=(.*), TP/); if (!m) continue;
      b = b || new Batch(''); const v = m[3].replace(/\x1d/g, '');
      if (m[1] == '7') { const c = v.match(/^01(\d{14})21(.{8})93(.{0,4})/); if (c) { b.code(c[1], c[2], sec(m[2]), c[3]); idx.set(c[2], b.codes.length - 1); } }
      else if (m[1] == '23') { const c = v.match(/^01\d{14}11\d{6}10(\d{4})37\d{4}21(\d{5})$/); if (c) { b.batch = b.batch || nz(c[1]); b.box(+c[2], sec(m[2])); } }
      else if (KD[m[1]]) b.ev(KD[m[1]]);
    }
    if (b) { b.wx = {}; for (const i in all) if (all[i].length > 1) b.wx[i] = all[i]; if (qs) { b.fin = {}; for (const i in all) b.fin[i] = 1; } }
    if (!b || !b.batch) return [];
    b.ann = []; if (over) { for (const [i, n] of over) b.sn[i] = n; const L = t.slice(t.lastIndexOf('===== qboxPallet')).replace(/\x1d/g, ''); b.ann = [...L.matchAll(/sscc=\d*?(\d{5}), ANNULLED/g)].map(m => +m[1]); } else b.done();
    return [pack(b)];
  }
  function raw(t) {
    const out = []; let b = null, plc = 0, cams = 0;
    for (const l of lines(t)) {
      const p = l.indexOf('|'); if (p < 0) continue; const q = l.indexOf(':', p), src = l.slice(p + 1, q), v = l.slice(q + 1);
      if (src == 'CamBuffer') {
        cams++;
        if (v.startsWith('CurItem')) { const m = v.match(/\|\s*(\d+)\s*\|/); if (m && (!b || b.batch != nz(m[1]))) out.push(b = new Batch(nz(m[1]))); }
        else if (b) { const c = v.match(/^01(\d{14})21(.{8})\x1d?93(.{0,4})/); if (c) b.code(c[1], c[2], sec(l.slice(0, p)), c[3]); else b.fail++; }
      } else if (src == 'PLC') { plc++; if (b && PLC[v]) b.ev(PLC[v]); }
      else if (src == 'CamBox' && b) { const c = v.replace(/\x1d/g, '').match(/^01\d{14}11\d{6}10(\d{4})37\d{4}21(\d{5})$/); if (c && nz(c[1]) == b.batch) b.box(+c[2], sec(l.slice(0, p))); }
    }
    if (cams && !plc) return 'в файле нет сигналов датчиков упаковщика (PLC), поэтому состав коробов по нему не восстановить';
    return out.map(x => pack(x.done())).filter(x => x.codes.length && x.boxes);
  }
  return {
    parse(t) { const h = t.slice(0, 20000); if (/NEW RECORD\. KD=/.test(h)) return ready(t); if (/\|(CamBuffer|CamChecker\d|PLC|CamBox|Palletizer|CamRejecter\d):/.test(h)) return raw(t); return []; }
  };
})();
if (typeof module != 'undefined') module.exports = LineLog;
