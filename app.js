{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const TYPES={cita:{n:'Cita',c:'var(--cita)'},cumple:{n:'Cumpleaños',c:'var(--cumple)'}};
const fmtMonth=new Intl.DateTimeFormat('es-ES',{month:'long'});
const fmtDay=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long'});
const LS='mi-agenda-v1';
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const validTime=t=>typeof t==='string'&&/^\d{2}:\d{2}$/.test(t)?t:'';
const isYearly=e=>e.type==='cumple';
function occ(e,y){const[,m,d]=e.date.split('-').map(Number);return iso(new Date(y,m-1,Math.min(d,new Date(y,m,0).getDate())))}
const happensOn=(e,k)=>isYearly(e)?occ(e,+k.slice(0,4))===k:e.date===k;
function nextDate(e,today){if(!isYearly(e))return e.date;const y=+today.slice(0,4),a=occ(e,y);return a>=today?a:occ(e,y+1)}

let items=new Map();
let view='month', cursor=new Date(), sel=iso(new Date());
cursor=new Date(cursor.getFullYear(),cursor.getMonth(),1);
let filters=new Set(), lastDeleted=null, editing=null, toastT=null, delArmed=false;

function loadLocal(){
 try{
  const a=JSON.parse(localStorage.getItem(LS)||'[]');let moved=false;
  a.forEach(e=>{if(!e||!e.id)return;if(!TYPES[e.type]){e.type='cita';e.done=false;moved=true}items.set(e.id,e)});
  if(moved)saveLocal();
 }catch(e){}
}
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify([...items.values()]))}catch(e){toast('No se pudo guardar en el móvil',false)}}
function clean(e){
 const type=TYPES[e.type]?e.type:'cita';
 const start=e.allDay?'':validTime(e.start);
 const end=start?validTime(e.end):'';
 return{
  title:String(e.title||'').trim(),type,date:e.date,start,end,
  allDay:Boolean(e.allDay)||!start,
  place:typeof e.place==='string'?e.place.trim():'',
  notes:typeof e.notes==='string'?e.notes.trim():'',
  done:type==='trabajo'?Boolean(e.done):false,
  created:typeof e.created==='number'?e.created:Date.now()
 };
}
function put(e){items.set(e.id,e);saveLocal();render();scheduleSync()}
function remove(id){items.delete(id);saveLocal();render();scheduleSync()}

const byTime=(a,b)=>(a.allDay===b.allDay?0:a.allDay?-1:1)||(a.start||'').localeCompare(b.start||'')||(a.title||'').localeCompare(b.title||'');
const onDay=d=>[...items.values()].filter(e=>happensOn(e,d)).sort(byTime);

function itemHTML(e){
 const t=TYPES[e.type]||TYPES.cita;
 const time=e.allDay||!e.start?'<div class="time ad">Todo el día</div>':'<div class="time">'+esc(e.start)+'</div>';
 const meta=[isYearly(e)?t.n+' · cada año':t.n,e.end&&!e.allDay?'hasta '+esc(e.end):'',e.place?esc(e.place):''].filter(Boolean).join(' · ');
 const chk=e.type==='trabajo'?'<button class="chk" data-done="'+esc(e.id)+'" aria-label="'+(e.done?'Marcar como pendiente':'Marcar como hecho')+'"><span>'+(e.done?'✓':'')+'</span></button>':'<span></span>';
 return '<li class="item'+(e.done?' done':'')+'">'+time+'<button class="open" style="--c:'+t.c+'" data-id="'+esc(e.id)+'"><div class="ttl">'+esc(e.title)+'</div><div class="meta">'+meta+'</div></button>'+chk+'</li>';
}

