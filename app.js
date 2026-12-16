{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),nz=s=>String(s).replace(/^0+(?=.)/,''),KEY='cheese-check-2';
const FIX={'01':14,'11':6,'12':6,'13':6,'15':6,'17':6},VAR=['10','21','37','91','92','93'];
const cdOk=g=>(10-[...g.slice(0,13)].reduce((a,d,i)=>a+d*(i%2?1:3),0)%10)%10==+g[13];
function gs1(t){const r={};let i=0;while(i<t.length){if(t[i]=='\x1d'){i++;continue}const a=t.substr(i,2);i+=2;if(FIX[a]){r[a]=t.substr(i,FIX[a]);if(!/^\d+$/.test(r[a])||r[a].length<FIX[a])return null;i+=FIX[a]}else if(VAR.includes(a)){let e=t.indexOf('\x1d',i);if(e<0)e=t.length;r[a]=t.slice(i,e);i=e}else return null}return r}
function parse(raw){let t=raw.trim().replace(/^\](d2|C1|Q3)/,'').replace(/[\s␝]+/g,'\x1d').replace(/^\x1d/,'');
 if(/[а-яё]/i.test(t))return{err:'Сканер печатает русскими буквами. Переключите раскладку на английскую и повторите.'};
 let r=gs1(t),m=!(r&&r['10']&&r['37']&&r['21'])&&t.replace(/\x1d/g,'').match(/^01(\d{14})11(\d{6})10(\d{4})37(\d{4})21(\d{5})$/);
 if(m)r={'01':m[1],'11':m[2],'10':m[3],'37':m[4],'21':m[5]};
 else if(!t.includes('\x1d')&&(m=t.match(/^01(\d{14})21(.{8}|.{6})93(.{4})$/)))r={'01':m[1],'21':m[2]};
 if(r&&(r['10']||r['11']||r['37'])&&!(r['10']&&r['37']&&r['21'])||r&&!r['10']&&!r['93']&&r['21']&&![6,8,13].includes(r['21'].length))return{err:'Код считан не полностью. Отсканируйте ещё раз.'};
 if(!r||!r['01']||!r['21'])return{err:'Код не распознан: нужен DataMatrix короба или сыра.'};
 if(!cdOk(r['01']))return{err:'Код считан с ошибкой: не сходится контрольная цифра GTIN. Отсканируйте ещё раз.'};
 if(r['10']&&r['37'])return{box:{id:[r['01'],nz(r['10']),nz(r['21'])].join('|'),g:r['01'],batch:nz(r['10']),made:r['11']||'',qty:+r['37'],sn:nz(r['21'])}};
 return{item:{key:r['01']+r['21'],g:r['01'],s:r['21'],p:0}}}
let S,H=[],sel=null;const pics=new Map(),shots=new Map();
const blank=()=>({boxes:[],items:[],cur:null,ref:{},refN:0,pairs:{},bad:[],pool:[],ann:[],logs:[],un:[]});
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}S=Object.assign(blank(),S||{});
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){$('cm').textContent='Память браузера заполнена: после обновления страницы последние данные пропадут. Скачайте отчёт.'}},snap=()=>{H.push(JSON.stringify(S));if(H.length>50)H.shift()};
const body=g=>g.slice(1,13),same=(b,g)=>body(b.g)==body(g)||S.pairs[b.g+'|'+g],nm=b=>`место ${b.sn}, партия ${b.batch}`,dt=d=>d?`${d.slice(4)}.${d.slice(2,4)}.${d.slice(0,2)}`:'';
const boxOf=id=>S.boxes.find(b=>b.id==id),inBox=id=>S.items.filter(i=>i.box==id);
// Состав по логу: товар и партия -> место -> коды. Сверяем только те партии, чей лог загружен.
let LG={ref:null,n:-1,m:{}};
function logIx(){if(LG.ref!==S.ref||LG.n!==S.refN){const m={};for(const k in S.ref){const[x,y]=S.ref[k].split('|'),q=body(k)+'|'+x;((m[q]=m[q]||{})[y]=m[q][y]||[]).push(k)}LG={ref:S.ref,n:S.refN,m}}return LG.m}
const logOf=b=>logIx()[body(b.g)+'|'+b.batch],isAnn=b=>S.ann.includes(b.batch+'|'+b.sn)&&!!logOf(b),noBox=b=>{const l=logOf(b);return!!l&&!l[b.sn]&&!isAnn(b)};
const dOff=it=>{const b=boxOf(it.box),r=it.rd;return!it.p&&!!(b&&b.made&&r&&r.pk&&r.pk!=r.ex&&iso(r.pk)!=b.made)};
function issues(it){const b=boxOf(it.box),o=[];if(!same(b,it.g)){const c=S.boxes.filter(x=>same(x,it.g));o.push('Другой товар'+(c.length?'. Подходит: '+c.slice(0,3).map(nm).join('; '):''))}
 const d=S.items.find(x=>x.key==it.key);if(d!==it&&!inRef(it,b))o.push('Этот код уже есть в другом коробе: '+nm(boxOf(d.box)));
 if(it.p==2)o.push('На упаковке другая партия');else if(!it.p&&it.rd&&it.rd.b&&!unsure(it)&&it.rd.b!=b.batch)o.push(`На упаковке прочитана партия ${it.rd.b}, у короба ${b.batch}`);
 if(S.refN){const r=S.ref[it.key];if(!r){if(logOf(b))o.push('По логу её нет ни в одном годном коробе')}else if(r!=b.batch+'|'+b.sn){const[x,y]=r.split('|');o.push(`По логу её короб: место ${y}, партия ${x}`)}}return o}
