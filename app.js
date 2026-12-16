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
const body=g=>g.slice(1,13),same=(b,g)=>b.unk||body(b.g)==body(g)||S.pairs[b.g+'|'+g],nm=b=>b.unk?'короб без прочитанной этикетки':`место ${b.sn}, партия ${b.batch}`,dt=d=>d?`${d.slice(4)}.${d.slice(2,4)}.${d.slice(0,2)}`:'';
const boxOf=id=>S.boxes.find(b=>b.id==id),inBox=id=>S.items.filter(i=>i.box==id);
// Состав по логу: товар и партия -> место -> коды. Сверяем только те партии, чей лог загружен.
let LG={ref:null,n:-1,m:{}};
function logIx(){if(LG.ref!==S.ref||LG.n!==S.refN){const m={};for(const k in S.ref){const[x,y]=S.ref[k].split('|'),q=body(k)+'|'+x;((m[q]=m[q]||{})[y]=m[q][y]||[]).push(k)}LG={ref:S.ref,n:S.refN,m}}return LG.m}
const logOf=b=>logIx()[body(b.g)+'|'+b.batch],isAnn=b=>S.ann.includes(b.batch+'|'+b.sn)&&!!logOf(b),noBox=b=>{const l=logOf(b);return!!l&&!l[b.sn]&&!isAnn(b)};
// На коробе дата изготовления. На упаковке: изготовлен, упакован, годен до. Упаковать раньше изготовления нельзя.
const ham=(x,y)=>x.length!=y.length?9:[...x].filter((c,i)=>c!=y[i]).length;
// Дата, которая отличается одной цифрой от большинства упаковок той же партии, скорее всего, прочитана с ошибкой.
let DC={n:-1,m:{}};
function dateOf(it,k){const v=it.rd&&it.rd[k];if(!v)return'';const q=S.items.length+S.pool.length;if(DC.n!=q||DC.s!==S){const m={};for(const i of[...S.items,...S.pool])if(i.rd&&i.rd.b)for(const t of['mk','pk','ex'])if(i.rd[t]){const z=i.g+i.rd.b+t;(m[z]=m[z]||{})[i.rd[t]]=(m[z][i.rd[t]]||0)+1}DC={n:q,s:S,m}}
 const c=DC.m[it.g+it.rd.b+k]||{},top=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return top&&top[0]!=v&&top[1]>=3&&top[1]>2*(c[v]||0)&&ham(top[0],v)==1?'':v}
const dOff=it=>{const b=boxOf(it.box),m=dateOf(it,'mk'),p=dateOf(it,'pk');if(it.p||!b||!b.made)return false;return m?iso(m)!=b.made:!!p&&iso(p)<b.made};
function issues(it){const b=boxOf(it.box),o=[];if(b.unk){const d=S.items.find(x=>x.key==it.key);return d!==it?['Этот код уже есть в другом коробе: '+nm(boxOf(d.box))]:o}
 if(!same(b,it.g)){const c=S.boxes.filter(x=>same(x,it.g));o.push('Другой товар'+(c.length?'. Подходит: '+c.slice(0,3).map(nm).join('; '):''))}
 const d=S.items.find(x=>x.key==it.key);if(d!==it&&!inRef(it,b))o.push('Этот код уже есть в другом коробе: '+nm(boxOf(d.box)));
 if(it.p==2)o.push('На упаковке другая партия');else if(!it.p&&it.rd&&it.rd.b&&!unsure(it)&&it.rd.b!=b.batch)o.push(`На упаковке прочитана партия ${it.rd.b}, у короба ${b.batch}`);
 if(S.refN){const r=S.ref[it.key];if(!r){if(logOf(b))o.push('По логу её нет ни в одном годном коробе')}else if(r!=b.batch+'|'+b.sn){const[x,y]=r.split('|');o.push(`По логу её короб: место ${y}, партия ${x}`)}}return o}
const iso=d=>d?d.slice(6)+d.slice(3,5)+d.slice(0,2):'';
const inRef=(it,b)=>S.ref[it.key]==b.batch+'|'+b.sn;
function pOk(it){const b=boxOf(it.box),r=it.rd;if(it.p)return it.p==1;if(b.unk||inRef(it,b))return!unsure(it);return!!(r&&r.b&&!r.u&&r.b==b.batch)}
// Другую партию считаем ошибкой, только если её подтверждает ещё одна упаковка или короб. Иначе это может быть ошибка чтения.
const cutNo=(x,bs,it)=>!!x&&!bs.some(b=>b.batch==x)&&!S.boxes.some(b=>!b.unk&&b.batch==x&&same(b,it.g))&&![...S.items,...S.pool].some(i=>i.key!=it.key&&i.g==it.g&&i.rd&&i.rd.b==x&&!i.rd.u);
const unsure=it=>{const r=it.rd;if(it.p||!r)return false;const b=it.box&&boxOf(it.box);if(b&&inRef(it,b))return!!r.b&&!r.u&&r.b!=b.batch&&!cutNo(r.b,[b],it);return!!r.u||!!(b&&!b.unk&&cutNo(r.b,[b],it))},unBox=id=>S.un.filter(u=>u.box==id).length;
const rdTxt=r=>r?[r.b&&'партия '+r.b,r.mk&&'изготовлен '+r.mk,r.pk&&'упакован '+r.pk,r.ex&&'годен до '+r.ex].filter(Boolean).join(', '):'';
// Короткая причина для ячейки упаковки
const refTxt=r=>{const[x,y]=r.split('|');return`По логу место ${y}`};
function guess(b){const c={};for(const i of inBox(b.id)){const r=S.ref[i.key];if(r)c[r]=(c[r]||0)+1}return Object.entries(c).sort((x,y)=>y[1]-x[1])}
function brief(i){const b=boxOf(i.box),r=S.ref[i.key];if(b.unk)return issues(i).length?'Повтор':r?refTxt(r):i.rd&&i.rd.b?'Партия '+i.rd.b:'Нет этикетки';if(!same(b,i.g))return'Другой товар';if(r&&!inRef(i,b)){const[x,y]=r.split('|');return x==b.batch?`По логу место ${y}`:`По логу партия ${x}`}
 if(!r&&logOf(b))return'Нет в логе';const e=issues(i);if(e.length)return S.items.find(x=>x.key==i.key)!==i&&!inRef(i,b)?'Повтор':i.p==2||!i.rd||!i.rd.b?'Другая партия':`Партия ${i.rd.b}`;
 return unsure(i)?'Не уверен':dOff(i)?'Сверьте дату':inRef(i,b)?'Верно по логу':pOk(i)?'Партия совпала':'Сверьте партию'}