function renderMonth(){
 const y=cursor.getFullYear(),m=cursor.getMonth();
 $('title').innerHTML=esc(fmtMonth.format(cursor))+'<small>'+y+'</small>';
 const off=(new Date(y,m,1).getDay()+6)%7, dim=new Date(y,m+1,0).getDate();
 const cells=Math.ceil((off+dim)/7)*7, today=iso(new Date());
 const counts={};for(const e of items.values()){if(isYearly(e)){for(const yy of [y-1,y,y+1])(counts[occ(e,yy)]??=[]).push(e.type)}else(counts[e.date]??=[]).push(e.type)}
 let h='';
 for(let i=0;i<cells;i++){
  const d=new Date(y,m,1-off+i), k=iso(d), types=[...new Set(counts[k]||[])].filter(t=>TYPES[t]).slice(0,3);
  const cls=['day',d.getMonth()!==m?'out':'',k===today?'isToday':'',k===sel?'sel':''].join(' ');
  const n=(counts[k]||[]).length;
  h+='<button class="'+cls+'" data-day="'+k+'" aria-label="'+esc(fmtDay.format(d))+(n?', '+n+(n>1?' planes':' plan'):'')+'"'+(k===sel?' aria-pressed="true"':'')+'><span class="n">'+d.getDate()+'</span><span class="dots">'+types.map(t=>'<i style="background:'+TYPES[t].c+'"></i>').join('')+'</span></button>';
 }
 $('grid').innerHTML=h;
 $('dayTitle').textContent=sel===today?'Hoy, '+fmtDay.format(parse(sel)):cap(fmtDay.format(parse(sel)));
 const list=onDay(sel);
 $('dayList').innerHTML=list.length?list.map(itemHTML).join(''):'<li class="empty">Nada apuntado este día.</li>';
}

function renderNext(){
 $('chips').innerHTML=Object.entries(TYPES).map(([k,t])=>'<button class="chip" style="--c:'+t.c+'" data-chip="'+k+'" aria-pressed="'+filters.has(k)+'"><i></i>'+t.n+'</button>').join('');
 const qRaw=$('q').value.trim(), q=fold(qRaw), today=iso(new Date());
 let list=[...items.values()].map(e=>({e,d:nextDate(e,today)})).filter(({e,d})=>(q?true:d>=today)&&(!filters.size||filters.has(e.type))&&(!q||fold([e.title,e.place,e.notes].join(' ')).includes(q)));
 list.sort((a,b)=>a.d.localeCompare(b.d)||byTime(a.e,b.e));
 if(!list.length){
  const emptyMsg=qRaw?'No hay planes que coincidan con «'+esc(qRaw)+'».':filters.size?'No hay planes pendientes con ese filtro.':items.size?'No tienes nada pendiente a partir de hoy.':'Aún no has apuntado nada. Pulsa + para añadir tu primer plan.';
  $('nextList').innerHTML='<p class="empty">'+emptyMsg+'</p>';return;
 }
 const groups={};list.forEach(({e,d})=>(groups[d]??=[]).push(e));
 $('nextList').innerHTML=Object.entries(groups).map(([d,es])=>{
  const diff=Math.round((parse(d)-parse(today))/864e5);
  const rel=diff===0?'hoy':diff===1?'mañana':diff>1?'en '+diff+' días':'hace '+(-diff)+' días';
  return '<div class="group">'+esc(cap(fmtDay.format(parse(d))))+'<span>'+rel+'</span></div><ul class="list">'+es.map(itemHTML).join('')+'</ul>';
 }).join('');
}

function render(){
 $('vMonth').hidden=view!=='month';$('vNext').hidden=view!=='next';
 $('prev').hidden=$('next').hidden=view!=='month';
 $('tMonth').removeAttribute('aria-current');$('tNext').removeAttribute('aria-current');
 $(view==='month'?'tMonth':'tNext').setAttribute('aria-current','page');
 if(view==='month')renderMonth();else{renderNext();$('title').innerHTML='Próximos<small>'+items.size+(items.size===1?' plan guardado':' planes guardados')+'</small>'}
}

function openForm(e,date){
 editing=e||null;
 $('fTitle').textContent=e?'Editar plan':'Nuevo plan';
 $('form').type.value=e?.type||'cita';
 $('fName').value=e?.title||'';$('fDate').value=e?.date||date||sel;
 $('fAll').checked=!!e?.allDay;$('fStart').value=e?.start||'';$('fEnd').value=e?.end||'';
 $('fPlace').value=e?.place||'';$('fNotes').value=e?.notes||'';
 delArmed=false;$('fDel').textContent='Borrar';typeUI();
 $('fDel').hidden=!e;$('sayBox').hidden=!!e;$('fSay').value='';sayState('');$('fErr').textContent='';$('times').hidden=$('fAll').checked;
 $('veil').classList.add('on');if(e)setTimeout(()=>$('fName').focus(),50);else $('fSay').focus();
}
function typeUI(){
 const c=$('form').type.value==='cumple';
 $('allRow').hidden=c;$('cumpleHint').hidden=!c;
 if(c){$('fAll').checked=true;$('times').hidden=true}
}
for(const r of $('form').querySelectorAll('input[name="type"]'))r.addEventListener('change',typeUI);
function closeForm(){
 $('veil').classList.remove('on');editing=null;
 clearTimeout(sayT);clearTimeout(micT);
 if(rec){try{rec.abort()}catch(x){}rec=null;$('mic').classList.remove('on')}
}