const iso=d=>d?d.slice(6)+d.slice(3,5)+d.slice(0,2):'';
const inRef=(it,b)=>S.ref[it.key]==b.batch+'|'+b.sn;
function pOk(it){const b=boxOf(it.box),r=it.rd;if(it.p)return it.p==1;if(inRef(it,b))return true;return!!(r&&r.b&&!r.u&&r.b==b.batch&&(!b.made||!r.pk||iso(r.pk)==b.made))}
// Прочитано другое число цифр, чем в партии короба: скорее всего, цифра стёрта или срезана.
const cutNo=(x,bs)=>!!x&&!bs.some(b=>b.batch.length==x.length);
const unsure=it=>{const r=it.rd;if(it.p||!r)return false;const b=it.box&&boxOf(it.box);if(b&&inRef(it,b))return false;return!!r.u||!!(b&&cutNo(r.b,[b]))},unBox=id=>S.un.filter(u=>u.box==id).length;
const rdTxt=r=>r?[r.b&&'партия '+r.b,r.pk&&'упакован '+r.pk,r.ex&&'годен до '+r.ex].filter(Boolean).join(', '):'';
// Короткая причина для ячейки упаковки
function brief(i){const b=boxOf(i.box),r=S.ref[i.key];if(!same(b,i.g))return'Другой товар';if(r&&!inRef(i,b)){const[x,y]=r.split('|');return x==b.batch?`По логу место ${y}`:`По логу партия ${x}`}
 if(!r&&logOf(b))return'Нет в логе';const e=issues(i);if(e.length)return S.items.find(x=>x.key==i.key)!==i&&!inRef(i,b)?'Повтор':i.p==2||!i.rd||!i.rd.b?'Другая партия':`Партия ${i.rd.b}`;
 return unsure(i)?'Не уверен':dOff(i)?'Сверьте дату':inRef(i,b)?'Верно по логу':pOk(i)?'Партия совпала':'Сверьте партию'}
// Все проверки короба: [состояние, название, пояснение]
function checks(b){const a=inBox(b.id),n=a.length,l=logOf(b),o=[],part=n<b.qty,cnt=f=>a.filter(f).length;
 if(!l)o.push(['mute','Состав по логу',`Лог партии ${b.batch} не загружен. Без него нельзя проверить, из этого ли короба сыры.`]);
 else if(isAnn(b))o.push(['bad','Короб в логе','Короб аннулирован на линии. Его нужно отложить.']);
 else if(noBox(b))o.push(['bad','Короб в логе',`Места ${b.sn} в логе партии ${b.batch} нет.`]);
 else{o.push(['ok','Короб в логе','Короб есть в логе, не аннулирован.']);const g=cnt(i=>inRef(i,b)),w=cnt(i=>S.ref[i.key]&&!inRef(i,b)),z=cnt(i=>!S.ref[i.key]),h=new Set(a.map(i=>i.key)),m=l[b.sn].filter(k=>!h.has(k));
  o.push([w||z?'bad':m.length?'part':'ok','Состав по логу',!n?'Сыры этого короба ещё не прочитаны.':`Числятся в этом коробе: ${g} из ${n} прочитанных.`+(w?` Из других коробов: ${w}.`:'')+(z?` Нет в годных коробах: ${z}.`:''),m.length&&n?m.map(k=>k.slice(14)):null])}
 const N=o.length,add=(...x)=>o.push(x);
 add(n==b.qty?'ok':n>b.qty?'bad':'part','Количество',`Прочитано ${n} из ${b.qty}.`+(n>b.qty?` Лишних: ${n-b.qty}.`:n<b.qty?` Не хватает: ${b.qty-n}.`:''));
 if(n){const t=cnt(i=>!same(b,i.g));add(t?'bad':'ok','Товар',t?`Другой товар: ${t}.`:`Тот же товар, что на коробе: ${n} из ${n}.`);
  const bb=cnt(i=>i.p==2||!i.p&&i.rd&&i.rd.b&&!i.rd.u&&!cutNo(i.rd.b,[b])&&i.rd.b!=b.batch),bg=cnt(i=>i.p==1||!i.p&&i.rd&&i.rd.b==b.batch&&!i.rd.u),r=n-bb-bg,rl=cnt(i=>inRef(i,b)&&!(i.p||i.rd&&i.rd.b==b.batch&&!i.rd.u)&&!(i.rd&&i.rd.b&&!i.rd.u&&!cutNo(i.rd.b,[b])));
  add(bb?'bad':r>rl?'warn':bg?'ok':'mute','Партия на упаковке',!bg&&!bb&&r==rl?'На упаковках не прочитана, но все эти упаковки числятся в партии по логу.':`Совпала с ${b.batch}: ${bg} из ${n}.`+(bb?` Другая: ${bb}.`:'')+(r?` Не прочитана уверенно: ${r}`+(rl?`, из них подтверждены логом: ${rl}.`:'.'):''));
  if(b.made){const d=cnt(dOff),y=cnt(i=>i.rd&&i.rd.pk&&iso(i.rd.pk)==b.made);add(d?'warn':y?'ok':'mute','Дата упаковки',y||d?`Совпала с ${dt(b.made)}: ${y} из ${n}.`+(d?` Отличается, сверьте: ${d}.`:'')+(n-y-d>0?` Не прочитана: ${n-y-d}.`:''):'На фото не прочитана.')}
  const u=cnt(i=>S.items.find(x=>x.key==i.key)!==i&&!inRef(i,b));add(u?'bad':'ok','Повторы',u?`Коды уже есть в других коробах: ${u}.`:'Ни один код не встречается дважды.')}
 const q=unBox(b.id);add(q?'warn':'ok','Чтение фото',q?`Мест, которые не удалось прочитать: ${q}. Они показаны выше.`:'Непрочитанных мест не отмечено.');return o}
