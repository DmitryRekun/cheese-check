// Открываем сайт в настоящем браузере и проходим путь пользователя на выдуманных кодах
const {chromium} = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path'), eq = require('node:assert/strict'), D = require('./demo.js');
const root = path.join(__dirname, '..'), MIME = {js: 'text/javascript', html: 'text/html; charset=utf-8', css: 'text/css', wasm: 'application/wasm', woff2: 'font/woff2'};
const srv = http.createServer((q, r) => { const p = path.join(root, q.url.split('?')[0] == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.setHeader('content-type', MIME[p.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(p)); });
(async () => {
  await new Promise(y => srv.listen(0, y)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, args: ['--no-sandbox']} : {channel: 'chrome', args: ['--no-sandbox']});
  const p = await (await b.newContext({acceptDownloads: true, viewport: {width: 390, height: 800}})).newPage(), errs = [], out = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() == 'error' && errs.push(m.text())); p.on('request', r => { if (!r.url().startsWith(url) && !/^(blob|data):/.test(r.url())) out.push(r.url()); if (r.method() != 'GET') out.push(r.method()); });
  const rows = () => p.$$eval('#tb tr', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim())), has = async (re, t) => { for (let i = 0; i < 50; i++) { if ((await rows()).some(x => re.test(x))) return; await p.waitForTimeout(100); } throw new Error(`${t}: ${(await rows()).join(' | ')}`); };
  const pack = (n, I, c, t) => D.msg([D.box(n), ...I.map(s => D.cheese(s))], c, t), A = D.serials(1), B = D.serials(2), ref = [...A.map(s => `101;12;01${D.CHEESE}21${s}93aB3x`), ...B.map(s => `101;90;01${D.CHEESE}21${s}93aB3x`)].join('\n');
  await p.goto(url); eq.match(await p.textContent('#ver'), /Версия \d+/);
  const v = (await p.textContent('#ver')).match(/\d+/)[0]; for (const s of await p.$$eval('script[src],link[rel=stylesheet]', e => e.map(x => x.getAttribute('src') || x.getAttribute('href')))) eq.ok(s.endsWith('?' + v), `у ${s} номер версии не ${v}: у людей останется старый файл`);
  eq.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'на телефоне страница шире экрана');
  // Плашка версии: номер в version.json тот же, что на странице; если вышла новая, просим обновить
  eq.equal(JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version, +v, 'в version.json другой номер версии');
  await p.waitForFunction(v => document.getElementById('upd')?.innerText.trim() == 'Версия ' + v, v);
  await p.route(/version\.json/, r => r.fulfill({contentType: 'application/json', body: JSON.stringify({version: +v + 2})})); await p.reload();
  await p.waitForFunction(() => /Доступна новая/.test(document.getElementById('upd')?.innerText)); eq.match(await p.innerText('#upd'), new RegExp(`^Версия ${v}\\. Доступна новая версия ${+v + 2}\\s+Пожалуйста, обновите страницу\\.\\s+Обновить$`));
  eq.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'плашка шире экрана телефона');
  await Promise.all([p.waitForURL(u => new URL(u).searchParams.get('v') == String(+v + 2)), p.click('#upd button')]); await p.unroute(/version\.json/); await p.goto(url);
  // Без лога, затем со списком вложений: чужой сыр должен найтись
  await p.click('#txd summary'); await p.fill('#tx', D.msg([D.box(60), D.box(2)], 'П101 первый паллет') + pack(12, A, 'П101 короб первого паллета', '11:16') + pack(90, [...B.slice(0, 7), A[0]], 'П101 короб', '11:17'));
  await p.click('#tb1'); await has(/^12 101 8 из 8 .*нужен лог/, 'короб без лога'); await has(/^90 101 8 из 8 Ошибок: 1 Повтор/, 'повтор кода');
  await p.fill('#ref', ref); await p.click('#rb'); await has(/^12 101 8 из 8 Сходится/, 'верный короб'); await has(/^90 101 8 из 8 Ошибок: 1 По логу место 12/, 'чужой сыр');
  // Границы паллета без сыров уходят в свёрнутый список, короб с нечитаемой строкой остаётся в таблице
  await p.fill('#tx', D.msg([D.box(146), D.box(289)], 'П101 второй паллет', '11:20') + pack(280, D.serials(3), 'П101 короб второго паллета', '11:21')); await p.click('#tb1');
  eq.equal((await rows()).some(x => /^146 /.test(x)), false, 'граница паллета в таблице'); eq.match(await p.textContent('#lc'), /^4$/); eq.match(await p.textContent('#palt'), /146–289 \(144\)280/);
  eq.match(await p.textContent('#sum'), /Коробов с сырами: \d+, без сыров: 4\./);
  await p.fill('#tx', D.msg([D.box(300), D.cheese('Abc12XyZ').slice(0, 20)], 'П101 короб', '11:30')); await p.click('#tb1'); await has(/^300 101 0 из 8 Сыров нет, проверьте/, 'короб без сыров при нечитаемой строке');
  // Сыры без кода короба ищутся в логе: брак по весу находится по номеру в логе
  await p.setInputFiles('#lg', {name: 'demo.log', mimeType: 'text/plain', buffer: Buffer.from(D.log({12: A, 90: B}, {5: D.serials(4)}))}); await p.waitForFunction(() => /Лог прочитан/.test(document.getElementById('msg').textContent));
  await p.fill('#tx', D.msg(D.serials(4).map(s => D.cheese(s)), 'П101 брак по весу коробка 1', '11:40')); await p.waitForTimeout(100);
  eq.match(await p.innerText('#tp'), /По логу «demo\.log»: брак по весу \(раздел qboxErrWeight, sysn=5\), партия 101: 8 из 8\. Состав совпадает/); eq.doesNotMatch(await p.innerText('#tp'), /нет кода короба/);
  await p.fill('#tx', D.msg([...D.serials(4).slice(0, 7), A[0]].map(s => D.cheese(s)), 'П101 брак по весу', '11:41')); await p.waitForTimeout(100);
  eq.match(await p.innerText('#tp'), /Сыры из разных мест линии.*В подписи брак, а по логу в годных коробах: 1/s);
  await p.fill('#tx', D.msg(D.serials(4).map(s => D.cheese(s)), 'П101 брак по весу коробка 1', '11:40')); await p.waitForTimeout(100); eq.match(await p.innerText('#tp'), /Коды совпадают с логом целиком/);
  await p.fill('#tx', D.msg(D.serials(4).map((s, i) => i ? D.cheese(s) : D.cheese(s).replace('aB3x', 'aB3y')), 'П101 брак по весу коробка 1', '11:40')); await p.waitForTimeout(100); eq.match(await p.innerText('#tp'), /Код записан в логе иначе \(не совпадает криптохвост\): 1/); eq.doesNotMatch(await p.innerText('#tp'), /Состав совпадает/);
  await p.fill('#tx', D.msg(D.serials(4).map(s => D.cheese(s)), 'П101 брак по весу коробка 1', '11:40')); await p.click('#tb1'); await has(/^брак 101 8 из 8 Брак по весу \(раздел qboxErrWeight, sysn=5\), партия 101, состав совпадает/, 'брак по весу в таблице');
  // Сыры, которые достали из сомика при сбросе упаковщика
  await p.setInputFiles('#lg', {name: 'demo2.log', mimeType: 'text/plain', buffer: Buffer.from(D.log({12: A, 90: B}, {5: D.serials(4)}, [], {424: D.serials(6)}))}); await p.waitForFunction(() => /Лог прочитан\. demo2/.test(document.getElementById('msg').textContent));
  // Коды группами с заголовками: отдельная таблица, где по логу лежит каждый сыр
  await p.fill('#tx', `Сбросы сомика:\nНе уложило в коробку:\n${D.serials(6).slice(0, 2).map(s => D.cheese(s)).join('\n')}\nЛежало в коробке:\n${D.cheese(A[0])}\n`); await p.waitForTimeout(100);
  eq.match(await p.innerText('#tw'), /Где лежат сыры по логу «demo2\.log».*Сбросы сомика.*Не уложило в коробку: 2 шт\..*1\s+\S+\s+сброс упаковщика: достали из сомика \(в сомике был короб sysn=424.*Лежало в коробке: 1 шт\..*3\s+\S+\s+годный короб партии 101, место 12/s);
  eq.match(await p.innerText('#tw'), /Раздел sreset_codes в логе «demo2\.log»: 8 кодов\. Из присланных \(3\) в нём 2, нет в нём 1.*Лишних в разделе.*: 6\./s);
  eq.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'таблица групп шире экрана телефона');
  await p.fill('#tx', D.msg(D.serials(6).map(s => D.cheese(s)), 'Достали из сомика п 101 короб 1', '11:50')); await p.waitForTimeout(100);
  eq.match(await p.innerText('#tp'), /достали из сомика \(в сомике был короб sysn=424, раздел sreset_codes\), партия 101: 8 из 8\. Состав совпадает/); await p.click('#tb1'); await has(/^сомик 101 8 из 8 Сброс упаковщика/, 'сомик в таблице');
  // Второй лог той же партии, где те же сыры в других коробах: предупреждение и выбор лога
  await p.evaluate(() => document.getElementById('msg').textContent = '');
  await p.setInputFiles('#lg', {name: 'demo3.log', mimeType: 'text/plain', buffer: Buffer.from(D.log({13: A, 91: B}, {5: D.serials(4)}, [], {424: D.serials(6)}))}); await p.waitForFunction(() => /Лог прочитан/.test(document.getElementById('msg').textContent));
  eq.match(await p.innerText('#ls'), /Партия 101: логи расходятся\. В «demo3\.log» 16 сыров записаны в другие короба\. Сверка идёт по «demo2\.log»/);
  await p.click('#ls button[data-src="demo3.log"]'); await p.waitForFunction(() => /сверка теперь по логу demo3\.log/.test(document.getElementById('msg').textContent));
  eq.match(await p.innerText('#ls'), /Сверка идёт по «demo3\.log»/); await has(/^12 101 8 из 8 Такого короба нет в логе По логу место 13: 8/, 'после выбора другого лога сыры по логу в коробе 13');
  await p.click('#ls button[data-src="demo2.log"]'); await has(/^12 101 8 из 8 Сходится/, 'вернулись к первому логу');
  // Группы с заголовками попадают в отчёт отдельным листом
  await p.fill('#tx', `Сбросы сомика:\nНе уложило в коробку:\n${D.cheese(D.serials(7)[0])}\nЛежало в коробке:\n${D.cheese(A[1])}\n`); await p.click('#tb1'); await p.waitForTimeout(100);
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#copy')]); const f = await d.path(), X = fs.readFileSync(f); eq.equal(X.subarray(0, 2).toString(), 'PK', 'отчёт Excel');
  const xs = X.toString(); eq.match(xs, /<sheet name="Где по логу"/); eq.match(xs, /Лишний в sreset_codes/); eq.match(xs, /Нет в логе.*Сбросы сомика.*Не уложило в коробку.*Есть в логе.*Лежало в коробке.*годный короб партии 101, место 12/s);
  await p.reload(); await has(/^12 101/, 'результаты после обновления страницы');
  eq.deepEqual(errs, [], 'ошибки на странице'); eq.deepEqual(out, [], 'обращения наружу');
  eq.equal(await p.evaluate(() => fetch('https://example.com/').then(() => 'прошло', () => 'запрещено')), 'запрещено');
  await b.close(); srv.close(); console.log('Сайт работает, наружу не обращается');
})().catch(e => { console.error(e.message); process.exit(1); });
