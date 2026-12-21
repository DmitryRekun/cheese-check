const test = require('node:test'), eq = require('node:assert/strict');
const Codes = require('../codes.js'), TextIn = require('../textin.js'), LineLog = require('../lines.js'), D = require('./demo.js');
const read = t => TextIn.parse(t, Codes.parse);

test('код короба: партия, место и количество', () => {
  const b = Codes.parse(D.box(136)).box; eq.deepEqual([b.batch, b.sn, b.qty, b.made], ['101', '136', 8, '270110']);
});
test('код сыра, в том числе со скобками и разделителем', () => {
  eq.equal(Codes.parse(D.cheese('Abc12XyZ')).item.s, 'Abc12XyZ');
  eq.equal(Codes.parse(`01${D.CHEESE}21Abc12XyZ\x1d93aB3x`).item.s, 'Abc12XyZ');
  eq.equal(Codes.parse(`(01)${D.CHEESE}(21)Abc12XyZ(93)aB3x`).item.s, 'Abc12XyZ');
});
test('испорченные коды не принимаются', () => {
  for (const t of ['привет', D.cheese('Abc12XyZ').slice(0, 20), D.box(136).slice(0, 34), D.cheese('Abc12XyZ').replace(D.CHEESE, D.CHEESE.slice(0, 13) + (+D.CHEESE[13] + 1) % 10)]) eq.ok(Codes.parse(t).err, t);
});
test('паллет и короб из сообщений сканера', () => {
  const r = read(D.msg([D.box(145), D.box(2)], 'П101 первый паллет(144 короба)') + D.msg([D.box(136), ...D.serials(1).map(s => D.cheese(s))], 'П101 короб первого паллета', '11:16'));
  eq.equal(r.bad.length, 0); eq.equal(r.blocks.length, 2);
  eq.deepEqual([r.blocks[0].pal.lo, r.blocks[0].pal.hi, r.blocks[0].pal.no], [2, 145, 1]);
  eq.deepEqual([r.blocks[1].bx[0].sn, r.blocks[1].it.length], ['136', 8]);
  eq.deepEqual(r.blocks.flatMap(b => b.warn), []);
});
test('код короба может идти после сыров, переносы Windows не мешают', () => {
  const r = read(D.msg([...D.serials(1).map(s => D.cheese(s)), D.box(288)]).replace(/\n/g, '\r\n')); eq.deepEqual([r.blocks.length, r.blocks[0].bx[0].sn, r.blocks[0].it.length], [1, '288', 8]);
});
test('коды без заголовков: сыры идут за своим коробом', () => {
  const r = read([D.box(1), ...D.serials(1).map(s => D.cheese(s)), D.box(2), ...D.serials(2).map(s => D.cheese(s))].join('\n')); eq.deepEqual(r.blocks.map(b => [b.bx[0].sn, b.it.length]), [['1', 8], ['2', 8]]);
});
test('расхождения подписи и кодов видны', () => {
  const w = t => read(t).blocks.flatMap(b => b.warn).join(' ');
  eq.match(w(D.msg([D.box(136), D.cheese('Abc12XyZ')], 'П102 короб')), /партия 102, а в коде 101/);
  eq.match(w(D.msg([D.box(145), D.box(2)], 'П101 первый паллет(80 коробов)')), /коробов 80, а по номерам 144/);
  eq.match(w(D.msg([D.box(145), D.box(2)], 'П101 первый паллет') + D.msg([D.box(200), D.cheese('Abc12XyZ')], 'П101 короб первого паллета')), /не входит/);
  eq.match(w(D.msg([D.cheese('Abc12XyZ')])), /нет кода короба/);
  const p2 = D.msg([D.box(146), D.box(289)], 'П101 второй паллет');
  eq.equal(w(p2 + D.msg([D.box(136), D.cheese('Abc12XyZ')], 'П101 короб первого паллета')), '', 'паллет 1 не прислан, место до паллета 2');
  eq.match(w(p2 + D.msg([D.box(300), D.cheese('Abc12XyZ')], 'П101 короб первого паллета')), /паллет 1, а место 300 не стоит между/);
  eq.match(w(p2 + D.msg([D.box(136), D.cheese('Abc12XyZ')], 'П101 короб')), /не входит/);
});
test('номер партии в подписи не число коробов', () => {
  const c = TextIn.caption('П365 Короб первого паллета'); eq.deepEqual([c.batch, c.n, c.box, c.pal], ['365', 0, true, 1]);
  eq.equal(TextIn.caption('П365 четвертый паллет (11коробов)').n, 11);
});
test('коды группами с заголовками: группы и разделы как в сообщении', () => {
  const [a, b, c] = [D.serials(1), D.serials(2), D.serials(3)], R = read(`Сбросы сомика:\nСо входа в сомик:\n${a.slice(0, 3).map(s => D.cheese(s)).join('\n')}\n\nНе уложило в коробку:\n${b.slice(0, 2).map(s => D.cheese(s)).join('\n')}\n${D.cheese(b[0])}\n\nПотом опять сомик разгружали:\nЛежало в коробке:\n${c.slice(0, 4).map(s => D.cheese(s)).join('\n')}\n`);
  eq.deepEqual(R.blocks.map(o => [o.sec, o.hd, o.it.length]), [['Сбросы сомика', 'Со входа в сомик', 3], ['Сбросы сомика', 'Не уложило в коробку', 2], ['Потом опять сомик разгружали', 'Лежало в коробке', 4]]);
  eq.deepEqual(R.blocks.map(o => o.warn.length), [0, 1, 0], 'повтор виден, а «нет кода короба» для групп не пишется');
  // Подпись после кодов, даже с двоеточием, остаётся подписью
  const P = read(D.msg([D.box(12), ...a.map(s => D.cheese(s))], 'П101 короб:')); eq.equal(P.blocks[0].hd, ''); eq.equal(P.blocks[0].cap.batch, '101');
});
test('нераспознанная строка названа по номеру', () => {
  const r = read(`${D.line(D.box(1))}\n${D.line(D.cheese('Abc12XyZ').slice(0, 20))}`); eq.equal(r.bad[0].n, 2);
});
test('лог партии: где лежат сыры не в годных коробах', () => {
  const [b] = LineLog.parse(D.log({12: D.serials(1), 13: D.serials(2)}, {5: D.serials(3), 6: D.serials(4)}, D.serials(5, 3)));
  const at = s => { const i = b.codes.indexOf(s); return b.sn[i] ? 'место ' + b.sn[i] : (b.wh[i] || []).join(''); };
  eq.equal(b.batch, '101'); eq.equal(b.boxes, 2);
  eq.equal(at(D.serials(1)[0]), 'место 12'); eq.equal(at(D.serials(2)[7]), 'место 13');
  eq.equal(at(D.serials(3)[0]), 'w5qboxErrWeight'); eq.equal(b.ct[b.codes.indexOf(D.serials(3)[0])], 'aB3x'); eq.equal(Codes.parse(D.cheese('Abc12XyZ')).item.ct, 'aB3x'); eq.equal(at(D.serials(4)[3]), 'w6qboxErrWeight'); eq.equal(at(D.serials(5, 3)[2]), 'q9qboxSomic');
});
test('лог партии: сыры, сброшенные из сомика, и код в двух местах', () => {
  const R = D.serials(6), [b] = LineLog.parse(D.log({12: D.serials(1)}, {5: [...D.serials(3).slice(0, 7), D.serials(1)[0]]}, [], {424: R}));
  const i = s => b.codes.lastIndexOf(s);
  eq.deepEqual(b.wh[i(R[0])], ['r', 424, 'sreset_codes']); eq.equal(b.sn[i(D.serials(1)[0])], 12);
  eq.deepEqual(b.wx[i(D.serials(1)[0])].map(w => w[0]).sort(), ['p', 'w']);
  eq.deepEqual(b.sr.map(n => b.codes[n]), R, 'раздел sreset_codes целиком, по порядку');
});
test('лог партии: сверка только по итоговым разделам', () => {
  const t = D.log({12: D.serials(1)}).replace(/(Ab1x00Yz93)aB3x(\r?\n|$)/, '$1zZ9q$2'), [b] = LineLog.parse(t), i = b.codes.lastIndexOf(D.serials(1)[0]);
  eq.equal(b.ct[i], 'zZ9q', 'криптохвост берётся из раздела qboxPallet'); eq.equal(b.fin[i], 1);
});