const ST={ok:'Верно',bad:'Ошибка',warn:'Проверить',part:'Не закончено',mute:'Не проверено'};
function verdict(b){const a=inBox(b.id);if(isAnn(b))return['bad','Короб аннулирован на линии'];if(noBox(b))return['bad','Такого короба нет в логе'];const e=a.filter(i=>issues(i).length).length;if(e)return['bad','Ошибок: '+e];if(a.length>b.qty)return['bad','Лишних: '+(a.length-b.qty)];const q=unBox(b.id)+a.filter(unsure).length;if(q)return['warn',`Не уверен: ${q}`+(a.length<b.qty?`, не хватает: ${b.qty-a.length}`:'')];if(a.length<b.qty)return['mute','Не хватает: '+(b.qty-a.length)];const dd=a.filter(dOff).length;if(dd)return['warn','Сверить дату: '+dd];const u=a.filter(i=>!pOk(i)).length;if(u)return['mute','Сверить партию: '+u];return['ok',logOf(b)?'Сходится с логом':'Сходится, но без проверки по логу']}
function beep(ok){try{beep.c=beep.c||new AudioContext();const o=beep.c.createOscillator(),g=beep.c.createGain();g.gain.value=.12;o.frequency.value=ok?900:220;o.connect(g).connect(beep.c.destination);o.start();o.stop(beep.c.currentTime+(ok?.08:.45))}catch(e){}}
function say(t,c){$('msg').textContent=t;$('msg').className=c||''}
function add(raw,rd){const r=parse(raw);if(r.err)return[0,r.err];
 if(r.box){const b=r.box,was=boxOf(b.id);if(!was)S.boxes.push(b);S.cur=b.id;sel=null;return[1,(was?'Открыт короб: ':'Новый короб: ')+nm(b)+'. Сканируйте сыры.']}
 const b=boxOf(S.cur);if(!b)return[0,'Сначала отсканируйте короб.'];
 const old=S.items.find(i=>i.key==r.item.key&&i.box==b.id);if(old){if(rd&&rd.b&&!rd.u&&!(old.rd&&old.rd.b&&!old.rd.u))old.rd=rd;if(rd)return[1,'']}
 if(old)return[0,'Эта упаковка уже отсканирована в этом коробе.'];
 const it={...r.item,box:b.id,rd};S.items.push(it);const e=issues(it),n=inBox(b.id).length;if(e.length){sel=it.key;return[0,e.join('. ')]}
 return n>b.qty?[0,`Лишняя упаковка: ${n} из ${b.qty}`]:[1,`Товар верный, ${n} из ${b.qty}.`+(pOk(it)?' Партия совпала.':` Сверьте на упаковке партию ${b.batch}.`)]}
function place(i){const r=S.ref[i.key];if(r){const[x,y]=r.split('|');return['ok',`Место ${y}, партия ${x} (по логу)`]}
 const pr=S.boxes.filter(b=>same(b,i.g));if(!pr.length)return['bad','Нет короба с таким товаром'];
 if(!i.rd||!i.rd.b||i.rd.u||cutNo(i.rd.b,pr))return['warn','Не уверен в партии'+(i.rd&&i.rd.b?` (похоже на ${i.rd.b})`:'')+', переснимите'];
 if(logIx()[body(i.g)+'|'+i.rd.b])return['bad',`По логу партии ${i.rd.b} её нет ни в одном годном коробе`];const c=pr.filter(b=>b.batch==i.rd.b);if(!c.length)return['bad',`Нет короба партии ${i.rd.b}`];
 if(i.rd.pk&&!c.some(b=>!b.made||b.made==iso(i.rd.pk)))return['mute',`Партия ${i.rd.b}, но дата другая: сверьте`];
 return['ok',`Партия ${i.rd.b}: `+(c.length==1?'место ':'любое из мест ')+c.map(b=>b.sn).sort((a,b)=>a-b).slice(0,12).join(', ')+(c.length>12?' и далее':'')+' (без лога)']}
