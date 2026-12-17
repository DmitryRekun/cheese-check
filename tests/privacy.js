// Репозиторий открыт, поэтому в нём не должно быть данных заказчика. Найденное не печатаем, только файл и строку.
const fs = require('fs'), {execSync} = require('child_process'), {cdOk} = require('../codes.js');
const bad = [];
for (const f of execSync('git ls-files -z', {encoding: 'utf8'}).split('\0').filter(Boolean)) {
  if (/\.(jpe?g|png|heic|webp|log|txt|csv|xlsx?|pdf|docx?|zip)$/i.test(f)) { bad.push(`${f}: фото, логам, отчётам и документам здесь не место`); continue; }
  if (f.startsWith('lib/')) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, n) => {
    const g = [...l.matchAll(/01(\d{14})(?=11|21)/g), ...l.matchAll(/(?<!\d)(\d{14})(?!\d)/g)].map(m => m[1]);
    if (g.some(x => cdOk(x) && !/^\d460000000/.test(x))) bad.push(`${f}, строка ${n + 1}: похоже на настоящий GTIN`); // 460000000 выдуманный, для примеров
  });
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('Данных заказчика не найдено');