// Все проверки короба: [состояние, название, пояснение]
function checks(b){if(b.unk){const g=guess(b);return[['warn','Этикетка короба','Сыры сфотографированы после полного короба или нечитаемой этикетки, поэтому их короб неизвестен. Введите партию и место с этикетки ниже или переснимите её.'],g.length?['mute','Подсказка из лога',g.map(([r,n])=>`место ${r.split('|')[1]}, партия ${r.split('|')[0]}: ${n}`).join('; ')+'.']:['mute','Подсказка из лога','Этих упаковок в загруженном логе нет.']]}
 const a=inBox(b.id),n=a.length,l=logOf(b),o=[],part=n<b.qty,cnt=f=>a.filter(f).length;
 if(!l)o.push(['mute','Состав по логу',`Лог партии ${b.batch} не загружен. Без него нельзя проверить, из этого ли короба сыры.`]);
 else if(isAnn(b))o.push(['bad','Короб в логе','Короб аннулирован на линии. Его нужно отложить.']);
 else if(noBox(b))o.push(['bad','Короб в логе',`Места ${b.sn} в логе партии ${b.batch} нет.`]);
 else{o.push(['ok','Короб в логе','Короб есть в логе, не аннулирован.']);const g=cnt(i=>inRef(i,b)),w=cnt(i=>S.ref[i.key]&&!inRef(i,b)),z=cnt(i=>!S.ref[i.key]),h=new Set(a.map(i=>i.key)),m=l[b.sn].filter(k=>!h.has(k));
  o.push([w||z?'bad':m.length?'part':'ok','Состав по логу',!n?'Сыры этого короба ещё не прочитаны.':`Числятся в этом коробе: ${g} из ${n} прочитанных.`+(w?` Из других коробов: ${w} (${guess(b).filter(([r])=>r!=b.batch+'|'+b.sn).map(([r,n])=>`место ${r.split('|')[1]}: ${n}`).join(', ')}).`:'')+(z?` Нет в годных коробах: ${z}.`:''),m.length&&n?m.map(k=>k.slice(14)):null])}
 const N=o.length,add=(...x)=>o.push(x);
 add(n==b.qty?'ok':n>b.qty?'bad':'part','Количество',`Прочитано ${n} из ${b.qty}.`+(n>b.qty?` Лишних: ${n-b.qty}.`:n<b.qty?` Не хватает: ${b.qty-n}.`:''));
 if(n){const t=cnt(i=>!same(b,i.g));add(t?'bad':'ok','Товар',t?`Другой товар: ${t}.`:`Тот же товар, что на коробе: ${n} из ${n}.`);
  const bb=cnt(i=>i.p==2||!i.p&&i.rd&&i.rd.b&&!i.rd.u&&!cutNo(i.rd.b,[b],i)&&i.rd.b!=b.batch),bg=cnt(i=>i.p==1||!i.p&&i.rd&&i.rd.b==b.batch&&!i.rd.u),r=n-bb-bg,rl=cnt(i=>inRef(i,b)&&!(i.p||i.rd&&i.rd.b==b.batch&&!i.rd.u)&&!(i.rd&&i.rd.b&&!i.rd.u&&!cutNo(i.rd.b,[b],i)));
  add(bb?'bad':r>rl?'warn':bg?'ok':'mute','Партия на упаковке',!bg&&!bb&&r==rl?'На упаковках не прочитана, но все эти упаковки числятся в партии по логу.':`Совпала с ${b.batch}: ${bg} из ${n}.`+(bb?` Другая: ${bb}.`:'')+(r?` Не прочитана уверенно: ${r}`+(rl?`, из них подтверждены логом: ${rl}.`:'.'):''));
  if(b.made){const d=cnt(dOff),y=cnt(i=>iso(dateOf(i,'mk'))==b.made),p=cnt(i=>dateOf(i,'pk'));add(d?'warn':y?'ok':'mute','Даты',d?`Не сходятся с датой короба ${dt(b.made)}, сверьте: ${d}.`:y?`Дата изготовления совпала с ${dt(b.made)}: ${y} из ${n}.`:p?`Дата изготовления на фото не прочитана. Упакованы не раньше ${dt(b.made)}, противоречий нет.`:'На фото не прочитаны.')}
  const u=cnt(i=>S.items.find(x=>x.key==i.key)!==i&&!inRef(i,b));add(u?'bad':'ok','Повторы',u?`Коды уже есть в других коробах: ${u}.`:'Ни один код не встречается дважды.')}
 const q=unBox(b.id);add(q?'warn':'ok','Чтение фото',q?`Мест, которые не удалось прочитать: ${q}. Они показаны выше.`:'Непрочитанных мест не отмечено.');return o}
const ST={ok:'Верно',bad:'Ошибка',warn:'Проверить',part:'Не закончено',mute:'Не проверено'};
function verdict(b){const a=inBox(b.id);if(b.unk)return['warn','Этикетка не прочитана'];if(isAnn(b))return['bad','Короб аннулирован на линии'];if(noBox(b))return['bad','Такого короба нет в логе'];const e=a.filter(i=>issues(i).length).length;if(e)return['bad','Ошибок: '+e];if(a.length>b.qty)return['bad','Лишних: '+(a.length-b.qty)];if(!a.length&&!unBox(b.id))return['none','Сыры не сфотографированы'];const q=unBox(b.id)+a.filter(unsure).length;if(q)return['warn',`Не уверен: ${q}`+(a.length<b.qty?`, не хватает: ${b.qty-a.length}`:'')];if(a.length<b.qty)return['mute','Не хватает: '+(b.qty-a.length)];const dd=a.filter(dOff).length;if(dd)return['warn','Сверить дату: '+dd];const u=a.filter(i=>!pOk(i)).length;if(u)return['mute','Сверить партию: '+u];return['ok',logOf(b)?'Сходится с логом':'Сходится, но без проверки по логу']}
function beep(ok){try{beep.c=beep.c||new AudioContext();const o=beep.c.createOscillator(),g=beep.c.createGain();g.gain.value=.12;o.frequency.value=ok?900:220;o.connect(g).connect(beep.c.destination);o.start();o.stop(beep.c.currentTime+(ok?.08:.45))}catch(e){}}
function say(t,c){$('msg').textContent=t;$('msg').className=c||''}
function add(raw,rd,f){const r=parse(raw);if(r.err)return[0,r.err];
 if(r.box){const b=r.box,was=boxOf(b.id);if(!was){b.f=f;S.boxes.push(b)}S.cur=b.id;sel=null;return[1,(was?'Открыт короб: ':'Новый короб: ')+nm(b)+'. Сканируйте сыры.']}
 const b=boxOf(S.cur);if(!b)return[0,'Сначала отсканируйте короб.'];
 const old=S.items.find(i=>i.key==r.item.key&&i.box==b.id);if(old){if(rd&&rd.b&&!rd.u&&!(old.rd&&old.rd.b&&!old.rd.u))old.rd=rd;if(rd)return[1,'']}
 if(old)return[0,'Эта упаковка уже отсканирована в этом коробе.'];
 const it={...r.item,box:b.id,rd,f};S.items.push(it);const e=issues(it),n=inBox(b.id).length;if(e.length){sel=it.key;return[0,e.join('. ')]}
 return n>b.qty?[0,`Лишняя упаковка: ${n} из ${b.qty}`]:[1,`Товар верный, ${n} из ${b.qty}.`+(pOk(it)?' Партия совпала.':` Сверьте на упаковке партию ${b.batch}.`)]}