$('ul').onclick=e=>{const n=e.target.dataset.u;if(n==null)return;snap();S.un.splice(+n,1);draw()};
function why(b,v){if(v[0]!='bad')return'';const c={};for(const i of inBox(b.id))if(issues(i).length){const t=brief(i);c[t]=(c[t]||0)+1}const e=Object.entries(c);return e.length?`<small>${e.slice(0,3).map(([t,n])=>esc(t)+(n>1?`: ${n}`:'')).join('; ')}${e.length>3?' и другие':''}</small>`:''}
function drawPool(){$('pool').hidden=!S.pool.length;$('one').hidden=S.pool.length>0&&!(S.cur&&inBox(S.cur).length);const P=S.pool.map(i=>[i,place(i)]),n=P.filter(x=>x[1][0]=='ok').length;$('pn').textContent=`Упаковок: ${P.length}. Место найдено: ${n}. Требуют внимания: ${P.length-n}.`;
 const o={bad:0,warn:1,mute:2,ok:3};$('pt').innerHTML=P.sort((a,b)=>o[a[1][0]]-o[b[1][0]]||a[1][1].localeCompare(b[1][1],'ru',{numeric:true})).map(([i,v])=>`<tr><td><b class="sn">${esc(i.s)}</b></td><td>${esc(rdTxt(i.rd)||'нет данных')}</td><td class="${v[0]}">${esc(v[1])}</td></tr>`).join('')}
