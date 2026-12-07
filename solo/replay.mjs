import {offerWording, offerFields} from '../offer-wording.mjs?v=2'
import {renderEnding,victoryDuration} from './ending.mjs?v=2'
const el=id=>document.getElementById(id)
const roles=['admin','boy','worker','driver','guard']
let atlas,symbols,modern=false
const frame=el('atlas')
frame.addEventListener('load',()=>{
 atlas=frame.contentWindow.replayAtlas
 if(!atlas)return
 symbols=atlas.L.layerGroup().addTo(atlas.map)
 if(data){lastPaint='';draw()}
})
frame.src='geo.html?embed=1&replay=1&v=3'
el('layer').onclick=()=>{
 if(!atlas)return
 modern=!modern;atlas.layerMode(modern);el('layer').textContent=modern?'1994 簡圖':'今日街圖'
}
el('panel').onclick=()=>{
 const hidden=el('desk').classList.toggle('map-only')
 el('details').hidden=hidden
 el('panel').setAttribute('aria-expanded',String(!hidden))
 el('panel').textContent=hidden?'展開記錄':'收起記錄'
}
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'})
const pad=n=>String(n).padStart(2,'0')
function elapsed(ms){let s=Math.max(0,Math.floor(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':')}
function lastAt(arr,t){let lo=0,hi=arr.length;while(lo<hi){const mid=(lo+hi)>>>1;if(arr[mid].t<=t)lo=mid+1;else hi=mid}return lo-1}
let reveals=[],data,views,events,screens,position=0,playing=false,wall=0,lastPaint='',lastLog='',loadID=0,animation=0,isSolo=false
const role=()=>el('role').value
const validPoint=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Math.abs(p[0])<=90&&Number.isFinite(p[1])&&Math.abs(p[1])<=180
function note(text){el('status').textContent=text}
function stop(){cancelAnimationFrame(animation);playing=false;el('play').textContent='播放'}
// Reconstruct the drop-off beat from committed actions in older archives.
function dropOffs(record){
 const result=[]
 let contracted=false,deliveredAt=null,lastFix=null,fixTime=-Infinity
 for(const f of record.frames){
  const lines=(f.events||[]).filter(e=>!e.screen).map(e=>offerWording(e.text))
  if(lines.includes('三人同車入關，守約庇護生效')||f.views?.driver?.task==='送男孩到福田口岸交付區')contracted=true
  const drop=lines.some(line=>/^(?:男孩選擇「(?:離開出租車|確認下車|exit)」|男孩 · (?:離開出租車|確認下車))$/.test(line))
  const betrayal=contracted&&lines.some(line=>['司機選擇「收下 50 元，透露男孩在車上」','司機選擇「bribe」','司機 · 收下 50 元，透露男孩在車上'].includes(line))
  const delivered=lines.includes('男孩抵達交付區，停止追捕')&&(contracted||/守約送達/.test(f.views?.driver?.task||''))
  for(const [role,view] of Object.entries(f.views||{})){
   if(!['admin','boy','guard'].includes(role))continue
   const actor=view.actors?.find(a=>role==='boy'?a.own:role==='guard'?!a.own&&a.color==='#202020':String(a.label).split(' · ').pop()==='男孩')
   if(!actor||!validPoint(actor.p))continue
   const measured=Number.isFinite(actor.time)?actor.time:f.t
   if(measured>=fixTime){fixTime=measured;lastFix=actor.p}
  }
  if(delivered&&deliveredAt===null)deliveredAt=f.t
  if(drop||betrayal||delivered)contracted=false
  if(!lastFix)continue
  if(deliveredAt!==null){
   const prev=result.at(-1)
   if(!prev?.persistent||prev.p[0]!==lastFix[0]||prev.p[1]!==lastFix[1])result.push({t:f.t,p:lastFix,persistent:true})
  }else if(drop||betrayal)result.push({t:f.t,p:lastFix})

 }
 return result
}
function load(record){
 if(record?.format!=='second-line-replay-v1'||!Array.isArray(record.frames)||!Number.isFinite(record.archive?.start)||!Number.isFinite(record.archive?.end)||record.archive.end<record.archive.start)throw Error('回放檔格式或時間無效')
 const projected={},logged={},seen={}
 for(const r of roles){projected[r]=[];logged[r]=[];seen[r]=[]}
 let prior=-Infinity
 for(const frame of record.frames){
  if(!Number.isFinite(frame.t)||frame.t<prior)throw Error('回放時間順序無效')
  prior=frame.t
  for(const r of roles){const v=frame.views?.[r];if(v)projected[r].push({t:frame.t,v})}
  for(const e of frame.events||[]){
   if(e.screen&&roles.includes(e.screenRole)&&Number.isFinite(e.shownAt))seen[e.screenRole].push({t:e.shownAt,screen:e.screen})
  }
  for(const e of frame.events||[])if(typeof e?.text==='string'&&Array.isArray(e.roles))for(const r of roles)if(e.roles.includes(r))logged[r].push({t:e.screen&&Number.isFinite(e.shownAt)?e.shownAt:frame.t,text:offerWording(e.text)})
 }
 for(const r of roles){seen[r].sort((a,b)=>a.t-b.t);logged[r].sort((a,b)=>a.t-b.t)}
 screens=seen;stop();isSolo=record.archive.mode==='solo'||(record.archive.players||[]).some(p=>typeof p==='string');reveals=isSolo?[]:dropOffs(record);views=projected;events=logged;data=record;position=record.archive.start;el('role').value='admin'
 el('title').textContent=offerWording(record.archive.title)||'本局回放';el('seek').max=record.archive.end-record.archive.start
 for(const id of ['download','role','seek','play','locate','jump'])el(id).disabled=false
 switchRole();atlas?.overview();note('')
}
function optionsFor(v){return (Array.isArray(v?.actions)?v.actions:[]).map(a=>Array.isArray(a)?a[1]:a.title).filter(x=>typeof x==='string')}
function showView(v,reveal){
 if(symbols){
  const {L}=atlas
  symbols.clearLayers()
  const entries=new Map()
  const titles={boy:'男孩',worker:'工人',driver:'出租車司機',guard:'聯防隊員'}
  for(const a of v?.actors||[]){
   if(!validPoint(a.p)||reveal?.persistent&&!a.own&&a.color==='#202020')continue
   const stale=!isSolo&&Number.isFinite(a.time)&&position-a.time>20000
   if(stale&&role()==='guard'&&!a.own)continue
   const oldSoloColors={'#222624':'#202020','#227149':'#197847','#ab4438':'#ae3532','#284b79':'#244877'}
   const color=oldSoloColors[a.color]||(/^#[0-9a-f]{3,8}$/i.test(a.color)?a.color:'#687c6a')
   const suffix=String(a.label||'').split(' · ').pop()
   const label=a.own?titles[role()]:({男孩:'男孩',工人:'工人',司機:'出租車司機',出租車司機:'出租車司機',聯防:'聯防隊員',聯防隊員:'聯防隊員'})[suffix]
   const text=(label||'可見定位')+(stale?'（定位逾時）':'')
   const key=color+'|'+text
   entries.set(key,{color,text})
   L.circleMarker(a.p,{radius:a.own?8:6,weight:2,color:a.own?'#fff':color,fillColor:color,fillOpacity:stale?.35:.95,dashArray:stale?'3 2':null,interactive:false}).addTo(symbols)
  }
  if(reveal){
   const observed=v?.actors?.find(a=>!a.own&&a.color==='#202020'&&validPoint(a.p)&&(isSolo||!Number.isFinite(a.time)||position-a.time<=20000))
   // Draw last so the taxi marker cannot cover the black point at the same GPS fix.
   L.circleMarker(reveal.persistent?reveal.p:observed?.p||reveal.p,{radius:6,weight:2,color:'#fff',fillColor:'#202020',fillOpacity:1,interactive:false}).addTo(symbols)
   entries.set('#202020|可見定位',{color:'#202020',text:'可見定位'})
  }
  el('legend').replaceChildren(...Array.from(entries.values(),({color,text})=>{
   const span=document.createElement('span'),dot=document.createElement('i')
   dot.style.backgroundColor=color;span.append(dot,text);return span
  }))
  for(const dest of v?.targets||[]){if(!Array.isArray(dest)||!validPoint(dest[0]))continue
   const tag=document.createElement('span');tag.textContent=dest[1]
   L.circle(dest[0],{radius:45,color:'#555',weight:1,fillOpacity:.04,interactive:false}).addTo(symbols)
   L.marker(dest[0],{icon:L.divIcon({className:'sq',iconSize:[8,8]}),interactive:false}).addTo(symbols).bindTooltip(tag,{permanent:true,direction:'top'})
  }
 }
 el('task').textContent=offerWording(v?.task)||'此刻沒有已記錄的提示'
 el('info').textContent=Array.isArray(v?.info)?offerWording(v.info.join(' · ')):''
 el('options').replaceChildren(...optionsFor(v).map(x=>{const li=document.createElement('li');li.textContent=offerWording(x);return li}))
}
function sessionClock(t){
 const start=data.archive.gameStart??data.archive.start
 return (t<start?'−':'')+elapsed(Math.abs(t-start))
}
function draw(){
 const r=role(),idx=lastAt(views[r],position),v=views[r][idx]?.v
 const stale=(v?.actors||[]).map(a=>Number.isFinite(a.time)&&position-a.time>20000).join(',')
 const si=lastAt(screens[r],position),item=isSolo&&v?.screen?{t:views[r][idx].t,screen:v.screen}:screens[r][si],screen=offerFields(item?.screen)
 const beat=r==='guard'?reveals[lastAt(reveals,position)]:null
 const reveal=beat&&(beat.persistent||position-beat.t<5000)?beat:null
 const projectedEnding = v?.settlement && (isSolo || r === 'admin');
 const soloVictory = isSolo && Number.isFinite(v?.victoryAt) &&
  position - v.victoryAt < victoryDuration && position < data.archive.end;
 const kind = screen?.ending || (projectedEnding ? (soloVictory ? 'victory' : 'settlement') : '');
 const sig=r+':'+idx+':'+stale+':'+si+':'+(reveal?.t??'')+':'+kind
 if(sig!==lastPaint){
  showView(v,reveal);lastPaint=sig
  const ending=el('replay-ending');
  if (ending) {
   ending.hidden=!(kind==='victory'||kind==='settlement'&&v?.settlement);
   if(!ending.hidden){ending.dataset.ending=kind;renderEnding(ending,offerFields(v?.settlement),kind)}
  }
  el('screen-label').textContent=screen?'當時顯示的畫面':'當時的提示'
  if(screen){
   el('task').textContent=screen.title;el('info').textContent=r==='boy'&&screen.ending==='settlement'
    ?screen.body.replace(/^抵港用時[^\S\n]*\n[^\S\n]*\d+:\d{2}:\d{2}[^\S\n]*(?:\n|$)/gm,'')
    :screen.body
   el('options').replaceChildren(...(screen.buttons||[]).map(label=>{const li=document.createElement('li');li.textContent=label;return li}))
  }else if(r!=='admin'&&screens[r].length){el('task').textContent='尚未收到玩家畫面記錄';el('info').textContent='';el('options').replaceChildren()}
 }
 let shownClock=screen?.clock||''
 if(screen?.running&&/^\d+:\d{2}$/.test(shownClock)){
  const [m,s]=shownClock.split(':').map(Number),left=Math.max(0,m*60+s-Math.floor((position-item.t)/1000))
  shownClock=Math.floor(left/60)+':'+pad(left%60)
 }
 if(screen&&screen.running){
  const delta=Math.max(0,Math.floor((position-item.t)/1000))
  const text=screen.body.replace(/(庇護中 )(\d+):(\d{2})/,(_,prefix,m,s)=>{
   const left=Math.max(0,Number(m)*60+Number(s)-delta);return prefix+Math.floor(left/60)+':'+pad(left%60)
  }).replace(/上次定位 (\d+) 秒前/,(_,age)=>'上次定位 '+(Number(age)+delta)+' 秒前')
  if(el('info').textContent!==text)el('info').textContent=text
 }
 el('screen-clock').textContent=shownClock
 const n=lastAt(events[r],position)
 if(lastLog!==r+':'+n){el('log').replaceChildren()
  for(let i=n;i>=0&&i>n-8;i--){const e=events[r][i],btn=document.createElement('button'),stamp=document.createElement('time');stamp.textContent=sessionClock(e.t);btn.append(stamp,document.createTextNode(e.text));btn.onclick=()=>seek(e.t);el('log').append(btn)}
  if(n<0)el('log').textContent='尚無事件';lastLog=r+':'+n}
 el('elapsed').textContent=sessionClock(position);el('hk').textContent=clock.format(position);el('seek').value=position-data.archive.start
}
function seek(t){position=Math.max(data.archive.start,Math.min(data.archive.end,t));wall=performance.now();draw()}
function switchRole(){const list=events[role()];const menu=document.createDocumentFragment();menu.append(new Option('跳至事件…',''));list.forEach((e,i)=>menu.append(new Option(sessionClock(e.t)+'　'+e.text,i)));el('jump').replaceChildren(menu);lastPaint=lastLog='';draw()}
function step(now){if(!playing)return;position=Math.min(data.archive.end,position+(now-wall)*parseFloat(el('speed').value));wall=now;draw();if(position>=data.archive.end)stop();else animation=requestAnimationFrame(step)}
el('role').onchange=switchRole
el('jump').onchange=()=>{if(el('jump').value!=='')seek(events[role()][Number(el('jump').value)].t);el('jump').value=''}
el('seek').oninput=()=>seek(data.archive.start+Number(el('seek').value))
el('play').onclick=()=>{if(playing){stop();return}if(position===data.archive.end)seek(data.archive.start);playing=true;wall=performance.now();el('play').textContent='暫停';animation=requestAnimationFrame(step)}
el('locate').onclick=()=>{if(!atlas)return;const points=symbols.getLayers().map(l=>l.getLatLng());if(points.length)atlas.map.fitBounds(atlas.L.latLngBounds(points),{padding:[35,35],maxZoom:17});else atlas.overview()}
el('download').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({...data,frames:data.frames.map(frame=>({...frame,views:offerFields(frame.views),events:offerFields(frame.events)}))})],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='二線關-'+(data.archive.code||'回放')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
el('file').onchange=async e=>{const file=e.target.files[0],n=++loadID;if(!file)return;try{const parsed=JSON.parse(await file.text());if(n===loadID)load(parsed)}catch(err){note('無法開啟回放檔：'+err.message)}e.target.value=''}
const id=new URLSearchParams(location.search).get('id')
if(id){const n=++loadID;note('正在讀取本局記錄…');try{const store=await import('./solo-record.mjs');const record=await store.readReplay(id);if(n===loadID)load(record)}catch(err){if(n===loadID)note('無法讀取本局：'+err.message)}}
