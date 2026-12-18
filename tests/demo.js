// Выдуманные коды для проверок. Настоящие коды, фото и логи в этот репозиторий не кладём.
const cd = g => g + (10 - [...g].reduce((a, d, i) => a + d * (i % 2 ? 1 : 3), 0) % 10) % 10;
const M = '460000000012', BOX = cd('1' + M), CHEESE = cd('0' + M), OTHER = cd('0460000000029');
const box = (sn, batch = '0101', qty = 8) => `01${BOX}1127011010${batch} 37${String(qty).padStart(4, '0')} 21${String(sn).padStart(5, '0')}`;
const cheese = (s, g = CHEESE) => `01${g}21${s} 93aB3x`;
const serials = (p, n = 8) => Array.from({length: n}, (_, i) => `Ab${p}x${String(i).padStart(2, '0')}Yz`.slice(0, 8));
const line = c => `[DATAMATRIX (GS1)]: ${c}`;
const msg = (codes, cap, t = '11:14') => `[12/01/2027 ${t}] Имя Фамилия: BarcodeScanners History, 12.01.27, ${t}\n\n\n${codes.map(line).join('\n')}\n` + (cap ? `[12/01/2027 ${t}] Имя Фамилия: ${cap}\n` : '');
// Готовый лог партии: коды и этикетки по порядку, в конце очереди линии. boxes: {место: серийные номера}, errw: {№: серийные номера} брак по весу, onLine: ещё на линии, reset: {№ короба в сомике: серийные номера} сброшены упаковщиком
const log = (boxes, errw = {}, onLine = [], reset = {}) => {
  const r = (kd, t, s) => `2027-01-12 10:00:00 | INFO | NEW RECORD. KD=${kd}, DTS=2027-01-12 09:${String(t / 60 | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}.000000, TEXT=${s}, TP=0`, c = s => cheese(s).replace(' ', ''), sscc = n => box(n).replace(/ /g, ''), L = []; let t = 0;
  for (const [n, S] of Object.entries(boxes)) { for (const s of S) L.push(r(7, t++, c(s))); L.push(r(23, t++, sscc(n))); }
  for (const S of [...Object.values(errw), onLine]) for (const s of S) L.push(r(7, t++, c(s)));
  for (const [n, S] of Object.entries(reset)) { for (const s of S) L.push(r(7, t++, c(s))); L.push('2027-01-12 10:00:00 | INFO | new vbox in qboxSomic. sysn=' + n, ...S.map(s => '2027-01-12 10:00:00 | INFO | ' + c(s))); }
  const q = (h, o) => [`===== ${h}`, ...Object.entries(o).flatMap(([n, S]) => [`sysn=${n}, sscc=None, `, ...S.map(c)])];
  return L.concat(['===== sreset_codes', ...Object.values(reset).flat().map(c)], q('qboxSomic', onLine.length ? {9: onLine} : {}), q('qboxErrWeight', errw), ['===== qboxPallet'], Object.entries(boxes).flatMap(([n, S], i) => [`sysn=${i + 1}, sscc=${sscc(n)}, , `, ...S.map(c)]).map(x => '2027-01-12 10:00:01 | INFO | ' + x)).map(x => x.includes(' | INFO | ') ? x : '2027-01-12 10:00:01 | INFO | ' + x).join('\n') + '\n';
};
module.exports = {BOX, CHEESE, OTHER, box, cheese, serials, line, msg, log};