function draw(){S.un=S.un.filter(u=>{const b=boxOf(u.box);if(!b||!S.refN)return true;const a=inBox(b.id);return!(a.length==b.qty&&a.every(i=>inRef(i,b)))});const b=boxOf(S.cur);$('allp').hidden=!b||!inBox(b.id).some(i=>!i.p&&!pOk(i));
 if(!b){$('bt').textContent='Короб не выбран';$('look').textContent=S.boxes.length?'Выберите короб в таблице ниже.':'Загрузите фотографии коробов и сыров, результат появится здесь.';$('slots').innerHTML='';$('det').innerHTML='';$('chk').innerHTML=''}
 else{const a=inBox(b.id),v=verdict(b);$('bt').textContent=`Короб, место ${b.sn}: ${a.length} из ${b.qty}`;
 $('look').innerHTML=`<b class="${v[0]}">${esc(v[1])}.</b> На упаковках должно быть: партия <b>${esc(b.batch)}</b>${b.made?`, дата <b>${esc(dt(b.made))}</b>`:''}.`;
 $('chk').innerHTML=checks(b).map(([k,t,d,m])=>`<li><b class="st ${k}">${ST[k]}</b><div><b>${esc(t)}</b><span>${esc(d)}${m?` Ещё должны быть: ${m.map(x=>`<b class="sn">${esc(x)}</b>`).join(', ')}.`:''}</span></div></li>`).join('');
 $('slots').innerHTML=a.map(i=>{const e=issues(i);return`<button data-k="${esc(i.key)}" class="${e.length?'e':unsure(i)||dOff(i)?'q':''} ${sel==i.key?'sel':''}"><b class="sn">${esc(i.s)}</b><small>${esc(brief(i))}</small></button>`}).join('')+Array.from({length:Math.min(60,Math.max(0,b.qty-a.length))},(_,n)=>`<div>${a.length+n+1}</div>`).join('');
 const i=a.find(x=>x.key==sel);$('det').innerHTML=i?`<p><b>Упаковка <span class="sn">${esc(i.s)}</span></b></p><p class="bad">${esc(issues(i).join('. '))}</p>${unsure(i)?'<p class="warn"><b>Не уверен в номере партии.</b> Посмотрите на упаковку и нажмите нужную кнопку или переснимите.</p>':''}<p>${S.ref[i.key]&&!inRef(i,b)?'':S.ref[i.key]?`По логу: место ${esc(S.ref[i.key].split('|')[1])}, партия ${esc(S.ref[i.key].split('|')[0])}${', это тот же короб'}.`:logOf(b)?'По логу: в годных коробах нет.':'По логу: не проверено, лог не загружен.'}</p><p>${i.rd?'Прочитано на упаковке: '+esc(rdTxt(i.rd)||'ничего не разобрать')+(i.rd.u&&i.rd.alt?` (варианты партии: ${esc(i.rd.alt)})`:'')+'.':'Партия на фото не прочитана, сверьте глазами.'}</p>${pics.has(i.key)?`<img src="${pics.get(i.key)}" alt="Печать на упаковке" style="max-width:100%;width:280px;border-radius:6px;display:block;margin-bottom:12px">`:''}<div class="row"><button data-a="1">Партия совпала</button><button data-a="2">Другая партия</button>${same(b,i.g)?'':'<button data-a="pair">Это тот же товар</button>'}<button data-a="del">Убрать</button></div>`:''}
 const vs=S.boxes.map(x=>[x,verdict(x)]),nb=vs.filter(x=>x[1][0]=='bad').length,nw=vs.filter(x=>x[1][0]=='warn').length,ok=vs.filter(x=>x[1][0]=='ok').length;
 $('sum').textContent=`Коробов: ${vs.length}. Сходятся: ${ok}. С ошибками: ${nb}. Сомнительные: ${nw}. Не закончены: ${vs.length-ok-nb-nw}.`;
 drawPool();
 $('tb').innerHTML=vs.filter(x=>!$('only').checked||x[1][0]=='bad'||x[1][0]=='warn').sort((p,q)=>p[0].batch.localeCompare(q[0].batch,'ru',{numeric:true})||p[0].sn.localeCompare(q[0].sn,'ru',{numeric:true})).map(([x,v])=>`<tr class="${x.id==S.cur?'cur':''}"><td><button data-b="${esc(x.id)}" aria-label="Открыть место ${esc(x.sn)}">${esc(x.sn)}</button></td><td>${esc(x.batch)}</td><td>${inBox(x.id).length} из ${x.qty}</td><td class="${v[0]}">${esc(v[1])}${why(x,v)}</td></tr>`).join('');
 const gr={};S.boxes.forEach(x=>{if(/^\d+$/.test(x.sn))(gr[x.g+'|'+x.batch]=gr[x.g+'|'+x.batch]||[]).push(+x.sn)});
 $('gap').textContent=Object.entries(gr).map(([k,n])=>{const lo=Math.min(...n),hi=Math.max(...n),m=[];for(let q=lo;q<hi&&m.length<20;q++)if(!n.includes(q))m.push(q);return m.length?`Партия ${k.split('|')[1]}: между первым и последним коробом нет мест ${m.join(', ')}${m.length==20?' и далее':''}.`:''}).filter(Boolean).join(' ');
 const ul=S.un;$('uns').hidden=!ul.length;$('uc').textContent=ul.length;$('ul').innerHTML=ul.map((u,n)=>{const b=boxOf(u.box);return`<li>${shots.has(u.id)?`<img src="${shots.get(u.id)}" alt="Сомнительное место на фото">`:''}<div><b>${esc(u.why)}</b><p>${esc(u.f)}${b?`<br>Короб: ${esc(nm(b))}`:''}</p><p class="mute">${esc(u.tip)}</p><button data-u="${n}">Разобрался, убрать</button></div></li>`}).join('');
 const lm=Object.entries(logIx()),bl=S.boxes.filter(x=>logOf(x));$('ls').innerHTML=lm.length?`<b>Лог загружен.</b> `+lm.map(([k,v])=>`Партия ${esc(k.split('|')[1])}: годных коробов ${Object.keys(v).length}`).join('; ')+(S.ann.length?`; аннулировано ${S.ann.length}`:'')+'.':'<b>Лог не загружен.</b> Товар, партия и количество проверятся, а точный короб нет.';
 $('lp').textContent=lm.length?`Сходятся с логом: ${bl.filter(x=>verdict(x)[1]=='Сходится с логом').length} из ${bl.length} загруженных коробов. Всего годных коробов в логе: ${lm.reduce((n,x)=>n+Object.keys(x[1]).length,0)}.`:'';
 $('rm').textContent=S.refN?`Упаковок в списке: ${S.refN}.`:'Список не загружен';$('undo').disabled=!H.length;save()}
