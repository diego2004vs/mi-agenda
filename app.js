{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const TYPES={cita:{n:'Cita',c:'var(--cita)'},quedada:{n:'Quedada',c:'var(--qued)'},trabajo:{n:'Trabajo',c:'var(--trab)'}};
const fmtMonth=new Intl.DateTimeFormat('es-ES',{month:'long'});
const fmtDay=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long'});
const LS='mi-agenda-v1';
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

let items=new Map();
let view='month', cursor=new Date(), sel=iso(new Date());
cursor=new Date(cursor.getFullYear(),cursor.getMonth(),1);
let filters=new Set(), lastDeleted=null, editing=null, toastT=null;

function loadLocal(){try{const a=JSON.parse(localStorage.getItem(LS)||'[]');a.forEach(e=>e&&e.id&&items.set(e.id,e))}catch(e){}}
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify([...items.values()]))}catch(e){toast('No se pudo guardar en el móvil',false)}}
function clean(e){const o={};for(const k of['title','type','date','start','end','allDay','place','notes','done','created'])o[k]=e[k];return o}
function put(e){items.set(e.id,e);saveLocal();render()}
function remove(id){items.delete(id);saveLocal();render()}

const byTime=(a,b)=>(a.allDay===b.allDay?0:a.allDay?-1:1)||(a.start||'').localeCompare(b.start||'')||(a.title||'').localeCompare(b.title||'');
const onDay=d=>[...items.values()].filter(e=>e.date===d).sort(byTime);

function itemHTML(e){
 const t=TYPES[e.type]||TYPES.cita;
 const time=e.allDay||!e.start?'<div class="time ad">Todo el día</div>':'<div class="time">'+esc(e.start)+'</div>';
 const meta=[t.n,e.end&&!e.allDay?'hasta '+esc(e.end):'',e.place?esc(e.place):''].filter(Boolean).join(' · ');
 const chk=e.type==='trabajo'?'<button class="chk" data-done="'+esc(e.id)+'" aria-label="'+(e.done?'Marcar como pendiente':'Marcar como hecho')+'"><span>'+(e.done?'✓':'')+'</span></button>':'<span></span>';
 return '<li class="item'+(e.done?' done':'')+'">'+time+'<button class="open" style="--c:'+t.c+'" data-id="'+esc(e.id)+'"><div class="ttl">'+esc(e.title)+'</div><div class="meta">'+meta+'</div></button>'+chk+'</li>';
}

function renderMonth(){
 const y=cursor.getFullYear(),m=cursor.getMonth();
 $('title').innerHTML=esc(fmtMonth.format(cursor))+'<small>'+y+'</small>';
 const off=(new Date(y,m,1).getDay()+6)%7, dim=new Date(y,m+1,0).getDate();
 const cells=Math.ceil((off+dim)/7)*7, today=iso(new Date());
 const counts={};for(const e of items.values()){(counts[e.date]??=[]).push(e.type)}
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
 $('dayList').innerHTML=list.length?list.map(itemHTML).join(''):'<li class="empty">Nada apuntado este día.<button class="ghost" data-new="'+sel+'">Añadir un plan</button></li>';
}

function renderNext(){
 $('chips').innerHTML=Object.entries(TYPES).map(([k,t])=>'<button class="chip" style="--c:'+t.c+'" data-chip="'+k+'" aria-pressed="'+filters.has(k)+'"><i></i>'+t.n+'</button>').join('');
 const q=$('q').value.trim().toLowerCase(), today=iso(new Date());
 let list=[...items.values()].filter(e=>(q?true:e.date>=today)&&(!filters.size||filters.has(e.type))&&(!q||[e.title,e.place,e.notes].join(' ').toLowerCase().includes(q)));
 list.sort((a,b)=>a.date.localeCompare(b.date)||byTime(a,b));
 if(!list.length){$('nextList').innerHTML='<p class="empty">'+(q?'No hay planes que coincidan con «'+esc(q)+'».':items.size?'No tienes nada pendiente a partir de hoy.':'Aún no has apuntado nada. Pulsa + para añadir tu primer plan.')+'</p>';return}
 const groups={};list.forEach(e=>(groups[e.date]??=[]).push(e));
 $('nextList').innerHTML=Object.entries(groups).map(([d,es])=>{
  const diff=Math.round((parse(d)-parse(today))/864e5);
  const rel=diff===0?'hoy':diff===1?'mañana':diff>1?'en '+diff+' días':'hace '+(-diff)+' días';
  return '<div class="group">'+esc(cap(fmtDay.format(parse(d))))+'<span>'+rel+'</span></div><ul class="list">'+es.map(itemHTML).join('')+'</ul>';
 }).join('');
}