$('form').addEventListener('submit',ev=>{
 ev.preventDefault();
 const title=$('fName').value.trim(),date=$('fDate').value,allDay=$('form').type.value==='cumple'||$('fAll').checked,start=allDay?'':$('fStart').value,end=allDay?'':$('fEnd').value;
 if(!title){$('fErr').textContent='Ponle un título al plan.';$('fName').focus();return}
 if(!date){$('fErr').textContent='Elige una fecha.';$('fDate').focus();return}
 if(end&&!start){$('fErr').textContent='Pon una hora de inicio o borra la de fin.';$('fStart').focus();return}
 if(start&&end&&end<start){$('fErr').textContent='La hora de fin es anterior a la de inicio.';$('fEnd').focus();return}
 const wasEdit=!!editing, type=$('form').type.value;
 const e={id:editing?.id||('e'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)),type,title,date,allDay:allDay||!start,start,end:start?end:'',place:$('fPlace').value.trim(),notes:$('fNotes').value.trim(),done:type==='trabajo'?!!editing?.done:false,created:editing?.created||Date.now()};
 sel=type==='cumple'?nextDate(e,iso(new Date())):date;const d=parse(sel);cursor=new Date(d.getFullYear(),d.getMonth(),1);
 closeForm();put(e);toast(type==='cumple'?'Cumpleaños guardado: se repetirá cada año':wasEdit?'Cambios guardados':'Plan guardado',false);
});
$('fDel').onclick=()=>{
 const e=editing;if(!e)return;
 if(isYearly(e)&&!delArmed){delArmed=true;$('fDel').textContent='¿Borrarlo de todos los años? Toca otra vez';return}
 closeForm();lastDeleted=e;remove(e.id);toast(isYearly(e)?'Cumpleaños borrado':'Plan borrado',true);
};
$('fCancel').onclick=closeForm;
$('fClose').onclick=closeForm;
$('veil').addEventListener('click',ev=>{if(ev.target===$('veil'))closeForm()});
$('fAll').onchange=()=>{$('times').hidden=$('fAll').checked};

function toast(msg,undo){clearTimeout(toastT);$('toastMsg').textContent=msg;$('undo').hidden=!undo;$('toast').classList.add('on');toastT=setTimeout(()=>$('toast').classList.remove('on'),undo?6000:2200)}
$('undo').onclick=()=>{if(lastDeleted){put(lastDeleted);lastDeleted=null}$('toast').classList.remove('on')};

document.addEventListener('click',ev=>{
 const t=ev.target.closest('[data-day],[data-id],[data-done],[data-new],[data-chip]');if(!t)return;
 if(t.dataset.day){sel=t.dataset.day;const d=parse(sel);if(d.getMonth()!==cursor.getMonth())cursor=new Date(d.getFullYear(),d.getMonth(),1);render()}
 else if(t.dataset.id)openForm(items.get(t.dataset.id));
 else if(t.dataset.done){const e=items.get(t.dataset.done);if(e)put({...e,done:!e.done})}
 else if(t.dataset.new)openForm(null,t.dataset.new);
 else if(t.dataset.chip){const k=t.dataset.chip;filters.has(k)?filters.delete(k):filters.add(k);renderNext()}
});
const shift=n=>{cursor=new Date(cursor.getFullYear(),cursor.getMonth()+n,1);view='month';render()};
$('prev').onclick=()=>shift(-1);$('next').onclick=()=>shift(1);
$('goToday').onclick=()=>{const n=new Date();sel=iso(n);cursor=new Date(n.getFullYear(),n.getMonth(),1);view='month';render()};
$('tMonth').onclick=()=>{view='month';render()};$('tNext').onclick=()=>{view='next';render()};
$('add').onclick=()=>openForm(null,sel);
$('q').addEventListener('input',renderNext);
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&$('veil').classList.contains('on')){closeForm();return}
 if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)||$('veil').classList.contains('on'))return;
 if(view==='month'&&ev.key==='ArrowLeft')shift(-1);if(view==='month'&&ev.key==='ArrowRight')shift(1);
});
let sx=null;$('grid').addEventListener('touchstart',e=>{sx=e.touches[0].clientX},{passive:true});
$('grid').addEventListener('touchend',e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>60)shift(dx<0?1:-1)});