function place(i){const r=S.ref[i.key];if(r){const[x,y]=r.split('|');return['ok',`Место ${y}, партия ${x} (по логу)`]}
 const pr=S.boxes.filter(b=>same(b,i.g));if(!pr.length)return['bad','Нет короба с таким товаром'];
 if(!i.rd||!i.rd.b||i.rd.u||cutNo(i.rd.b,pr,i))return['warn','Не уверен в партии'+(i.rd&&i.rd.b?` (похоже на ${i.rd.b})`:'')+', переснимите'];
 if(logIx()[body(i.g)+'|'+i.rd.b])return['bad',`По логу партии ${i.rd.b} её нет ни в одном годном коробе`];const c=pr.filter(b=>b.batch==i.rd.b);if(!c.length)return['bad',`Нет короба партии ${i.rd.b}`];
 if(i.rd.pk&&!c.some(b=>!b.made||b.made==iso(i.rd.pk)))return['mute',`Партия ${i.rd.b}, но дата другая: сверьте`];
 return['ok',`Партия ${i.rd.b}: `+(c.length==1?'место ':'любое из мест ')+c.map(b=>b.sn).sort((a,b)=>a-b).slice(0,12).join(', ')+(c.length>12?' и далее':'')+' (без лога)']}
$('ul').onclick=e=>{const n=e.target.dataset.u;if(n==null)return;snap();S.un.splice(+n,1);draw()};
function why(b,v){if(b.unk){const g=guess(b)[0];return g?`<small>По логу похоже на место ${esc(g[0].split('|')[1])}</small>`:''}if(v[0]!='bad')return'';const c={};for(const i of inBox(b.id))if(issues(i).length){const t=brief(i);c[t]=(c[t]||0)+1}const e=Object.entries(c);return e.length?`<small>${e.slice(0,3).map(([t,n])=>esc(t)+(n>1?`: ${n}`:'')).join('; ')}${e.length>3?' и другие':''}</small>`:''}
function drawPool(){$('pool').hidden=!S.pool.length;$('one').hidden=S.pool.length>0&&!(S.cur&&inBox(S.cur).length);const P=S.pool.map(i=>[i,place(i)]),n=P.filter(x=>x[1][0]=='ok').length;$('pn').textContent=`Упаковок: ${P.length}. Место найдено: ${n}. Требуют внимания: ${P.length-n}.`;
 const o={bad:0,warn:1,mute:2,ok:3};$('pt').innerHTML=P.sort((a,b)=>o[a[1][0]]-o[b[1][0]]||a[1][1].localeCompare(b[1][1],'ru',{numeric:true})).map(([i,v])=>`<tr><td><b class="sn">${esc(i.s)}</b></td><td>${esc(rdTxt(i.rd)||'нет данных')}</td><td class="${v[0]}">${esc(v[1])}</td></tr>`).join('')}