function render(){
 $('vMonth').hidden=view!=='month';$('vNext').hidden=view!=='next';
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
 $('fDel').hidden=!e;$('fCal').hidden=!e;$('fCalHint').hidden=!e;$('fErr').textContent='';$('times').hidden=$('fAll').checked;
 $('veil').classList.add('on');setTimeout(()=>$('fName').focus(),50);
}
function closeForm(){$('veil').classList.remove('on');editing=null}

$('form').addEventListener('submit',ev=>{
 ev.preventDefault();
 const title=$('fName').value.trim(),date=$('fDate').value,allDay=$('fAll').checked,start=allDay?'':$('fStart').value,end=allDay?'':$('fEnd').value;
 if(!title){$('fErr').textContent='Ponle un título al plan.';$('fName').focus();return}
 if(!date){$('fErr').textContent='Elige una fecha.';$('fDate').focus();return}
 if(start&&end&&end<start){$('fErr').textContent='La hora de fin es anterior a la de inicio.';$('fEnd').focus();return}
 const wasEdit=!!editing;
 const e={id:editing?.id||('e'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)),type:$('form').type.value,title,date,allDay:allDay||!start,start,end:start?end:'',place:$('fPlace').value.trim(),notes:$('fNotes').value.trim(),done:!!editing?.done,created:editing?.created||Date.now()};
 sel=date;const d=parse(date);cursor=new Date(d.getFullYear(),d.getMonth(),1);
 closeForm();put(e);toast(wasEdit?'Cambios guardados':'Plan guardado',false,e);
});
$('fDel').onclick=()=>{const e=editing;if(!e)return;closeForm();lastDeleted=e;remove(e.id);toast('Plan borrado',true)};
$('fCancel').onclick=closeForm;
$('fCal').onclick=()=>{if(editing)addToCalendar(editing)};
$('veil').addEventListener('click',ev=>{if(ev.target===$('veil'))closeForm()});
$('fAll').onchange=()=>{$('times').hidden=$('fAll').checked};

let toastCal=null;
function toast(msg,undo,calEv){clearTimeout(toastT);$('toastMsg').textContent=msg;$('undo').hidden=!undo;toastCal=calEv||null;$('tCal').hidden=!calEv;$('toast').classList.add('on');toastT=setTimeout(()=>$('toast').classList.remove('on'),undo||calEv?7000:2200)}
$('tCal').onclick=()=>{if(toastCal)addToCalendar(toastCal);$('toast').classList.remove('on')};

const icsEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const icsDate=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
const icsDT=d=>icsDate(d)+'T'+pad(d.getHours())+pad(d.getMinutes())+'00';
function buildICS(e){
 const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mi agenda//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT','UID:'+e.id+'@mi-agenda','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'];
 const day=parse(e.date);
 if(e.allDay||!e.start){
  const next=new Date(day);next.setDate(next.getDate()+1);
  L.push('DTSTART;VALUE=DATE:'+icsDate(day),'DTEND;VALUE=DATE:'+icsDate(next));
 }else{
  const [h,m]=e.start.split(':').map(Number);const s=new Date(day);s.setHours(h,m,0,0);
  let en;if(e.end){const [h2,m2]=e.end.split(':').map(Number);en=new Date(day);en.setHours(h2,m2,0,0)}
  if(!en||en<=s){en=new Date(s.getTime()+3600000)}
  L.push('DTSTART:'+icsDT(s),'DTEND:'+icsDT(en));
 }
 L.push('SUMMARY:'+icsEsc(e.title));
 if(e.place)L.push('LOCATION:'+icsEsc(e.place));
 if(e.notes)L.push('DESCRIPTION:'+icsEsc(e.notes));
 L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc('Mañana: '+e.title),'TRIGGER:'+(e.allDay||!e.start?'-PT15H':'-P1D'),'END:VALARM','END:VEVENT','END:VCALENDAR');
 return L.join('\r\n')+'\r\n';
}
function addToCalendar(e){
 const blob=new Blob([buildICS(e)],{type:'text/calendar;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=(e.title||'plan').replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,40)+'.ics';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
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
  saveLocal();render();toast(n+(n===1?' plan recuperado':' planes recuperados'),false);
 }catch(err){toast('Ese archivo no es una copia de Mi agenda',false)}
};

loadLocal();render();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