$('f').onsubmit=e=>{e.preventDefault();const t=$('code').value;if(!t.trim())return;snap();const r=add(t);say(r[1],r[0]?'':'bad');beep(r[0]);$('code').value='';draw();$('code').focus()};
$('undo').onclick=()=>{if(H.length){S=JSON.parse(H.pop());sel=null;say('Последнее действие отменено.');draw()}};
$('slots').onclick=e=>{const k=e.target.closest('[data-k]');if(k){sel=sel==k.dataset.k?null:k.dataset.k;draw()}};
$('det').onclick=e=>{const a=e.target.dataset.a;if(!a)return;const i=S.items.find(x=>x.key==sel&&x.box==S.cur);snap();if(a=='del')S.items.splice(S.items.indexOf(i),1);else if(a=='pair')S.pairs[boxOf(S.cur).g+'|'+i.g]=1;else i.p=+a;sel=null;draw()};
$('allp').onclick=()=>{snap();inBox(S.cur).forEach(i=>{if(i.p!=2)i.p=1});draw()};
$('tb').onclick=e=>{const b=e.target.closest('[data-b]');if(b){S.cur=b.dataset.b;sel=null;say('');draw();$('one').hidden=false;$('bt').scrollIntoView({block:'center'})}};$('only').onchange=draw;
$('clr').onclick=()=>{snap();S=blank();sel=null;say('Очищено. Вернуть можно кнопкой «Отменить последнее».');draw();scrollTo(0,0)};
$('copy').onclick=()=>{const q=s=>{s=String(s);if(/^[=+\-@]/.test(s))s="'"+s;return/[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},L=[['Партия короба','Место','GTIN короба','Дата короба','GTIN сыра','Серийный номер','Прочитано на упаковке','Партия','Короб по логу','Замечания','Итог']];
 const lg=(i,l)=>S.ref[i.key]?S.ref[i.key].replace(/(.*)\|(.*)/,'место $2, партия $1'):l?'нет в годных коробах':'не проверено';
 for(const b of S.boxes){const a=inBox(b.id),v=verdict(b)[1],h=[b.batch,b.sn,'№'+b.g,dt(b.made)];if(!a.length)L.push([...h,'','','','','','',v]);for(const i of a)L.push([...h,'№'+i.g,i.s,rdTxt(i.rd),pOk(i)?(i.p==1||i.rd&&i.rd.b==b.batch&&!i.rd.u?'совпала':'не прочитана, верна по логу'):i.p==2||i.rd&&i.rd.b&&!unsure(i)&&i.rd.b!=b.batch?'другая':unsure(i)?'не уверен':'не сверена',lg(i,logOf(b)),issues(i).join('. '),v])}
 for(const i of S.pool)L.push(['','','','','№'+i.g,i.s,rdTxt(i.rd),'',lg(i,0),'',place(i)[1]]);
 for(const u of S.un){const b=boxOf(u.box);L.push([b?b.batch:'',b?b.sn:'','','','','',u.f,'не уверен','',u.why,'Переснять или проверить глазами'])}
 const u=URL.createObjectURL(new Blob(['﻿'+L.map(r=>r.map(q).join(';')).join('\r\n')],{type:'text/csv'})),e=document.createElement('a');e.href=u;e.download='sverka.csv';e.click();setTimeout(()=>URL.revokeObjectURL(u),9e3);$('cm').textContent='Файл sverka.csv скачан.'};
$('rb').onclick=()=>{snap();const r={};let bad=0;for(const l of $('ref').value.split('\n')){if(!l.trim())continue;const m=l.match(/^\s*(\w+)[;,\t ]+(\d+)[;,\t ]+(01\d{14}21.+)$/);let p=m&&parse(m[3]);if(p&&p.item)r[p.item.key]=nz(m[1])+'|'+nz(m[2]);else bad++}S.ref=r;S.ann=[];S.refN=Object.keys(r).length;draw();if(bad)$('rm').textContent+=`. Не распознано строк: ${bad}`};
// Лог линии: итоговый состав коробов записан в последнем разделе qboxPallet. Логи разных партий складываются.
function readLog(t){const L=t.split(/\r?\n/).map(l=>l.split(' | ').slice(2).join(' | ')||l);let i=L.length-1;while(i>=0&&!L[i].startsWith('===== qboxPallet'))i--;if(i<0)return null;let w=null,n=0,a=0,k=0;
 for(const l of L.slice(i+1)){const m=l.match(/^sysn=\d+, sscc=([^,\s]+)/);if(m){const b=parse(m[1]).box;w=b?b.batch+'|'+b.sn:null;if(w&&l.includes('ANNULLED')){if(!S.ann.includes(w))S.ann.push(w);w=null;a++}else if(w)n++}else if(w&&/^01\d{14}21/.test(l)){const p=parse(l).item;if(p){S.ref[p.key]=w;k++}}}
 S.refN=Object.keys(S.ref).length;return{n,a,k}}
$('lg').onchange=async e=>{const F=[...e.target.files];e.target.value='';if(!F.length)return;snap();const o=[];for(const f of F){const r=readLog(await f.text());o.push(r&&r.k?`коробов ${r.n}, упаковок ${r.k}, аннулировано ${r.a}`:`${f.name}: состав коробов не найден`)}draw();say('Лог прочитан: '+o.join('; ')+'.')};
const js=s=>new Promise((y,n)=>{const e=document.createElement('script');e.src=s;e.onload=y;e.onerror=n;document.head.append(e)});let Z;
const U=f=>new URL('lib/'+f,location.href).href;let T;
async function eng(){if(Z)return Z;await js('lib/zxing.js');await ZXingWASM.prepareZXingModule({overrides:{locateFile:f=>U(f)},fireImmediately:true});return Z=ZXingWASM}
async function ocr(){if(T)return T;await js('lib/tesseract.min.js');const t=await Tesseract.createWorker('eng',1,{workerPath:U('worker.min.js'),corePath:U(''),langPath:U('').replace(/\/$/,''),workerBlobURL:false});return T=t}
// Печать на упаковке стоит слева от датаматрикса: две даты, под ними партия. Участок берём в системе координат самого кода, поэтому поворот фото не мешает.
function cut(im,q,u0,u1,v0,v1,z){const c=document.createElement('canvas');c.width=(u1-u0)*z;c.height=(v1-v0)*z;const x=c.getContext('2d'),ux=q[1].x-q[0].x,uy=q[1].y-q[0].y,vx=q[3].x-q[0].x,vy=q[3].y-q[0].y,D=ux*vy-uy*vx,a=vy/D*z,b=-uy/D*z,e=-vx/D*z,f=ux/D*z;
 x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.setTransform(a,b,e,f,-(a*q[0].x+e*q[0].y)-u0*z,-(b*q[0].x+f*q[0].y)-v0*z);x.drawImage(im,0,0);return c}
function gray(c,lo){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height),p=d.data,h=new Uint32Array(256);for(let i=0;i<p.length;i+=4){const g=(p[i]*.6+p[i+1]*.4)|0;p[i]=g;h[g]++}const n=p.length/4;let a=0,k=0;while(k<n*.01)k+=h[a++];let b=255;k=0;while(k<n*.3)k+=h[b--];b=Math.max(b,a+10);
 for(let i=0;i<p.length;i+=4){const g=Math.max(0,Math.min(255,(p[i]-a)/(b-a)*255*lo));p[i]=p[i+1]=p[i+2]=g;p[i+3]=255}x.putImageData(d,0,0);return c}
