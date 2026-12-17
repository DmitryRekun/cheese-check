// Выдуманные коды для проверок. Настоящие коды, фото и логи в этот репозиторий не кладём.
const cd = g => g + (10 - [...g].reduce((a, d, i) => a + d * (i % 2 ? 1 : 3), 0) % 10) % 10;
const M = '460000000012', BOX = cd('1' + M), CHEESE = cd('0' + M), OTHER = cd('0460000000029');
const box = (sn, batch = '0101', qty = 8) => `01${BOX}1127011010${batch} 37${String(qty).padStart(4, '0')} 21${String(sn).padStart(5, '0')}`;
const cheese = (s, g = CHEESE) => `01${g}21${s} 93aB3x`;
const serials = (p, n = 8) => Array.from({length: n}, (_, i) => `Ab${p}x${String(i).padStart(2, '0')}Yz`.slice(0, 8));
const line = c => `[DATAMATRIX (GS1)]: ${c}`;
const msg = (codes, cap, t = '11:14') => `[12/01/2027 ${t}] Имя Фамилия: BarcodeScanners History, 12.01.27, ${t}\n\n\n${codes.map(line).join('\n')}\n` + (cap ? `[12/01/2027 ${t}] Имя Фамилия: ${cap}\n` : '');
module.exports = {BOX, CHEESE, OTHER, box, cheese, serials, line, msg};