function draw(){S.un=S.un.filter(u=>{const b=boxOf(u.box);if(!b||!S.refN)return true;const a=inBox(b.id);return!(a.length==b.qty&&a.every(i=>inRef(i,b)))});const b=boxOf(S.cur);$('allp').hidden=!b||!inBox(b.id).some(i=>!i.p&&!pOk(i));
 if(!b){$('bt').textContent='Короб не выбран';$('look').textContent=S.boxes.length?'Выберите короб в таблице ниже.':'Загрузите фотографии коробов и сыров, результат появится здесь.';$('slots').innerHTML='';$('det').innerHTML='';$('chk').innerHTML='';$('fix').hidden=true}
 else{const a=inBox(b.id),v=verdict(b);$('bt').textContent=b.unk?`Короб без этикетки: упаковок ${a.length}`:`Короб, место ${b.sn}: ${a.length} из ${b.qty}`;$('fix').hidden=!b.unk;
 $('look').innerHTML=b.unk?`<b class="warn">${esc(v[1])}.</b>`:`<b class="${v[0]}">${esc(v[1])}.</b> На упаковках должно быть: партия <b>${esc(b.batch)}</b>${b.made?`, изготовлен <b>${esc(dt(b.made))}</b>`:''}.`;
 $('chk').innerHTML=checks(b).map(([k,t,d,m])=>`<li><b class="st ${k}">${ST[k]}</b><div><b>${esc(t)}</b><span>${esc(d)}${m?` Ещё должны быть: ${m.map(x=>`<b class="sn">${esc(x)}</b>`).join(', ')}.`:''}</span></div></li>`).join('');
 $('slots').innerHTML=a.map(i=>{const e=issues(i);return`<button data-k="${esc(i.key)}" class="${e.length?'e':unsure(i)||dOff(i)?'q':''} ${sel==i.key?'sel':''}"><b class="sn">${esc(i.s)}</b><small>${esc(brief(i))}</small></button>`}).join('')+Array.from({length:Math.min(60,Math.max(0,b.qty-a.length))},(_,n)=>`<div>${a.length+n+1}</div>`).join('');
 const i=a.find(x=>x.key==sel);$('det').innerHTML=i?`<p><b>Упаковка <span class="sn">${esc(i.s)}</span></b></p><p class="bad">${esc(issues(i).join('. '))}</p>${unsure(i)?'<p class="warn"><b>Не уверен в номере партии.</b> Посмотрите на упаковку и нажмите нужную кнопку или переснимите.</p>':''}<p>${S.ref[i.key]&&!inRef(i,b)?'':S.ref[i.key]?`По логу: место ${esc(S.ref[i.key].split('|')[1])}, партия ${esc(S.ref[i.key].split('|')[0])}${', это тот же короб'}.`:logOf(b)?'По логу: в годных коробах нет.':'По логу: не проверено, лог не загружен.'}</p><p>${i.rd?'Прочитано на упаковке: '+esc(rdTxt(i.rd)||'ничего не разобрать')+(i.rd.u&&i.rd.alt?` (варианты партии: ${esc(i.rd.alt)})`:'')+'.':'Партия на фото не прочитана, сверьте глазами.'}</p>${pics.has(i.key)?`<img src="${pics.get(i.key)}" alt="Печать на упаковке" style="max-width:100%;width:280px;border-radius:6px;display:block;margin-bottom:12px">`:''}<div class="row"><button data-a="1">Партия совпала</button><button data-a="2">Другая партия</button>${same(b,i.g)?'':'<button data-a="pair">Это тот же товар</button>'}<button data-a="del">Убрать</button></div>`:''}
 const vs=S.boxes.map(x=>[x,verdict(x)]),nb=vs.filter(x=>x[1][0]=='bad').length,nw=vs.filter(x=>x[1][0]=='warn').length,ok=vs.filter(x=>x[1][0]=='ok').length,nz0=vs.filter(x=>x[1][0]=='none').length;
 $('sum').textContent=`Коробов: ${vs.length}. Сходятся: ${ok}. С ошибками: ${nb}. Сомнительные: ${nw}. Не закончены: ${vs.length-ok-nb-nw-nz0}. Только этикетка, без сыров: ${nz0}.`;
 drawPool();
 $('tb').innerHTML=vs.filter(x=>!$('only').checked||x[1][0]=='bad'||x[1][0]=='warn').sort((p,q)=>(p[1][0]=='none')-(q[1][0]=='none')||p[0].batch.localeCompare(q[0].batch,'ru',{numeric:true})||p[0].sn.localeCompare(q[0].sn,'ru',{numeric:true})).map(([x,v])=>`<tr class="${x.id==S.cur?'cur':''}"><td><button data-b="${esc(x.id)}" aria-label="Открыть место ${esc(x.sn)}">${esc(x.sn)}</button></td><td>${esc(x.batch)}</td><td>${inBox(x.id).length} из ${x.qty}</td><td class="${v[0]}">${esc(v[1])}${why(x,v)}</td></tr>`).join('');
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
$('clr').onclick=()=>{snap();const o=S;S=Object.assign(blank(),{ref:o.ref,refN:o.refN,ann:o.ann});sel=null;say('Короба и сыры очищены, лог оставлен. Вернуть можно кнопкой «Отменить последнее».');draw();scrollTo(0,0)};
$('clg').onclick=()=>{snap();S.ref={};S.refN=0;S.ann=[];say('Лог удалён. Вернуть можно кнопкой «Отменить последнее».');draw()};
$('fix').onsubmit=e=>{e.preventDefault();const b=boxOf(S.cur),bt=nz($('fb').value.trim()),sn=nz($('fs').value.trim());if(!b||!b.unk||!/^\d+$/.test(bt)||!/^\d+$/.test(sn))return say('Введите партию и место цифрами.','bad');snap();const a=inBox(b.id),c={};a.forEach(i=>c[i.g]=(c[i.g]||0)+1);const g=Object.keys(c).sort((x,y)=>c[y]-c[x])[0],o=S.boxes.find(x=>!x.unk&&x.batch==bt&&x.sn==sn&&body(x.g)==body(g));
 if(o){for(const i of a)if(S.items.some(x=>x!==i&&x.key==i.key&&x.box==o.id))S.items.splice(S.items.indexOf(i),1);else i.box=o.id;S.boxes.splice(S.boxes.indexOf(b),1);S.cur=o.id}else{const id=[g,bt,sn].join('|');a.forEach(i=>i.box=id);S.un.forEach(u=>{if(u.box==b.id)u.box=id});Object.assign(b,{id,unk:0,g,batch:bt,sn,man:1});S.cur=id}$('fb').value=$('fs').value='';say('Этикетка введена вручную: '+nm(boxOf(S.cur))+'.');draw()};
// Данные отчёта: одна строка на упаковку, короб или непрочитанное фото
const WS={ok:'Верно',bad:'Ошибка',warn:'Проверить',mute:'Не закончено',none:'Без сыров'};
function packSt(i){const b=boxOf(i.box);if(b.unk)return['warn','Этикетка короба не прочитана'];if(isAnn(b))return['bad','Короб аннулирован'];if(issues(i).length)return['bad',brief(i)];if(unsure(i)||dOff(i)||!pOk(i))return['warn',brief(i)];return['ok',inRef(i,b)?'Числится в этом коробе по логу':'Товар и партия совпали, по логу не проверено']}
function todo(i,v){if(v[0]=='ok')return'';const r=S.ref[i.key],b=boxOf(i.box);if(b.unk)return'Ввести партию и место с этикетки короба';if(isAnn(b))return'Отложить короб';if(r&&!inRef(i,b)){const[x,y]=r.split('|');return`Переложить в короб: партия ${x}, место ${y}`}if(v[0]=='bad')return same(b,i.g)?'Достать и проверить упаковку':'Достать: это другой сыр';return'Посмотреть номер партии и даты на упаковке'}
const dl=(name,data,type)=>{const u=URL.createObjectURL(new Blob([data],{type})),e=document.createElement('a');e.href=u;e.download=name;e.click();setTimeout(()=>URL.revokeObjectURL(u),9e3);$('cm').textContent=`Файл ${name} скачан.`};
const num=v=>/^\d{1,9}$/.test(v)?+v:v,ds=d=>d?{d}:'',bySn=(a,b)=>a.unk-b.unk||(+a.batch||0)-(+b.batch||0)||(+a.sn||0)-(+b.sn||0),stamp=()=>{const d=new Date(),p=x=>String(x).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`};
function tables(){const B=[...S.boxes].map(b=>(b.unk=b.unk||0,b)).sort(bySn),ro={bad:0,warn:1,mute:2,ok:3};
 const bh=['Итог','Партия','Место','Результат','Прочитано','Должно быть','Ошибок','Сомнений','По логу в этом коробе','По логу в других коробах','Где они должны быть','Изготовлен','GTIN короба','Фото этикетки'],
 br=B.map(b=>{const a=inBox(b.id),v=verdict(b),l=logOf(b),o=guess(b).filter(([r])=>b.unk||r!=b.batch+'|'+b.sn);return{k:v[0],lg:!!l,c:[v[0]=='ok'&&!l?'Верно, без лога':WS[v[0]],num(b.unk?'':b.batch),num(b.unk?'':b.sn),v[1],a.length,b.qty,b.unk?0:a.filter(i=>issues(i).length).length,a.filter(i=>unsure(i)||dOff(i)).length+unBox(b.id),l?a.filter(i=>inRef(i,b)).length:'нет лога',l||b.unk?o.reduce((s,x)=>s+x[1],0):'нет лога',o.map(([r,n])=>`${r.split('|')[0]}/${r.split('|')[1]}: ${n}`).join(', '),ds(dt(b.made)),b.unk?'':b.g,b.man?'введена вручную':b.f||'']}});
 const ph=['Итог','Причина','Что сделать','Партия короба','Место короба','Серийный номер','Партия на упаковке','Партия по логу','Место по логу','Изготовлен','Упакован','Годен до','GTIN сыра','Фото'],
 row=(i,b,v,t)=>{const r=(S.ref[i.key]||'').split('|');return{k:v[0],lg:!!S.ref[i.key],c:[v[0]=='ok'&&!S.ref[i.key]?'Верно, без лога':WS[v[0]],v[1],t,num(b?b.batch:''),num(b?b.sn:''),i.s,i.rd&&i.rd.b?i.rd.u?i.rd.b+' ?':num(i.rd.b):'',num(r[0]||''),num(r[1]||''),ds(dateOf(i,'mk')),ds(dateOf(i,'pk')),ds(dateOf(i,'ex')),i.g,i.f||'']}},
 pr=B.flatMap(b=>inBox(b.id).map(i=>{const v=packSt(i);return row(i,b.unk?null:b,v,todo(i,v))}).sort((x,y)=>ro[x.k]-ro[y.k])).concat(S.pool.map(i=>{const v=place(i);return row(i,null,[v[0]=='mute'?'warn':v[0],v[1]],'')}));
 const uh=['Фото','Причина','Что сделать','Партия короба','Место короба'],ur=S.un.map(u=>{const b=boxOf(u.box);return{k:'warn',c:[u.f,u.why,u.tip,num(b&&!b.unk?b.batch:''),num(b&&!b.unk?b.sn:'')]}});
 const c=k=>br.filter(x=>x.k==k).length,p=k=>pr.filter(x=>x.k==k).length,lm=Object.entries(logIx()).map(([k,v])=>`${k.split('|')[1]} (${Object.keys(v).length} коробов)`).join(', ');
 const sr=[['Отчёт составлен',new Date().toLocaleString('ru-RU')],['Лог загружен для партий',lm||'нет'],['Коробов всего',br.length],['Коробов верно',c('ok')],['  из них подтверждено логом',br.filter(x=>x.k=='ok'&&x.lg).length],['Коробов с ошибками',c('bad')],['Коробов проверить',c('warn')],['Коробов не закончено',c('mute')],['Только этикетка, без сыров',c('none')],['Упаковок всего',pr.length],['Упаковок верно',p('ok')],['  из них подтверждено логом',pr.filter(x=>x.k=='ok'&&x.lg).length],['Упаковок с ошибкой',p('bad')],['Упаковок проверить',p('warn')],['Непрочитанных мест на фото',ur.length]].map(c=>({c}));
 return[['Сводка',['Показатель','Значение'],sr,[34,34]],['Короба',bh,br,[14,10,9,34,11,12,10,11,14,14,30,12,17,34]],['Упаковки',ph,pr,[14,38,42,11,11,15,13,11,10,12,12,12,17,34]],['Непрочитанные фото',uh,ur,[38,38,60,14,14]]]}
// CSV: одна таблица, одинаковые столбцы во всех строках
$('csv').onclick=()=>{const[,[,,br],[,ph,pr],[,,ur]]=tables(),tx=v=>v&&v.d?v.d.replace(/(\d\d)$/,'20$1'):v,q=v=>{let s=String(tx(v)??'');if(/^[=+\-@]/.test(s))s="'"+s;return/[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},L=[['Вид',...ph]];
 for(const r of pr)L.push(['Упаковка',...r.c]);for(const r of br)if(!r.c[4])L.push(['Короб без сыров',r.c[0],r.c[3],'Сфотографировать сыры из короба',r.c[1],r.c[2],'','','','',r.c[11],'','','',r.c[13]]);for(const r of ur)L.push(['Непрочитанное фото',WS.warn,r.c[1],r.c[2],r.c[3],r.c[4],'','','','','','','','',r.c[0]]);
 dl(`sverka_${stamp()}.csv`,'﻿'+L.map(r=>r.map(q).join(';')).join('\r\n'),'text/csv')};
// XLSX без сторонних библиотек: несколько листов, фильтры, закреплённая шапка, цвет итога
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^c>>>1:c>>>1;t[n]=c>>>0}return b=>{let c=~0;for(let i=0;i<b.length;i++)c=t[(c^b[i])&255]^c>>>8;return~c>>>0}})();
function zip(files){const E=new TextEncoder,P=[],D=[];let o=0;for(const[n,t]of files){const N=E.encode(n),B=E.encode(t),h=new DataView(new ArrayBuffer(30)),d=new DataView(new ArrayBuffer(46)),c=CRC(B);h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,0x21,true);h.setUint32(14,c,true);h.setUint32(18,B.length,true);h.setUint32(22,B.length,true);h.setUint16(26,N.length,true);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x21,true);d.setUint32(16,c,true);d.setUint32(20,B.length,true);d.setUint32(24,B.length,true);d.setUint16(28,N.length,true);d.setUint32(42,o,true);P.push(h,N,B);D.push(d,N);o+=30+N.length+B.length}
 const z=D.reduce((a,x)=>a+x.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,z,true);e.setUint32(16,o,true);return new Blob([...P,...D,e])}
function xlsx(T){const X=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),col=n=>{let s='';for(n++;n;n=(n-1)/26|0)s=String.fromCharCode(65+(n-1)%26)+s;return s},ser=d=>{const[a,b,c]=d.split('.');return Math.round(Date.UTC(2000+ +c,b-1,a)/864e5)+25569},st={ok:3,bad:4,warn:5,mute:6,none:6},ns='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',hd='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',rl='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pk='http://schemas.openxmlformats.org/package/2006/';
 const cell=(v,r,c,s)=>{const a=col(c)+r;if(v===''||v==null)return'';if(v.d)return`<c r="${a}" s="2"><v>${ser(v.d)}</v></c>`;return typeof v=='number'?`<c r="${a}" s="${s}"><v>${v}</v></c>`:`<c r="${a}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`};
 const sh=T.map(([n,h,R,w])=>`${hd}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x,i)=>`<col min="${i+1}" max="${i+1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${h.map((v,c)=>cell(v,1,c,1)).join('')}</row>${R.map((x,i)=>`<row r="${i+2}">${x.c.map((v,c)=>cell(v,i+2,c,c==0&&x.k&&n!='Непрочитанные фото'?st[x.k]:0)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${col(h.length-1)}${R.length+1}"/></worksheet>`);
 const fn=(c,b)=>`<font>${b?'<b/>':''}<sz val="11"/>${c?`<color rgb="FF${c}"/>`:''}<name val="Calibri"/></font>`,fl=c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`,xf=(f,l,n,w)=>`<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" horizontal="left"${w?' wrapText="1"':''}/></xf>`;
 return zip([['[Content_Types].xml',`${hd}<Types xmlns="${pk}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${T.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
 ['_rels/.rels',`${hd}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${rl}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
 ['xl/workbook.xml',`${hd}<workbook ${ns} xmlns:r="${rl}"><sheets>${T.map((t,i)=>`<sheet name="${X(t[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><definedNames>${T.map((t,i)=>`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${X(t[0])}'!$A$1:$${col(t[1].length-1)}$${t[2].length+1}</definedName>`).join('')}</definedNames></workbook>`],
 ['xl/_rels/workbook.xml.rels',`${hd}<Relationships xmlns="${pk}relationships">${T.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rl}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${T.length+1}" Type="${rl}/styles" Target="styles.xml"/></Relationships>`],
 ['xl/styles.xml',`${hd}<styleSheet ${ns}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts><fonts count="6">${fn()}${fn('1D1B10',1)}${fn('17653A',1)}${fn('B8201A',1)}${fn('8A4A00',1)}${fn('615C47',1)}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fl('F4CB3A')}${fl('E3F3E8')}${fl('FBE4E2')}${fl('FDEFD9')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">${xf(0,0,0)}${xf(1,2,0,1)}${xf(0,0,164)}${xf(2,3,0)}${xf(3,4,0)}${xf(4,5,0)}${xf(5,0,0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
 ...sh.map((t,i)=>[`xl/worksheets/sheet${i+1}.xml`,t])])}
$('copy').onclick=()=>dl(`sverka_${stamp()}.xlsx`,xlsx(tables()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
$('rb').onclick=()=>{snap();const r={};let bad=0;for(const l of $('ref').value.split('\n')){if(!l.trim())continue;const m=l.match(/^\s*(\w+)[;,\t ]+(\d+)[;,\t ]+(01\d{14}21.+)$/);let p=m&&parse(m[3]);if(p&&p.item)r[p.item.key]=nz(m[1])+'|'+nz(m[2]);else bad++}S.ref=r;S.ann=[];S.refN=Object.keys(r).length;draw();if(bad)$('rm').textContent+=`. Не распознано строк: ${bad}`};
// Лог линии: итоговый состав коробов записан в последнем разделе qboxPallet. Логи разных партий складываются.
function readLog(t){const L=t.split(/\r?\n/).map(l=>l.split(' | ').slice(2).join(' | ')||l);let i=L.length-1;while(i>=0&&!L[i].startsWith('===== qboxPallet'))i--;if(i<0)return null;let w=null,n=0,a=0,k=0;
 for(const l of L.slice(i+1)){const m=l.match(/^sysn=\d+, sscc=([^,\s]+)/);if(m){const b=parse(m[1]).box;w=b?b.batch+'|'+b.sn:null;if(w&&l.includes('ANNULLED')){if(!S.ann.includes(w))S.ann.push(w);w=null;a++}else if(w)n++}else if(w&&/^01\d{14}21/.test(l)){const p=parse(l).item;if(p){S.ref[p.key]=w;k++}}}
 S.refN=Object.keys(S.ref).length;return{n,a,k}}
$('lg').onchange=async e=>{const F=[...e.target.files];e.target.value='';if(!F.length)return;snap();const o=[];for(const f of F){const r=readLog(await f.text());o.push(r&&r.k?`коробов ${r.n}, упаковок ${r.k}, аннулировано ${r.a}`:`${f.name}: состав коробов не найден`)}draw();say('Лог прочитан: '+o.join('; ')+'.')};
const js=s=>new Promise((y,n)=>{const e=document.createElement('script');e.src=s;e.onload=y;e.onerror=n;document.head.append(e)});let Z;
const U=f=>new URL('lib/'+f,location.href).href;let T;
// Несколько потоков чтения кодов
const WN=Math.max(1,Math.min(4,(navigator.hardwareConcurrency||2)-1));
async function eng(){if(Z)return Z;const W=[],wait=new Map();let id=0,k=0;for(let i=0;i<WN;i++){const w=new Worker('lib/scan-worker.js?5');w.onmessage=e=>{const f=wait.get(e.data.id);wait.delete(e.data.id);f&&f(e.data)};w.onerror=e=>{for(const f of wait.values())f({r:[],err:e.message||'worker'});wait.clear()};W.push(w)}
 return Z={read:(d,opt)=>new Promise(y=>{const n=++id;wait.set(n,o=>{if(o.err)console.error(o.err);y(o.r)});W[k++%WN].postMessage({id:n,w:d.width,h:d.height,buf:d.data.buffer,opt},[d.data.buffer])}),size:()=>wait.size}}
const TN=(navigator.hardwareConcurrency||2)>3?2:1;
async function ocr(n){T=T||[];if(!T[n])T[n]=(async()=>{await js('lib/tesseract.min.js');return Tesseract.createWorker('eng',1,{workerPath:U('worker.min.js'),corePath:U(''),langPath:U('').replace(/\/$/,''),workerBlobURL:false})})();return T[n]}
// Печать на упаковке стоит слева от датаматрикса: две даты, под ними партия. Участок берём в системе координат самого кода, поэтому поворот фото не мешает.
function cut(im,q,u0,u1,v0,v1,z){const c=document.createElement('canvas');c.width=(u1-u0)*z;c.height=(v1-v0)*z;const x=c.getContext('2d'),ux=q[1].x-q[0].x,uy=q[1].y-q[0].y,vx=q[3].x-q[0].x,vy=q[3].y-q[0].y,D=ux*vy-uy*vx,a=vy/D*z,b=-uy/D*z,e=-vx/D*z,f=ux/D*z;
 x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.setTransform(a,b,e,f,-(a*q[0].x+e*q[0].y)-u0*z,-(b*q[0].x+f*q[0].y)-v0*z);x.drawImage(im,0,0);return c}
function gray(c,lo){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height),p=d.data,h=new Uint32Array(256);for(let i=0;i<p.length;i+=4){const g=(p[i]*.6+p[i+1]*.4)|0;p[i]=g;h[g]++}const n=p.length/4;let a=0,k=0;while(k<n*.01)k+=h[a++];let b=255;k=0;while(k<n*.3)k+=h[b--];b=Math.max(b,a+10);
 for(let i=0;i<p.length;i+=4){const g=Math.max(0,Math.min(255,(p[i]-a)/(b-a)*255*lo));p[i]=p[i+1]=p[i+2]=g;p[i+3]=255}x.putImageData(d,0,0);return c}
const vote=a=>{const n={};let w='';for(const x of a)if(x&&(n[x]=(n[x]||0)+1)>1&&!w)w=x;return w};
async function readPrint(im,q,n){const t=await ocr(n),B=[],D=[];for(const[z,lo]of[[170,1],[130,1.15],[220,1]]){
 await t.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});let r=(await t.recognize(gray(cut(im,q,-1.62,-.55,.5,1.08,z),lo))).data.text.match(/\d+/g);B.push(r&&r.length==1?nz(r[0]):'');
 await t.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:'0123456789.'});r=(await t.recognize(gray(cut(im,q,-1.62,-.1,-1.12,.5,z),lo))).data.text.split('\n').map(l=>l.replace(/\s/g,'').match(/(\d\d)\.?(\d\d)\.?(\d\d)$/)).filter(m=>m&&+m[1]&&+m[1]<32&&+m[2]&&+m[2]<13).map(m=>m.slice(1).join('.'));
 const ex=r.pop()||'',pk=r.pop()||'',mk=r.pop()||'',okp=pk&&iso(pk)<iso(ex);D.push({ex,pk:okp?pk:'',mk:okp&&mk&&iso(mk)<=iso(pk)?mk:''});window.DBG&&console.log('ocr',z,B.at(-1),mk,pk,ex);
 if(B.length==2&&B[0]&&B[0]==B[1]&&D[0].ex&&['ex','pk','mk'].every(k=>D[0][k]==D[1][k]))break}
 const g=B.filter(Boolean),b=vote(B)||g[0]||'',al=[...new Set(g)],v=k=>vote(D.map(d=>d[k]));return{b,u:!(g.length>1&&al.length==1),alt:al.join(', '),mk:v('mk'),pk:v('pk'),ex:v('ex')}}
function shot(im,m){const c=document.createElement('canvas'),x=c.getContext('2d');if(!m){const k=320/Math.max(im.width,im.height);c.width=im.width*k;c.height=im.height*k;x.drawImage(im,0,0,c.width,c.height)}
 else{const w=m.r*6,k=320/w;c.width=c.height=320;x.fillStyle='#777';x.fillRect(0,0,320,320);x.drawImage(im,m.x-w/2,m.y-w/2,w,w,0,0,320,320);x.strokeStyle='#e0261c';x.lineWidth=5;const r=m.r*k*.95;x.strokeRect(160-r,160-r,2*r,2*r)}return c.toDataURL('image/jpeg',.75)}
const mid=q=>({x:(q[0].x+q[2].x)/2,y:(q[0].y+q[2].y)/2,r:Math.hypot(q[0].x-q[2].x,q[0].y-q[2].y)/2}),near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<Math.max(a.r,b.r)*.9;
// Похоже ли место на датаматрикс: контраст и частая смена чёрного и белого в обоих направлениях. Штрихкоды, значки и картон отсеиваются.
function isDM(im,q,thr){const N=72,c=cut(im,q,0,1,0,1,N),p=c.getContext('2d').getImageData(0,0,N,N).data,g=new Float32Array(N*N);for(let i=0;i<N*N;i++)g[i]=p[i*4]*.3+p[i*4+1]*.6+p[i*4+2]*.1;
 const o=[...g].sort((a,b)=>a-b),lo=o[N*N*.05|0],hi=o[N*N*.95|0];if(hi-lo<30)return false;const run=(f)=>{let t=0;for(let a=6;a<N-6;a+=3){let s=0;for(let b=0;b<N;b++){const v=g[f(a,b)],m=(hi+lo)/2,e=(hi-lo)*.08;const z=v>m+e?1:v<m-e?-1:0;if(z&&z!=s){if(s)t++;s=z}}}return t/20};
 const h=run((a,b)=>a*N+b),v=run((a,b)=>b*N+a);window.DBG&&console.log('dm?',Math.round(hi-lo),h.toFixed(1),v.toFixed(1));return Math.min(h,v)>=(thr||3.2)&&Math.min(h,v)/Math.max(h,v)>.45}
async function scan(file){const z=await eng(),im=await createImageBitmap(file),k=Math.min(1,2400/Math.max(im.width,im.height)),W=Math.round(im.width*k),H2=Math.round(im.height*k),out={},bd=[];let jobs=[];
 const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),T=Math.round(Math.max(W,H2)*.32),st=Math.round(T*.34),DM=['DataMatrix'];
 // Фрагмент X,Y,w,h в масштабе s, при необходимости с поворотом и усилением контраста
 async function go(X,Y,w,h,s,o={}){while(z.size()>WN*2)await Promise.race(jobs);const an=o.rot||0,cw=Math.round(w*s),ch=Math.round(h*s);c.width=cw;c.height=ch;x.imageSmoothingQuality='high';if(o.flt&&'filter'in x)x.filter=o.flt;x.fillStyle='#999';x.fillRect(0,0,cw,ch);x.translate(cw/2,ch/2);x.rotate(an);x.translate(-cw/2,-ch/2);x.drawImage(im,X/k,Y/k,w/k,h/k,0,0,cw,ch);
  const bk=p=>{const dx=p.x-cw/2,dy=p.y-ch/2,C=Math.cos(-an),N=Math.sin(-an);return{x:(X+(dx*C-dy*N+cw/2)/s)/k,y:(Y+(dx*N+dy*C+ch/2)/s)/k}};
  const j=z.read(x.getImageData(0,0,cw,ch),{formats:o.fm||DM,tryHarder:true,textMode:'Plain',maxNumberOfSymbols:50,returnErrors:!o.fm}).then(R=>{for(const r of R){const q=['topLeft','topRight','bottomRight','bottomLeft'].map(n=>bk(r.position[n])),a=Math.hypot(q[1].x-q[0].x,q[1].y-q[0].y)*k,b=Math.hypot(q[3].x-q[0].x,q[3].y-q[0].y)*k,g=r.isValid?parse(r.text):{err:1};
   if(o.fm){if(g.box){const K=g.box.id;out[K]=out[K]||{t:r.text,a:a/4,r:g,q,bar:1}}continue}
   if(g.err){if(a>24&&b>24&&a/b>.6&&a/b<1.6)bd.push(q);continue}const K=g.box?g.box.id:g.item.key;const sq=Math.abs(Math.log(a/b))+.5*Math.abs(Math.cos(Math.atan2(q[1].y-q[0].y,q[1].x-q[0].x)-Math.atan2(q[3].y-q[0].y,q[3].x-q[0].x)));if(!out[K]||out[K].bar||sq<out[K].sq)out[K]={t:r.text,a,r:g,q,sq}}});jobs.push(j);j.then(()=>{jobs=jobs.filter(y=>y!==j)})}
 const all=async()=>{while(jobs.length)await Promise.all(jobs)},tiles=async Q=>{for(let Y=0;Y<H2-T*.4;Y+=st)for(let X=0;X<W-T*.4;X+=st)for(const s of Q)await go(X,Y,Math.min(T,W-X),Math.min(T,H2-Y),s);await all()};
 // Места, где код виден, но не прошёл контроль, кроме прочитанных в другом проходе
 const groups=()=>{const G=[];for(const q of bd){const m=mid(q);if(Object.values(out).some(p=>!p.bar&&near(m,mid(p.q))))continue;const g=G.find(g=>near(g.m,m));g?g.n++:G.push({m,q,n:1})}const V=Object.values(out),D=V.filter(p=>p.r.item).map(p=>mid(p.q).r),soft=m=>!V.length||!V.some(p=>p.r.box)&&D.some(r=>m.r/r>.7&&m.r/r<1.4);return G.filter(g=>g.n>1&&isDM(im,g.q,soft(g.m)?1.3:3.2))};
 await go(0,0,W,H2,1);await tiles(T>600?[1]:[1,2]);let G=groups();
 // Второй заход для плохих мест: другие масштабы, контраст, повороты
 for(const g of G){const r=g.m.r*k*1.5,X=Math.max(0,g.m.x*k-r),Y=Math.max(0,g.m.y*k-r),w=Math.min(2*r,W-X),h=Math.min(2*r,H2-Y),an=Math.atan2(g.q[1].y-g.q[0].y,g.q[1].x-g.q[0].x);for(const px of[110,160,230,330])for(const flt of['','contrast(1.8)','blur(1px) contrast(1.6)','contrast(2.4) brightness(.75)','contrast(2) brightness(1.3)'])for(const rot of[0,-an,-an+.14])await go(X,Y,w,h,px/(g.m.r*k*1.41),{flt,rot})}
 if(G.length){await all();G=groups()}
 const none=()=>!Object.keys(out).length;
 // Ничего не прочитано: крупнее, а этикетку короба можно взять и с линейного штрихкода, там те же данные
 if(none()||G.length&&!Object.values(out).some(p=>p.r.box)){for(const s of[1,1.5,2])for(const rot of[0,Math.PI/2,.12,-.12])await go(0,0,W,H2,s,{fm:['Code128'],rot});await all()}
 if(none()){await tiles([3]);G=groups()}
 const A=Object.values(out);if(A.some(p=>p.r.box))G=G.filter(()=>!A.some(p=>p.bar));A.bad=G.map(g=>shot(im,g.m));A.none=!A.length&&!G.length;if(A.none)A.bad.push(shot(im));
 const I=A.filter(p=>p.r.item);await Promise.all(Array.from({length:TN},async(_,n)=>{for(let i=n;i<I.length;i+=TN){const p=I[i];try{p.rd=await readPrint(im,p.q,n);pics.set(p.r.item.key,cut(im,p.q,-1.7,1.1,-1.15,1.15,120).toDataURL('image/jpeg',.8))}catch(e){console.error(e)}}}));im.close();return A}
// Порядок съёмки. Telegram при выгрузке даёт имена photo_НОМЕР_ДАТА_ВРЕМЯ: номера в каждой выгрузке начинаются с 1, поэтому сначала время, потом номер.
function order(F){const K=F.map(f=>{const n=f.name,t=n.match(/(20\d\d)[-_.]?(\d\d)[-_.]?(\d\d)[ _T-]+(\d\d)[-_.:]?(\d\d)[-_.:]?(\d\d)/),a=n.match(/^photo_(\d+)_20/i),b=n.match(/\((\d+)\)\.\w+$/);return{f,t:t?t.slice(1).join(''):'',n:a?+a[1]:b?+b[1]:0}});
 return K.sort((a,b)=>(a.t?0:1)-(b.t?0:1)||(a.t<b.t?-1:a.t>b.t?1:0)||a.n-b.n||a.f.name.localeCompare(b.f.name,'ru',{numeric:true})).map(k=>k.f)}
const hash=async f=>{try{return[...new Uint8Array(await crypto.subtle.digest('SHA-1',await f.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return f.name+f.size}},seen=new Map();
let busy=0;async function load(fl){if(busy)return;const F=order([...fl].filter(f=>f.type.startsWith('image/')||/\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name)));if(!F.length)return;busy=1;snap();const up=Date.now(),sort=document.querySelector('[name=m]:checked').value=='sort',t0=Date.now(),first=new Set(),un0=S.un.length;let nb=new Set(),ni=new Set(),n=0,dup=0,pend=false,cand=[],got=[];if(!sort){S.cur=null;sel=null}$('bar').hidden=false;$('bar').firstChild.style.width=0;
 const full=b=>inBox(b.id).length>=b.qty,unk=f=>{const b={id:'?|'+f+'|'+S.boxes.length,unk:1,g:'',batch:'?',made:'',qty:10,sn:'?',f};S.boxes.push(b);S.cur=b.id;cand=[];got=[];pend=false};
 // На фото видно несколько этикеток: выбираем ту, к которой подходят снятые следом сыры
 const settle=()=>{if(cand.length>1&&got.length){const sc=b=>got.reduce((a,i)=>a+(inRef(i,b)?100:0)+(same(b,i.g)?2:0)+(i.rd&&i.rd.b==b.batch?3:0),0),c=boxOf(S.cur),B=cand.map(boxOf).filter(b=>b&&(b===c||!S.items.some(i=>i.box==b.id))).sort((x,y)=>sc(y)-sc(x))[0];if(c&&B&&B!==c&&sc(B)>sc(c)){for(const i of got)i.box=B.id;S.cur=B.id}}cand=[];got=[]};
 for(const f of F){const left=n>4?Math.round((Date.now()-t0)/n*(F.length-n)/6e4):0;say(`Читаю фото ${n+1} из ${F.length}.`+(n?left?` Осталось примерно ${left} мин.`:'':' Первое фото может занять до минуты: загружается модуль чтения.'));
  let P=[],why='На фото не найдено ни одного кода',tip='Переснимите ближе, без бликов, чтобы датаматрикс был виден целиком.';const h=await hash(f),rep=first.has(h);first.add(h);if(rep)dup++;
  try{if(!seen.has(h))seen.set(h,await scan(f));P=[...(seen.get(h))];P.bad=seen.get(h).bad;P.none=seen.get(h).none}catch(x){console.error(x);why='Файл не открылся';tip='Нужен JPG или PNG.'}
  $('bar').firstChild.style.width=++n/F.length*100+'%';S.un=S.un.filter(u=>u.f!=f.name);const E=rep?[]:P.bad||[],note=(w,t,pic)=>{const id=f.name+'|'+Date.now()+'|'+S.un.length;S.un.push({id,f:f.name,why:w,tip:t,box:sort?null:S.cur});if(pic)shots.set(id,pic)},bads=()=>{for(const q of E)note('Код виден, но не читается','Переснимите это место ближе, без блика и смаза.',q)};
  if(!P.length){if(P.none||!P.bad){if(!rep)note(why,tip,E[0])}else bads();pend=true;draw();continue}
  const bx=P.filter(p=>p.r.box).sort((p,q)=>p.a-q.a),it=P.filter(p=>p.r.item).sort((p,q)=>p.q[0].y-q.q[0].y);
  if(sort){for(const p of bx){nb.add(p.r.box.id);add(p.t,0,f.name)}for(const p of it){ni.add(p.r.item.key);const o=S.pool.find(i=>i.key==p.r.item.key);if(!o)S.pool.push({...p.r.item,rd:p.rd,f:f.name});else if(!(o.rd&&o.rd.b&&!o.rd.u))o.rd=p.rd}bads();draw();continue}
  if(bx.length){settle();for(const p of bx){nb.add(p.r.box.id);add(p.t,0,f.name);cand.push(p.r.box.id)}pend=false}
  if(it.length){let c=boxOf(S.cur);
   // Новая загрузка важнее старой: прежнее место этих упаковок забываем
   S.items=S.items.filter(i=>i.up==up||c&&i.box==c.id||!it.some(p=>p.r.item.key==i.key));for(const i of S.items)if(c&&i.box==c.id&&it.some(p=>p.r.item.key==i.key))i.up=up;const inC=p=>c&&S.items.some(i=>i.key==p.r.item.key&&i.box==c.id);
   // Фото уже учтённых упаковок после нечитаемой этикетки: короб для них уже известен
   const known=it.every(p=>S.items.some(i=>i.key==p.r.item.key&&!boxOf(i.box).unk));
   if(!c&&known){draw();continue}
   const alien=c&&!it.some(inC)&&it.every(p=>!same(c,p.r.item.g)||p.rd&&p.rd.b&&!p.rd.u&&p.rd.b!=c.batch&&!c.unk);
   if(!c)unk(f.name);else if(!bx.length&&!it.some(inC)&&(full(c)||pend&&alien)){if(known){draw();continue}settle();unk(f.name)}
   for(const p of it){ni.add(p.r.item.key);const m=S.items.length;add(p.t,p.rd,f.name);if(S.items.length>m){S.items[m].up=up;got.push(S.items[m])}}pend=E.length>0}
  bads();draw()}
 if(!sort)settle();sel=null;
 // Открываем первый проблемный короб, чтобы результат был виден сразу
 if(!sort){const v=S.boxes.map(b=>[b,verdict(b)[0]]),b=v.find(x=>x[1]=='bad')||v.find(x=>x[1]=='warn')||v.find(x=>x[1]=='ok');if(b)S.cur=b[0].id}
 const e=sort?S.pool.filter(i=>place(i)[0]!='ok').length:S.boxes.filter(b=>verdict(b)[0]=='bad').length,nu=S.un.length,nl=S.boxes.filter(b=>b.unk).length,nq=sort?0:S.items.filter(unsure).length;$('bar').hidden=true;busy=0;
 say(`Готово, фото: ${F.length}`+(dup?` (повторных: ${dup})`:'')+`. Прочитано коробов: ${nb.size}, сыров: ${ni.size}. `+(sort?`Упаковок требуют внимания: ${e}.`:`Коробов с ошибками: ${e}.`)+(nl?` Без прочитанной этикетки: ${nl}.`:'')+(nu?` Непрочитанных мест: ${nu}.`:'')+(nq?` Сомнений в партии: ${nq}.`:''),e||nu||nq||nl?'bad':'');draw()}
$('ph').onchange=e=>{const f=[...e.target.files];e.target.value='';load(f)};const dz=$('drop');for(const v of['dragover','drop','dragleave'])dz.addEventListener(v,e=>{e.preventDefault();dz.classList.toggle('on',v=='dragover');if(v=='drop')load(e.dataTransfer.files)});
draw();
}