$('exp').onclick=()=>{
 const blob=new Blob([JSON.stringify({app:'mi-agenda',v:1,items:[...items.values()]},null,1)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='mi-agenda-'+iso(new Date())+'.json';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};
$('imp').onchange=async ev=>{
 const f=ev.target.files[0];ev.target.value='';if(!f)return;
 try{
  const data=JSON.parse(await f.text());const list=Array.isArray(data)?data:data.items;
  if(!Array.isArray(list))throw 0;
  let n=0;for(const e of list){if(e&&typeof e.id==='string'&&typeof e.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&typeof e.title==='string'){items.set(e.id,{...clean(e),id:e.id,type:TYPES[e.type]?e.type:'cita'});n++}}
  saveLocal();render();scheduleSync();toast(n+(n===1?' plan recuperado':' planes recuperados'),false);
 }catch(err){toast('Ese archivo no es una copia de Mi agenda',false)}
};

const PUSH='https://mi-agenda-avisos.diegomilesvs.workers.dev';
const VAPID='BOW9_016vZnaDD6MihtGvDJsLxOcTDynTPp8sfYd5smQh1iFaH1OPLx4gz3LtZHY2g85dkgoQUVLP8lSta44rHw';
const keyBytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
function reminders(){
 const now=Date.now(),out=[];
 for(const e of items.values()){
  if(e.done||!e.date)continue;
  const st=validTime(e.start),allDay=e.allDay||!st,place=e.place?' · '+e.place:'',yearly=isYearly(e);
  const Y=new Date().getFullYear();
  const dates=yearly?[[occ(e,Y),'-'+Y],[occ(e,Y+1),'-'+(Y+1)]]:[[e.date,'']];
  for(const [ds,suf] of dates){
   const day=parse(ds);
   const before=new Date(day);before.setDate(before.getDate()-1);
   const soon=new Date(day);
   if(allDay){before.setHours(9,0,0,0);soon.setHours(9,0,0,0)}
   else{const[h,m]=st.split(':').map(Number);before.setHours(h,m,0,0);soon.setHours(h,m,0,0);soon.setTime(soon.getTime()-3600000)}
   const add=(id,at,body)=>{if(at.getTime()>now)out.push({id,at:at.getTime(),title:e.title,body:body+place})};
   add(e.id+suf,before,yearly?'Mañana es el cumpleaños':allDay?'Mañana, todo el día':'Mañana a las '+st);
   add(e.id+suf+'-1h',soon,yearly?'Hoy es el cumpleaños':allDay?'Hoy, todo el día':'Dentro de 1 hora, a las '+st);
  }
 }
 return out;
}
const canPush=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function getSub(){if(!canPush())return null;const reg=await navigator.serviceWorker.ready;return reg.pushManager.getSubscription()}
function pushUI(state){
 const box=$('pushBox'),msg=$('pushMsg'),btn=$('pushBtn');
 const M={off:['Activa los avisos y te recordaré cada plan el día antes y 1 hora antes.','Activar avisos'],
  unsupported:['Para recibir avisos, abre Mi agenda desde su icono en la pantalla de inicio.',''],
  denied:['Las notificaciones están bloqueadas. Actívalas en Ajustes › Notificaciones › Mi agenda y vuelve a abrir la app.',''],
  err:['No se pudieron programar los avisos. Revisa tu conexión.','Reintentar']};
 if(state==='on'||state==='offline'){box.hidden=true;$('status').textContent=state==='on'?'Avisos activados: te aviso de cada plan el día antes y 1 hora antes.':'Sin conexión: los avisos se actualizarán cuando vuelva internet.';return}
 box.hidden=false;msg.textContent=M[state][0];btn.textContent=M[state][1];btn.hidden=!M[state][1];
}
let syncT=null;
function scheduleSync(){clearTimeout(syncT);syncT=setTimeout(syncNow,800)}
async function syncNow(){
 try{
  const sub=await getSub();if(!sub)return false;
  const r=await fetch(PUSH+'/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sub:sub.toJSON(),reminders:reminders()})});
  pushUI(r.ok?'on':'err');return r.ok;
 }catch(err){pushUI(navigator.onLine?'err':'offline');return false}
}
async function enablePush(){
 if(!canPush()){pushUI('unsupported');return}
 try{
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){pushUI(perm==='denied'?'denied':'off');return}
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(VAPID)});
  if(await syncNow()){toast('Avisos activados',false);fetch(PUSH+'/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})}).catch(()=>{})}
 }catch(err){pushUI('err')}
}
$('pushBtn').onclick=async()=>{
 if($('pushBtn').textContent==='Reintentar'){
  const sub=await getSub();
  if(sub){syncNow();return}
 }
 enablePush();
};
window.addEventListener('online',scheduleSync);
async function initPush(){
 if(!canPush()){pushUI('unsupported');return}
 if(Notification.permission==='denied'){pushUI('denied');return}
 const sub=Notification.permission==='granted'?await getSub():null;
 if(sub)syncNow();else pushUI('off');
}

function sayState(t){$('sayHint').textContent=t||'Toca el micrófono y di el plan, por ejemplo: «Dentista el martes a las 5 de la tarde en la calle Mayor».'}
function applySaid(text){
 const p=window.parsePlan?window.parsePlan(text):null;if(!p)return;
 $('fName').value=p.title||'';
 if(p.date)$('fDate').value=p.date;
 $('form').type.value=TYPES[p.type]?p.type:'cita';
 if(p.start&&p.type!=='cumple'){$('fAll').checked=false;$('fStart').value=p.start;$('fEnd').value=p.end||''}
 else{$('fAll').checked=true;$('fStart').value='';$('fEnd').value=''}
 $('times').hidden=$('fAll').checked;typeUI();
 $('fPlace').value=p.place||'';
 const d=$('fDate').value;
 const bits=[p.title,d?fmtDay.format(parse(d)):'',p.start?'a las '+p.start:'todo el día'].filter(Boolean).join(', ');
 sayState(p.title?'Entendido: '+bits+'. Revísalo y pulsa Guardar.':'No he pillado el título; escríbelo abajo.');
}
let sayT=null, micT=null;
$('fSay').addEventListener('input',()=>{clearTimeout(sayT);sayT=setTimeout(()=>{const v=$('fSay').value.trim();if(v)applySaid(v)},700)});
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let rec=null;
function keyboardMic(msg){$('fSay').focus();sayState(msg||'Ahora toca el micrófono del teclado (abajo, junto a la barra espaciadora) y di el plan. Si no lo ves, actívalo en Ajustes › General › Teclado › Activar Dictado.')}
$('mic').onclick=()=>{
 if(rec){rec.stop();return}
 if(!SR||isIOS){keyboardMic();return}
 try{
  rec=new SR();rec.lang='es-ES';rec.interimResults=true;rec.continuous=false;
  rec.onresult=ev=>{let t='';for(const r of ev.results)t+=r[0].transcript;$('fSay').value=t;if(ev.results[ev.results.length-1].isFinal)applySaid(t)};
  rec.onerror=ev=>{clearTimeout(micT);if(ev.error==='not-allowed'||ev.error==='service-not-allowed')keyboardMic('No tengo permiso para el micrófono. Usa el micrófono del teclado.');else if(ev.error==='no-speech')sayState('No te he oído. Toca el micrófono e inténtalo otra vez.')};
  rec.onend=()=>{clearTimeout(micT);rec=null;$('mic').classList.remove('on')};
  rec.start();$('mic').classList.add('on');sayState('Te escucho… di el plan y espera un segundo.');
  clearTimeout(micT);
  micT=setTimeout(()=>{if(rec&&!$('fSay').value.trim()){try{rec.abort()}catch(x){}rec=null;$('mic').classList.remove('on');sayState('No he podido oírte con este micrófono. Toca el cuadro y usa el micrófono del teclado.')}},8000);
 }catch(err){clearTimeout(micT);rec=null;keyboardMic()}
};

if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
loadLocal();render();initPush();
}