const vote=a=>{const n={};let w='';for(const x of a)if(x&&(n[x]=(n[x]||0)+1)>1&&!w)w=x;return w};
async function readPrint(im,q){const t=await ocr(),B=[],K=[],E=[];for(const[z,lo]of[[170,1],[130,1.15],[220,1]]){
 await t.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});let r=(await t.recognize(gray(cut(im,q,-1.62,-.55,.5,1.08,z),lo))).data.text.match(/\d+/g);B.push(r&&r.length==1?nz(r[0]):'');
 await t.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:'0123456789.'});r=(await t.recognize(gray(cut(im,q,-1.62,-.1,-.5,.5,z),lo))).data.text.split('\n').map(l=>l.replace(/\s/g,'').match(/(\d\d)\.?(\d\d)\.?(\d\d)$/)).filter(m=>m&&+m[1]<32&&+m[2]<13).map(m=>m.slice(1).join('.'));
 if(r.length>1){K.push(r[0]);E.push(r[1])}else if(r.length)E.push(r[0]);window.DBG&&console.log('ocr',z,B.at(-1),r.join('|'))}
 const g=B.filter(Boolean),b=vote(B)||g[0]||'',al=[...new Set(g)];return{b,u:!(g.length>1&&al.length==1),alt:al.join(', '),pk:vote(K),ex:vote(E)}}
function shot(im,m){const c=document.createElement('canvas'),x=c.getContext('2d');if(!m){const k=320/Math.max(im.width,im.height);c.width=im.width*k;c.height=im.height*k;x.drawImage(im,0,0,c.width,c.height)}
 else{const w=m.r*6,k=320/w;c.width=c.height=320;x.fillStyle='#777';x.fillRect(0,0,320,320);x.drawImage(im,m.x-w/2,m.y-w/2,w,w,0,0,320,320);x.strokeStyle='#e0261c';x.lineWidth=5;const r=m.r*k*.95;x.strokeRect(160-r,160-r,2*r,2*r)}return c.toDataURL('image/jpeg',.75)}
