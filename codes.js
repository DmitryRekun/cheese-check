// Разбор одного кода GS1 DataMatrix: короб (партия, место, количество) или сыр (серийный номер)
const Codes=(()=>{
const nz=s=>String(s).replace(/^0+(?=.)/,'');
const FIX={'01':14,'11':6,'12':6,'13':6,'15':6,'17':6},VAR=['10','21','37','91','92','93'];
const cdOk=g=>(10-[...g.slice(0,13)].reduce((a,d,i)=>a+d*(i%2?1:3),0)%10)%10==+g[13];
function gs1(t){const r={};let i=0;while(i<t.length){if(t[i]=='\x1d'){i++;continue}const a=t.substr(i,2);i+=2;if(FIX[a]){r[a]=t.substr(i,FIX[a]);if(!/^\d+$/.test(r[a])||r[a].length<FIX[a])return null;i+=FIX[a]}else if(VAR.includes(a)){let e=t.indexOf('\x1d',i);if(e<0)e=t.length;r[a]=t.slice(i,e);i=e}else return null}return r}
function parse(raw){let t=raw.trim().replace(/^\](d2|C1|Q3)/,'').replace(/[\s␝]+/g,'\x1d').replace(/^\x1d/,'');
 if(/[а-яё]/i.test(t))return{err:'Сканер печатает русскими буквами. Переключите раскладку на английскую и повторите.'};
 t=t.replace(/<GS>|\{GS\}|\[GS\]|\(GS\)|\^\]/gi,'\x1d');if(/^\(01\)/.test(t)){const p=t.replace(/\x1d/g,'').split(/\((\d\d)\)/).slice(1);t='';for(let i=0;i<p.length;i+=2)t+=p[i]+p[i+1]+(FIX[p[i]]||i+2>=p.length?'':'\x1d')}
 let r=gs1(t),m=!(r&&r['10']&&r['37']&&r['21'])&&t.replace(/\x1d/g,'').match(/^01(\d{14})11(\d{6})10(\d{4})37(\d{4})21(\d{5})$/);
 if(m)r={'01':m[1],'11':m[2],'10':m[3],'37':m[4],'21':m[5]};
 else if(!t.includes('\x1d')&&(m=t.match(/^01(\d{14})21(.{8}|.{6})93(.{4})$/)))r={'01':m[1],'21':m[2],'93':m[3]};
 if(r&&(r['10']||r['11']||r['37'])&&!(r['10']&&r['37']&&r['21'])||r&&!r['10']&&!r['93']&&r['21']&&![6,8,13].includes(r['21'].length))return{err:'Код считан не полностью. Отсканируйте ещё раз.'};
 if(!r||!r['01']||!r['21'])return{err:'Код не распознан: нужен DataMatrix короба или сыра.'};
 if(!cdOk(r['01']))return{err:'Код считан с ошибкой: не сходится контрольная цифра GTIN. Отсканируйте ещё раз.'};
 if(r['10']&&r['37'])return{box:{raw:t,id:[r['01'],nz(r['10']),nz(r['21'])].join('|'),g:r['01'],batch:nz(r['10']),made:r['11']||'',qty:+r['37'],sn:nz(r['21'])}};
 return{item:{raw:t,key:r['01']+r['21'],g:r['01'],s:r['21'],ct:r['93']||'',p:0}}}
return{parse,cdOk,nz}})();
if(typeof module!='undefined')module.exports=Codes;
