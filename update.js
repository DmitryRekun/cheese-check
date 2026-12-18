// Плашка в правом нижнем углу: номер версии и, если вышла новая, просьба обновить страницу.
// Свежий номер лежит в version.json рядом со страницей; при выпуске его поднимают вместе с «Версия N» в index.html.
(() => {
  const cur = +(document.getElementById('ver').textContent.match(/\d+/) || [0])[0], el = document.createElement('aside');
  el.id = 'upd'; el.setAttribute('role', 'status'); document.body.append(el);
  const show = n => {
    if (n > cur) {
      el.className = 'new'; el.innerHTML = `<b>Версия ${cur}. Доступна новая версия ${n}</b><span>Пожалуйста, обновите страницу.</span><button type="button">Обновить</button>`;
      el.querySelector('button').onclick = () => { const u = new URL(location.href); u.searchParams.set('v', n); location.replace(u); };
    } else { el.className = ''; el.innerHTML = `<b>Версия ${cur}</b>`; }
  };
  const check = () => fetch('version.json?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(j => j && Number.isInteger(j.version) && show(j.version)).catch(() => {});
  show(cur); check(); setInterval(check, 600000); document.addEventListener('visibilitychange', () => document.visibilityState == 'visible' && check());
})();