async function scan(file){const z=await eng(),im=await createImageBitmap(file),k=Math.min(1,2400/Math.max(im.width,im.height)),W=Math.round(im.width*k),H2=Math.round(im.height*k),out={},bd=[],P0=(p,X,Y,s)=>['topLeft','topRight','bottomRight','bottomLeft'].map(n=>({x:(X+p[n].x/s)/k,y:(Y+p[n].y/s)/k}));
 const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),T=Math.round(Math.max(W,H2)*.32),st=Math.round(T*.34);
 async function go(X,Y,w,h,s){c.width=Math.round(w*s);c.height=Math.round(h*s);x.imageSmoothingQuality='high';x.drawImage(im,X/k,Y/k,w/k,h/k,0,0,c.width,c.height);for(const r of await z.readBarcodes(x.getImageData(0,0,c.width,c.height),{formats:['DataMatrix'],tryHarder:true,textMode:'Plain',maxNumberOfSymbols:50,returnErrors:true})){const p=r.position,a=Math.hypot(p.topRight.x-p.topLeft.x,p.topRight.y-p.topLeft.y)/s;if(!r.isValid){const q=P0(p,X,Y,s),h=Math.hypot(p.bottomLeft.x-p.topLeft.x,p.bottomLeft.y-p.topLeft.y)/s;if(a>24&&h>24&&a/h>.6&&a/h<1.6)bd.push(q);continue}const g=parse(r.text);if(g.err){bd.push(P0(p,X,Y,s),P0(p,X,Y,s));continue}if(!g.err&&!(out[r.text]&&out[r.text].a>=a))out[r.text]={t:r.text,a,r:g,q:P0(p,X,Y,s)}}}
 await go(0,0,W,H2,1);const Q=T>600?[1]:[1,2];for(let Y=0;Y<H2-T*.4;Y+=st){for(let X=0;X<W-T*.4;X+=st)for(const s of Q)await go(X,Y,Math.min(T,W-X),Math.min(T,H2-Y),s);await new Promise(r=>setTimeout(r))}const A=Object.values(out),mid=q=>({x:(q[0].x+q[2].x)/2,y:(q[0].y+q[2].y)/2,r:Math.hypot(q[0].x-q[2].x,q[0].y-q[2].y)/2}),near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<Math.max(a.r,b.r)*.9,G=[];
 // Код виден, но не прошёл контроль: собираем такие места, кроме тех, где код всё же прочитан в другом проходе.
 for(const q of bd){const m=mid(q);if(A.some(p=>near(m,mid(p.q))))continue;const g=G.find(g=>near(g.m,m));g?g.n++:G.push({m,n:1})}
 A.bad=G.filter(g=>g.n>1).map(g=>shot(im,g.m));if(!A.length&&!A.bad.length)A.bad.push(shot(im));A.none=!A.length&&!G.some(g=>g.n>1);
 for(const p of A)if(p.r.item){try{p.rd=await readPrint(im,p.q);pics.set(p.r.item.key,cut(im,p.q,-1.7,1.1,-.55,1.15,120).toDataURL('image/jpeg',.8))}catch(e){console.error(e)}}im.close();return A}
let busy=0;async function load(fl){if(busy)return;const F=[...fl].filter(f=>f.type.startsWith('image/')||/\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));if(!F.length)return;busy=1;snap();const sort=document.querySelector('[name=m]:checked').value=='sort';let nb=0,ni=0,n=0;if(!sort){S.cur=null;sel=null}$('bar').hidden=false;
 for(const f of F){say(`Читаю фото ${n+1} из ${F.length}. Первое фото может занять до минуты: загружается модуль чтения.`.slice(0,n?`Читаю фото ${n+1} из ${F.length}.`.length:undefined));let P=[],why='На фото не найдено ни одного кода',tip='Переснимите ближе, без бликов, чтобы датаматрикс был виден целиком.';try{P=await scan(f)}catch(x){console.error(x);why='Файл не открылся';tip='Нужен JPG или PNG.'}
 $('bar').firstChild.style.width=++n/F.length*100+'%';S.un=S.un.filter(u=>u.f!=f.name);const note=(w,t,pic)=>{const id=f.name+'|'+Date.now()+'|'+S.un.length;S.un.push({id,f:f.name,why:w,tip:t,box:sort?null:S.cur});if(pic)shots.set(id,pic)},E=P.bad||[];if(!P.length){if(P.none||!E.length)note(why,tip,E[0]);else for(const q of E)note('Код виден, но не читается','Переснимите это место ближе, без блика и смаза.',q);draw();continue}
 P.sort((p,q)=>!!q.r.box-!!p.r.box||(p.r.box?p.a-q.a:p.q[0].y-q.q[0].y));
 if(!sort&&!S.cur&&!P[0].r.box){note('Непонятно, к какому коробу относится фото','Перед этим фото нет прочитанного короба. Загрузите фото короба и сыров вместе.');draw();continue}
 for(const p of P){if(p.r.box){nb++;add(p.t)}else{ni++;if(sort){const o=S.pool.find(i=>i.key==p.r.item.key);if(!o)S.pool.push({...p.r.item,rd:p.rd});else if(!(o.rd&&o.rd.b&&!o.rd.u))o.rd=p.rd}else add(p.t,p.rd)}}for(const q of E)note('Код виден, но не читается','Переснимите это место ближе, без блика и смаза.',q);draw()}
 const e=sort?S.pool.filter(i=>place(i)[0]!='ok').length:S.boxes.filter(b=>verdict(b)[0]=='bad').length;nq=(sort?S.pool.filter(i=>place(i)[0]=='warn'):S.items.filter(unsure)).length;$('bar').hidden=true;busy=0;
 say(`Готово, фото: ${F.length}. Прочитано коробов: ${nb}, сыров: ${ni}. `+(sort?`Упаковок требуют внимания: ${e}.`:`Коробов с ошибками: ${e}.`)+(S.un.length+nq?` Не уверен: ${S.un.length+nq}, отмечено ниже.`:''),e||S.un.length+nq?'bad':'')}
$('ph').onchange=e=>{const f=[...e.target.files];e.target.value='';load(f)};const dz=$('drop');for(const v of['dragover','drop','dragleave'])dz.addEventListener(v,e=>{e.preventDefault();dz.classList.toggle('on',v=='dragover');if(v=='drop')load(e.dataTransfer.files)});
draw();
}