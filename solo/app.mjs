import {offerWording} from '../offer-wording.mjs?v=2'
import {settlement} from './settlement.mjs?v=4'
import {createEnding} from './ending.mjs?v=2'
import {migrateTaxi,names,roles,pts,labels,cargoTargets,cargoProgress,driverCargoTask,canOfferBribe,canShowPortToDriver,starts,fresh,dist,visible,tick,options,act,move,setPin,side} from './rules.mjs?v=5'
const $=id=>document.getElementById(id), key='sz-solo-rehearsal-1',color={boy:'#202020',worker:'#197847',driver:'#ae3532',guard:'#244877',admin:'#687469'}
const titles={...names,driver:'出租車司機',guard:'聯防隊員'}
import {getArchive,createArchive,appendFrames,saveReplay,discardDraft,listArchives} from './solo-record.mjs'
let archive=null,closed=true,clockTimer,pending=[],writeQueue=Promise.resolve(),startedWriting=false,gameStart=null
let lastViews={},lastActors={},lastGameLog=null,selectingAfterClose=false
const ending=createEnding()
const shownEndings=new Set()
let endingAt=null
let s=fresh(),history=[],paused=false,picking='',busy=false,callback=null
try{let a=JSON.parse(localStorage.getItem(key));if(a?.s){s=migrateTaxi(a.s);history=(a.history||[]).map(migrateTaxi);paused=a.paused;gameStart=a.gameStart??null}}catch{}
const save=()=>{try{localStorage.setItem(key,JSON.stringify({s,history,paused,gameStart}))}catch{localStorage.removeItem(key);try{localStorage.setItem(key,JSON.stringify({s,history:[],paused,gameStart}))}catch{}}}
function checkpoint(){history.push(structuredClone(s));if(history.length>28)history.shift()}
const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const sel=(el,arr)=>el.replaceChildren(...arr.map(([v,n])=>new Option(n,v)))
sel($('actor'),Object.entries(names));sel($('view'),Object.entries(names));$('view').value='guard'
// Mount the same atlas used by the multiplayer game and replay, in separate frames.
function loadAtlas(id,kind){
 const frame=$(id)
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('地圖載入逾時，請重新整理。')),20000)
  function loaded(){
   if(frame.contentWindow.location.href==='about:blank')return
   clearTimeout(timeout);frame.removeEventListener('load',loaded)
   const atlas=frame.contentWindow.replayAtlas
   if(atlas)resolve(atlas);else reject(Error('未能載入遊戲地圖，請重新整理。'))
  }
  frame.addEventListener('load',loaded)
  frame.src='geo.html?embed=1&replay=1&director='+kind+'&v=5'
 })
}
const [adminAtlas,playerAtlas]=await Promise.all([loadAtlas('atlas','admin'),loadAtlas('preview','player')]).catch(error=>{
 $('storageWarning').hidden=false;$('storageWarning').textContent=error.message;throw error
})
const {map,L}=adminAtlas,preview=playerAtlas.map,PL=playerAtlas.L
map.setView(pts.meet,15,{animate:false})
const players={},miniLayer=PL.layerGroup().addTo(preview),sites=L.layerGroup().addTo(map),miniSites=PL.layerGroup().addTo(preview)
function toggleLayer(atlas,id){let modern=false;$(id).onclick=()=>{modern=!modern;atlas.layerMode(modern);$(id).textContent=modern?'1994 簡圖':'今日街圖'}}
toggleLayer(adminAtlas,'mapLayer');toggleLayer(playerAtlas,'pvLayer')
function focusPlayer(){const p=s.pos[$('view').value];if(s.ready&&p)preview.setView(p,Math.max(16,preview.getZoom()),{animate:false})}
$('pvLocate').onclick=focusPlayer
$('pvIdentity').onclick=()=>{if(s.ready&&!s.end){knownIdentity.delete($('view').value);seatKey='';render();capture()}}
function previewInsets(){
 const body=$('preview').contentDocument.body
 body.style.setProperty('--sheet-space',($('seatCard').hidden?0:$('seatCard').offsetHeight+12)+'px')
 body.style.setProperty('--top-space',($('seatHud').offsetHeight+24)+'px')
}
new ResizeObserver(previewInsets).observe($('seatCard'))
new ResizeObserver(previewInsets).observe($('seatHud'))
let locKey='',pvKey='',lastUi='',lastTarget='',notice='',noticeUntil=0
function flash(text){notice=text;noticeUntil=Date.now()+4200;$('maptip').textContent=text}
function viewPoint(p,zoom=16){map.setView(p,zoom,{animate:false})}
map.on('moveend',()=>{const c=map.getCenter();preview.setView([c.lat,c.lng],map.getZoom(),{animate:false})})
function points(){let a=Object.entries(pts).map(([k,p])=>[k,labels[k],p]);if(s.pin)a.push(['pin',labels.pin,s.pin]);for(const [i,[p,n]] of cargoTargets(s,'admin').entries())a.push(['cargo'+i,n,p]);return a}
function target(layer,p,n,leaflet=L){leaflet.circle(p,{radius:45,weight:1,color:'#555',fillOpacity:.04,interactive:false}).addTo(layer);leaflet.marker(p,{interactive:false,icon:leaflet.divIcon({className:'sq',iconSize:[8,8]})}).bindTooltip(n,{permanent:true,direction:'top'}).addTo(layer)}
function playerColor(r){return r==='worker'&&s.passed?color.driver:color[r]}
function playerTargets(r){
 if(!s.ready)return []
 if(s.phase==='setup')return [[starts[r],start[r]]]
 if(s.end)return []
 const g=s,targets=[]
 if((['boy','worker'].includes(r)&&!g.met.includes(r))||(g.route==='taxi'&&!g.inside.boy&&g.board.length<3&&r!=='guard'))targets.push([pts.meet,labels.meet])
 if(r==='worker'&&['pair','split'].includes(g.route)&&!g.inside.boy)targets.push([pts.gap,labels.gap])
 if(g.pin&&['boy','worker'].includes(r)&&!g.reunited)targets.push([g.pin,labels.pin])
 if((g.route==='taxi'&&g.board.length===3&&!g.inside.boy&&r==='driver')||(g.route==='split'&&!g.inside.worker&&r==='worker'))targets.push([pts.gate,labels.gate])
 targets.push(...cargoTargets(g,r))
 if((r==='driver'||r==='admin')&&canShowPortToDriver(g))targets.push([pts.port,labels.port])
 if(r==='boy'&&g.inside.boy)targets.push(g.port?[pts.hk,labels.hk]:[pts.port,labels.port])
 return targets
}
function playerActors(role){return roles.filter(r=>s.ready&&(role==='admin'||r===role||s.phase!=='setup'&&visible(s,role,r)))}
function draw(){
 const list=points(),tk=JSON.stringify(list)
 if(tk!==lastTarget){sites.clearLayers();for(const [,n,p] of list)target(sites,p,n);let selected=$('goto').value;sel($('goto'),[['','查看地點…'],['all','全員範圍'],...(cargoTargets(s,'admin').length?[['cargoAll','全部貨運點']]:[]),...list.map(([k,n])=>[k,n])]);$('goto').value=selected;lastTarget=tk}
 if(!s.ready){for(const k of roles)if(players[k]){players[k].remove();delete players[k]}}
 else for(const [i,k] of roles.entries()){
 if(!players[k]){let marker=L.marker(s.pos[k],{draggable:true,autoPan:true,title:'拖曳'+names[k],icon:L.divIcon({className:'mapactor',iconSize:[18,18]})}).addTo(map)
 marker.bindTooltip(names[k],{permanent:true,direction:['left','right','top','bottom'][i],className:'tag'})
 marker.on('dragstart',()=>{busy=true;$('actor').value=k})
 marker.on('dragend',()=>{busy=false;const p=marker.getLatLng();place(k,[p.lat,p.lng],'拖曳')})
 marker.on('click',()=>{if(picking){placeAt(s.pos[k]);return}$('actor').value=k;render()});players[k]=marker}
 const m=players[k];if(!busy)m.setLatLng(s.pos[k]);m.getElement().style.background=playerColor(k)
 m.getElement().style.pointerEvents=(!s.port&&s.passengers.includes(k))?'none':'';m.setZIndexOffset(k==='driver'&&s.passengers.length?600:0);if(s.end||(!s.port&&s.passengers.includes(k)))m.dragging.disable();else m.dragging.enable()
 }
 const v=$('view').value;let seen=playerActors(v)
 let allowed=playerTargets(v)
 let sig=JSON.stringify([v,seen.map(k=>[k,s.pos[k],playerColor(k)]),allowed])
 if(sig!==pvKey){miniLayer.clearLayers();miniSites.clearLayers();for(const [p,n] of allowed)target(miniSites,p,n,PL)
 for(const k of seen){let m=PL.circleMarker(s.pos[k],{color:k===v?'white':playerColor(k),weight:2.5,radius:k===v?8:6,fillColor:playerColor(k),fillOpacity:1,interactive:k===v}).addTo(miniLayer);if(k===v)m.bindTooltip('我')}pvKey=sig}
 $('pvstatus').textContent='可見 '+seen.length+' 個定位點'
}
function place(k,to,method='放置'){
 if(closed)return
 if(s.passengers.includes(k)&&!s.port){flash('乘客已上車，請移動司機');render();return}
 if(!s.ready||s.end)return
 let linked=[]
 if($('pair').checked&&['boy','worker'].includes(k)&&s.met.length===2&&!s.passengers.some(r=>['boy','worker'].includes(r))&&dist(s.pos.worker,s.pos.boy)<=45)linked=[k==='boy'?'worker':'boy']
 checkpoint();let count=s.log[0],origin=s.pos[k];move(s,k,to,linked)
 if(s.log[0]===count){let site=s.route==='taxi'||k==='worker'&&s.route==='split'?pts.gate:pts.gap
 if(!s.inside[k]&&dist(to,site)<55&&side(to)>=-1e-7)flash('已到邊界，請從標記處繼續向關內移動')
 else if(!s.inside[k]&&side(origin)>=0&&side(to)<0)flash('本次移動未滿足所選路線的越線條件')
 else flash(names[k]+'位置已更新')
 }else flash(s.log[0][1])
 save();capture('管理員'+method+names[k]);render()
}
const start={boy:'民樂村 A 點',worker:'民樂村 B 點',driver:'梅林關內',guard:'水圍村'}
const identityCards={
 boy:'你要去香港找失去聯絡的家人。你有 30 元，沒有進入特區的通行證。老鄉也在民樂村；你的地圖看不到他，要當面認出他。先到民樂村 A 點，等候開局。',
 worker:'你第一次持證進深圳上工。通行證只夠自己過關，但有個同鄉也想進去。你有 70 元，可以陪他走、替他付錢，也有合計 20 分鐘的庇護時間。地圖看不到男孩。先到民樂村 B 點，等候開局。',
 driver:'你可以自由進出二線關，看見四人的定位。走貨每站賺 20 元，貨運與關內接應收入合計 100 元達標。接下關外訂單後，守約送達男孩也能完成個人目標。先到梅林關內起點，等候開局。',
 guard:'你在關內巡查，要在男孩抵達口岸交付區前找到他。地圖上的定位點沒有姓名；靠近可疑定位點可以查驗。查獲貨物另行記錄，抓到男孩才完成主要任務。先到水圍村起點，等候開局。'
}
function decisionGuide(id,role){
 const copy={
  pair:'一起從同一個遊戲越線點入關。男孩支付 30 元，結伴成功不會受傷；你仍是綠點。',
  split:'先約好關內再會點。你持證過站後變為紅點；男孩獨自翻網會支付 30 元並受傷。你們仍看不到彼此的位置。',
  request:'司機接單後，三人須在碰頭點確認同車。你付 30 元，男孩付 20 元。現在只會發出請求。',
  take:'到民樂村接兩名乘客，三人確認同車後共收 50 元。守約把男孩送到交付區即完成訂單。',
  cargo:'共 5 個貨運點，依序到站交貨，每站 20 元。貨運與關內接應收入合計 100 元達標。選定貨運後不能再接關外載客訂單。',
  cancelPickup:'取消本次關內接應安排，不收費。工人可再次提出請求。',
  pickup:'司機可只接男孩、只接你，或接兩人。每人 20 元，由你在場代付；司機也可免費搭載。你可以留在車外掩護。',
  exit:role==='boy'?'離車後，你要自行前往交付區，也不再享有隨車庇護。確定離車？':'男孩可以繼續隨車，你可以留在車外掩護。',
  pay:'請核對乘客及費用。確認後會完成接應，收費按按鈕列出的金額結算。',
  undoAutoCatch:'撤銷這次自動抓捕，恢復抓捕前的進度和餘時。待雙方有效定位分開後，再恢復自動判定。',
  offerBribe:'司機會在自己的手機收到私人選擇，由他決定是否守約。此操作不會替他作答。'
 }
 return copy[id]
}
function hint(role){
 const g=s,r=role;
  if(paused&&!s.end)return '遊戲已暫停 · 等候管理員繼續'
  if(s.end){
   if(s.end==='男孩成功抵港')return '主線結束 · 男孩成功抵港'
   if(s.end==='時間耗盡')return '時間已到，男孩未能在限時內抵港。'
   return '主線結束 · 男孩被抓獲'
  }
  if(s.phase==='setup'&&role==='waiting')return '已進房，等候管理員分配角色'
  if(s.phase==='setup')return start[role]?'前往'+start[role]+'，等待開局':'等待角色就位'
  if(role==='guard')return g.port?'男孩已進入交付區，請停止追捕。':g.review?'已交管理員裁定，尚未確認抓獲。':'巡查關內，靠近可疑定位點後可查驗。'
  if(role==='driver'&&r==='driver'&&g.bribe&&canOfferBribe(g))return '聯防想用 50 元收買你，等待你的決定'
  if(g.route==='taxi'&&!g.inside.boy&&g.board.includes(role)&&g.board.length<3)return '你已確認同車（'+g.board.length+'/3），等待同行者。三人確認後才結算車費。'
  if(g.port&&role==='boy')return '追捕已結束。請繼續前往「抵港確認區」，抵達後通關。'
  if(g.port&&role==='worker')return '男孩已到口岸。'
  if(g.boarding.length&&g.confirm?.length===g.boarding.length+1&&role==='worker'&&!g.free)return '司機與乘客已確認，請核對接應對象及車費。'
  if(g.accepted&&g.boarding.length&&[...g.boarding,'worker','driver'].includes(role)){
   const passengers=g.boarding.map(k=>names[k]).join('、')
   if(g.confirm?.includes(role))return '你已確認。接應乘客：'+passengers+'，等待其餘確認及結算。'
   return '接應乘客：'+passengers+'。請在車旁確認乘車安排。'
  }
  if(role==='driver'&&g.requested)return '收到關內接應請求，請選擇是否接應'
  if(role==='driver'&&g.accepted)return '與乘客會合，確認接應對象與費用。可取消本次接應。'
  if(role==='driver'){
   if(g.job==='cargo')return (g.pickupDeclined?'你已拒絕本次接應。':g.pickupCancelled?'本次接應已取消。':'')+driverCargoTask(g)
   if(g.route!=='taxi'&&canShowPortToDriver(g))return '男孩已上車，隨車庇護生效。可協助他前往福田口岸交付區。'
   return (g.result==='守約送達'?'你已守約送達，個人訂單完成。':g.result)|| (g.route==='taxi'?(g.inside.boy?'送男孩到福田口岸交付區':g.board.length===3?'同車越過梅林檢查站':'前往關外碰頭點接人'):g.route==='request'?'收到關外載客請求，請選擇是否接單':'你可以等待載客消息，或查看貨運安排。')
  }
  if(!roles.includes(role))return '查看房間進度'
  if(!g.met.includes(role))return '前往民樂村碰頭點。見到老鄉本人後，請確認會合。'
  if(g.met.length<2)return '你已確認會合，等待老鄉在他的手機確認。'
  if(!g.route)return (g.job==='cargo'?'司機已選貨運，不能接關外載客訂單。':g.refused?'司機拒絕了這次請求。':'你們已會合。')+(role==='worker'?'請與男孩商量，由你選定入關路線。':'請與老鄉商量，由他確認入關路線。')
  if(!g.inside[role])return ({request:'已請求出租車，等待司機回覆。若成行，你的車費是 '+(role==='boy'?20:30)+' 元。',taxi:'三人確認上車後，一同越過梅林檢查站',pair:'與老鄉從同一個越線點一起入關。男孩支付 30 元，結伴成功可免傷。',split:!g.pin?(role==='worker'?'先在地圖約定關內再會點。':'等老鄉選定再會點。你獨自越線將支付 30 元並受傷。'):role==='boy'?'按老鄉指引獨自越線。你將支付 30 元並受傷。':'持證從檢查站越線'})[g.route]
  if(g.route==='split'&&!g.reunited)return '到約定地點與老鄉會合'
  if(!g.port&&['boy','worker'].includes(role)&&!g.passengers.includes(role)){
   if(g.accepted)return role==='worker'?'司機同意接應，請帶乘客到車旁確認。':'司機同意接應，請與老鄉到車旁等候確認。'
   if(g.requested)return role==='worker'?'已請求關內接應，等待司機回覆。可繼續行動或取消請求。':'老鄉已請求接應，等待司機回覆；仍可繼續前往交付區。'
   if(g.pickupDeclined)return role==='worker'?'司機婉拒了這次接應。可以繼續同行，或稍後再聯絡。':'司機暫不接應，請繼續自行前往交付區。'
   if(g.pickupCancelled)return role==='worker'?'本次接應已取消，可繼續行動或再次請求。':'本次接應已取消，請繼續前往交付區。'
  }
  if(['boy','worker'].includes(role)&&!g.port&&(g.reunited||g.route==='taxi'&&g.inside.boy)&&(!g.passengers.includes('boy')||g.bribes>0)){
   if(g.on)return '工人庇護已生效。'+(g.injured?'受傷期間仍可能短暫暴露。':'')
   const other=role==='boy'?'worker':'boy',mine=g.coverConsent?.[role],theirs=g.coverConsent?.[other]
   if(mine!=null&&g.sec-mine<=45)return '你已確認庇護，等待對方確認。'
   if(theirs!=null&&g.sec-theirs<=45)return '老鄉已確認庇護，請在現場完成確認。'
   if(mine!=null)return '上次庇護確認已逾時。請在現場重新確認。'
  }
  if(['boy','worker'].includes(role)&&g.coverMessage&&!g.on&&!g.port&&!g.passengers.includes('boy')&&!g.requested&&!g.accepted)return g.coverMessage+' '+(role==='boy'?'繼續前往交付區。':'可繼續接應老鄉。')
  if(g.accepted&&role==='worker')return '司機同意接應，請帶乘客到車旁確認。'
  if(role==='worker'&&g.pickupDeclined&&!g.port&&!g.accepted&&!g.requested)return '司機婉拒了這次接應。可以繼續同行，或稍後再聯絡。'
  if(role==='worker'&&g.requested)return '已請求關內接應，等待司機回覆。'
  if(role==='boy'&&g.passengers.includes('worker')&&!g.passengers.includes('boy')&&!g.port)return '工人已隨車，你不在車上。請繼續前往福田口岸交付區。'
  if(g.passengers.includes(role))return role==='worker'?'隨車同行，可下車掩護':'你正隨車前往交付區，可隨時離車。'
  if(role==='worker'&&g.lastPickup?.includes('boy')&&g.passengers.includes('boy'))return '男孩已交由司機接應，你留在車外。'
  return role==='boy'?'前往福田口岸交付區':'現場接應老鄉，或分頭掩護。'
}
let activeDecision=null
function modal(title,body,fn,photo=false,show=false,role=null,button='確認'){$('ctitle').textContent=title;$('ctext').textContent=body;$('photoBox').hidden=!photo;$('photo').value='';$('evidence').hidden=!show||!s.evidence;if(show&&s.evidence)$('evidence').src=s.evidence;callback=fn;$('proceed').textContent=button;activeDecision=role?{role,title,body,button}:null;$('confirm').showModal();if(activeDecision)capture('')}
function run(r,id,manual=true,fromSeat=false){if(closed||(!manual&&paused))return;if(id==='pin'){picking='pin';flash('點選上方全員地圖，約定關內再會點');render();$('atlas').scrollIntoView({block:'nearest'});return}
 const perform=()=>{if(closed)return;const title=options(s,manual).find(o=>o.r===r&&o.id===id)?.title;let b=structuredClone(s);if(act(s,r,id,manual)){if(id==='deliver')flash('交貨完成 +20 元 · 司機累計 '+s.cash.driver+' 元');history.push(b);if(history.length>28)history.shift();if(id==='pair')$('pair').checked=true;if(id==='ready')map.fitBounds(Object.values(s.pos),{padding:[32,32],animate:false});if(id==='begin')viewPoint(pts.meet,16);if(id==='ready'||id==='begin')lastUi='';if(id==='begin'&&!gameStart)gameStart=Date.now();save();capture((names[r]||'管理員')+'選擇「'+title+'」',r);render()}}
 if(['caught','approve','review'].includes(id)){modal(id==='review'?'提交抓捕復核':'確認現場抓獲',id==='review'?'可附現場照片，由管理員處理。':'確認聯防已在可追捕區域現場抓到男孩。',async()=>{let f=$('photo').files[0];let src=null;if(id==='review'&&f){const bm=await createImageBitmap(f);let c=document.createElement('canvas');c.width=Math.min(640,bm.width);c.height=bm.height*c.width/bm.width;c.getContext('2d').drawImage(bm,0,0,c.width,c.height);src=c.toDataURL('image/jpeg',.65);bm.close()}perform();if(id==='review'){s.evidence=src;save()}},id==='review',id==='approve',fromSeat?r:null,id==='review'?'提交復核申請':'確認已抓獲');return}
 perform()
}
for(const meters of [6,5,4]){
 const button=document.createElement('button');button.textContent='移至 '+meters+' 米處'
 button.onclick=()=>{const p=s.pos.boy;place('guard',[p[0]+meters/111195,p[1]],'抓捕距離試位 · '+meters+' 米');viewPoint(p,19)}
 $('distanceButtons').append(button)
}
let seatKey='',forcedSeat=''
const knownIdentity=new Set()
function playerInfo(role){
 const family=['boy','worker'].includes(role)
 return [s.cash[role]!=null?s.cash[role]+' 元':'',family&&s.injured?'男孩受傷':'',
  family&&s.passengers.includes(role)&&!s.port&&!(role==='boy'&&s.bribes>0)?'隨車庇護':family&&s.inside.boy?(s.on?'庇護中 ':'庇護可用 ')+fmt(s.cover):'',
  role==='driver'?s.result:'',role==='guard'?s.inspectResult:''].filter(Boolean)
}
function playerChoices(role,manual=false){
 if(!s.ready||s.end||paused&&!manual)return []
 return options(s,manual).filter(o=>o.r===role&&o.ok)
}
function seatActions(role,actions){return role==='driver'&&s.bribe&&canOfferBribe(s)&&!s.end&&!paused?actions.filter(o=>['bribe','hide'].includes(o.id)):actions}
function seatPrompt(role,actions,identity){
 const bribe=role==='driver'&&!s.end&&!paused&&s.bribe&&canOfferBribe(s)
 const delivery=role==='boy'&&s.port&&!s.end&&!paused
 const title=identity?'你是'+titles[role]:s.end?'本局結束':bribe?'聯防想用 50 元收買你':delivery?'已抵達交付區，追捕結束':titles[role]+' · 當前任務'
 const body=identity?identityCards[role]:bribe?'聯防要你透露男孩是否在車上。收下這筆錢，男孩就會失去你的庇護。你也可以拒絕，照約定送他到交付區。':delivery?'請繼續前往地圖上的「抵港確認區」。抵達後才算通關，倒數仍在繼續。':hint(role)
 const buttons=identity?[s.phase==='setup'?'我知道了，查看起點':'查看當前任務']:seatActions(role,actions).map(o=>o.id==='review'?'現場復核':o.title)
 if(!identity&&role==='driver'&&!s.end&&!paused){
  if(cargoTargets(s,'driver').length)buttons.push('查看貨運點')
  if(canShowPortToDriver(s))buttons.push('查看交付區')
 }
 if(!identity&&delivery)buttons.push('查看抵港確認區')
 if(!identity&&s.end)buttons.push('查看結算')
 return {title,body,buttons,bribe,priority:actions.some(o=>['bribe','take','yes','no','board','ride','pay','gift','charge','cover','deliver','cancelPickup'].includes(o.id)||o.id.startsWith('choose'))}
}
function renderSeat(v){
 const actions=playerChoices(v,forcedSeat===v),identity=s.ready&&!s.end&&!knownIdentity.has(v)
 const prompt=seatPrompt(v,actions,identity)
 $('pvLocate').disabled=!s.ready;$('pvIdentity').disabled=!s.ready||!!s.end; $('seatClock').textContent=s.end?'已結算':s.phase==='setup'?'等待開局':fmt(7200-s.sec)+(paused?' · 已暫停':'')
 $('seatIdentity').textContent=titles[v];$('seatIdentity').style.setProperty('--role',playerColor(v))
 $('seatMeta').textContent=playerInfo(v).join('　')
 $('pvactions').textContent=s.ready?titles[v]+' · '+playerInfo(v).join('　'):'等待四人就位'
 const key=JSON.stringify([v,prompt,s.ready,forcedSeat])
 if(key===seatKey)return
 seatKey=key
 $('seatTitle').textContent=prompt.title;$('seatText').textContent=prompt.body
 $('seatCard').classList.toggle('priority-choice',!identity&&prompt.priority)
 const box=$('seatButtons');box.replaceChildren()
 function button(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;box.append(b)}
 if(identity){button(prompt.buttons[0],()=>{knownIdentity.add(v);seatKey='';capture('');render();focusPlayer()})}
 else{
  for(const o of seatActions(v,actions))button(o.id==='review'?'現場復核':o.title,()=>{
   const manual=forcedSeat===v
   const apply=()=>{forcedSeat='';seatKey='';run(v,o.id,manual,true);render()}
   const explain=decisionGuide(o.id,v)
   if(explain)modal(o.title,explain,apply,false,false,v,o.id==='cargo'?'選定貨運':o.title);else apply()
  })
  if(v==='driver'&&!s.end&&!paused){
   const point=cargoTargets(s,'driver')[0]
   if(point)button('查看貨運點',()=>preview.setView(point[0],17,{animate:false}))
   if(canShowPortToDriver(s))button('查看交付區',()=>preview.setView(pts.port,17,{animate:false}))
  }
  if(v==='boy'&&s.port&&!s.end&&!paused)button('查看抵港確認區',()=>preview.setView(pts.hk,17,{animate:false}))
  if(s.end)button('查看結算',()=>showResult(v))
 }
 $('seatCard').hidden=!s.ready;previewInsets()
}
$('seatClose').onclick=()=>{$('seatCard').hidden=true;previewInsets()}
$('seatOpen').onclick=()=>{seatKey='';render()}
function showResult(role,celebrate=false){
 ending.show(settlement(s,role),[['返回地圖',()=>ending.close()]],celebrate)
}
$('again').onclick=()=>showResult('boy',true)
$('showEnding').onclick=()=>showResult('admin')
$('pushSeat').onclick=()=>{forcedSeat=$('view').value;knownIdentity.add(forcedSeat);seatKey='';render();capture();$('seatCard').scrollIntoView({block:'nearest'})}
$('sendOffer').onclick=()=>{
 if(s.phase!=='play'||!canOfferBribe(s)||s.bribe)return
 checkpoint();s.bribe=true;$('view').value='driver';knownIdentity.add('driver');forcedSeat='';save();capture('聯防試圖用 50 元收買司機','driver');render()
}
$('offerAccept').onclick=()=>run('driver','bribe')
$('offerReject').onclick=()=>run('driver','hide')
function render(){
 if(closed)return
 const won=s.end==='男孩成功抵港'
 const seat=$('view').value
 $('again').hidden=!won
 $('showEnding').hidden=!s.end
 if(!s.end){
  if(shownEndings.size)ending.close()
  shownEndings.clear()
  endingAt=null
 }else if(!shownEndings.has(seat)){
  shownEndings.add(seat)
  showResult(seat,won&&seat==='boy')
 }
 for(const b of $('distanceButtons').children)b.disabled=s.phase!=='play'
 $('meters').textContent='管理員可見 · 聯防與男孩相距 '+dist(s.pos.guard,s.pos.boy).toFixed(1)+' 米'

 $('undoCatch').hidden=!(s.end==='五米內抓獲男孩'&&s.catchUndo);$('sendOffer').disabled=s.phase!=='play'||!canOfferBribe(s)||s.bribe;$('pushSeat').disabled=s.phase!=='play'||paused;
 $('bribeNotice').hidden=!s.bribe||!canOfferBribe(s)||!!s.end
 const normal=options(s),opts=options(s,true),v=$('view').value,actor=$('actor').value;draw()
 $('clock').textContent=s.end?'已結算':fmt(7200-s.sec);$('timeLabel').textContent=s.end?'本局結果':paused?'已暫停':'剩餘時間';$('pause').disabled=s.phase!=='play';$('fast').disabled=s.phase!=='play';$('pause').textContent=paused?'繼續':'暫停';$('undo').disabled=!history.length;$('auto').checked=s.autoCatch;$('auto').disabled=!!s.end
 $('scene').textContent=s.end||({setup:s.ready?'全員已就位':'等待就位',play:paused?'已暫停':'進行中'})[s.phase]
 $('place').disabled=!s.ready||!!s.end;$('place').textContent=picking?'取消放置':'點圖放置'
 let canPair=s.met.length===2&&!s.passengers.length&&dist(s.pos.boy,s.pos.worker)<=45;$('pair').disabled=!canPair
 $('maptip').textContent=picking==='pin'?'點選關內地圖，約定再會點':picking?'點選地圖放置'+names[actor]:Date.now()<noticeUntil?notice:s.ready?'拖曳色點移動角色，拖曳底圖查看地圖':'點選「四人就位」放置角色'
 const g=s.ready?'全局時長 120 分鐘 · '+(s.autoCatch?'5 米自動抓捕開啓':'僅現場確認抓捕'):'首次測試，先將四個虛擬角色放到各自起點。'
 $('summary').textContent=s.end?'本局結束 · '+s.end+' ｜ 司機 '+(s.result||'未達標')+' ｜ 工人庇護 '+fmt(s.shieldUsed)+' ｜ 查驗 '+s.checks+' 次':g+(cargoProgress(s)?' ｜ '+cargoProgress(s):'')
 let signature=JSON.stringify([s.phase,s.ready,normal.filter(o=>o.ok).map(o=>[o.r,o.id]),opts.map(o=>[o.r,o.id,o.title,o.ok]),roles.map(r=>[hint(r),s.cash[r]]),s.end])
 if(signature!==lastUi){lastUi=signature;$('choices').replaceChildren()
 for(const r of ['admin',...roles]){const actions=opts.filter(o=>o.r===r);if(r==='admin'&&!actions.length)continue
 const el=document.createElement('section');el.className='card';el.innerHTML='<h3><i class="dot"></i><span></span><small></small></h3><div class="hint"></div><div class="actions"></div><div class="why"></div>';el.querySelector('.dot').style.background=playerColor(r)||color.admin;el.querySelector('h3 span').textContent=names[r]||'管理員';el.querySelector('small').textContent=r==='admin'?'':s.cash[r]+' 元';el.querySelector('.hint').textContent=r==='admin'?'':hint(r)
 for(const o of actions){let b=document.createElement('button');b.textContent=o.title+(r!=='admin'&&!normal.some(a=>a.r===r&&a.id===o.id&&a.ok)?'（手動觸發）':'');b.disabled=!o.ok;b.title=o.why;if(['begin','ready'].includes(o.id))b.className='primary';b.onclick=()=>run(r,o.id);el.querySelector('.actions').append(b)}
 el.querySelector('.why').textContent=[...new Set(actions.filter(o=>!o.ok).map(o=>o.why))].join(' · ');$('choices').append(el)}
 }
 renderSeat(v)
 if(v==='guard'&&s.phase==='play'&&s.recap?.reviews!=null&&s.recap.guardFirstFix==null&&visible(s,'guard','boy')){
  s.recap.guardFirstFix=s.sec
  save()
 }
 let logs=JSON.stringify(s.log);if(logs!==locKey){locKey=logs;$('log').replaceChildren(...s.log.map(([t,msg])=>{let l=document.createElement('li');let tm=document.createElement('time');tm.textContent=fmt(t);l.append(tm,document.createTextNode(offerWording(msg)));return l}))}
}
$('proceed').onclick=async()=>{try{await callback?.();$('confirm').close()}catch{flash('照片無法讀取，請重新選擇或不附照片提交');$('confirm').close()}}
$('cancel').onclick=()=>$('confirm').close()
$('confirm').addEventListener('close',()=>{if(activeDecision){activeDecision=null;capture('')}})
$('auto').onchange=()=>{checkpoint();s.autoCatch=$('auto').checked;tick(s,0);save();capture('管理員'+(s.autoCatch?'開啟':'關閉')+'五米自動抓捕');render()}
$('pause').onclick=()=>{paused=!paused;save();capture(paused?'管理員暫停測試':'管理員繼續測試');render()}
$('fast').onclick=()=>{checkpoint();tick(s,60);save();capture('管理員快進一分鐘');render()}
$('undoCatch').onclick=()=>modal('撤銷自動抓捕，恢復遊戲',decisionGuide('undoAutoCatch','admin'),()=>{
 checkpoint();Object.assign(s,s.catchUndo,{end:'',phase:'play',catchHold:true});delete s.catchUndo;paused=false;save();capture('管理員撤銷自動抓捕，恢復遊戲');render()
})
$('undo').onclick=()=>{if(history.length){s=history.pop();picking='';paused=s.phase==='play';lastUi='';lastGameLog=s.log[0];save();capture('管理員撤回一步');render()}}
$('reset').onclick=()=>confirmClose(true)
$('exitRoom').onclick=()=>confirmClose(false)
$('archives').onclick=()=>library()
$('pair').onchange=()=>capture('管理員'+($('pair').checked?'啟用':'取消')+'兩人同行')
$('place').onclick=()=>{picking=picking?'':'place';render()}
function placeAt(p){
 if(closed||!picking)return
 map.closePopup()
 if(picking==='pin'){
  const b=structuredClone(s)
  if(!setPin(s,p)){flash('請在二線關以內、交付區以北選點');return}
  history.push(b);save();capture('管理員代工人選定再會點','worker')
 }else place($('actor').value,[...p])
 picking='';render()
}
map.on('click',e=>placeAt([e.latlng.lat,e.latlng.lng]))
$('actor').onchange=render;$('view').onchange=()=>{forcedSeat='';seatKey='';render();focusPlayer();capture()};$('locate').onclick=()=>viewPoint(s.pos[$('actor').value])
$('goto').onchange=()=>{const id=$('goto').value;if(id==='all')map.fitBounds(Object.values(s.pos),{padding:[35,35],animate:false});else if(id==='cargoAll'){const points=cargoTargets(s,'admin').map(x=>x[0]);if(points.length)map.fitBounds(points,{padding:[35,35],animate:false})}else{const p=points().find(([k])=>k===id);if(p)viewPoint(p[2],id==='gap'||id==='gate'?17:16)}$('goto').value=''}
function startClock(){
 clearInterval(clockTimer)
 clockTimer=setInterval(()=>{if(closed)return
   if(!busy&&s.phase==='play'&&!paused){
     tick(s,1);capture();if(s.sec%5===0||s.end)save()
   }
   if(!busy)render()
 },1000)
}
{const c=map.getCenter();preview.setView([c.lat,c.lng],map.getZoom(),{animate:false})}

const latestKey='second-line-solo-current-replay'
function projection(role,when,available){
 const admin=role==='admin'
 const actors=playerActors(role).map(r=>{
   const p=[...s.pos[r]],old=lastActors[r]
   if(!old||old.p[0]!==p[0]||old.p[1]!==p[1])lastActors[r]={p,time:when}
   return {...lastActors[r],own:r===role,color:playerColor(r),acc:0,label:admin?titles[r]:r===role?'我':''}
 })
 const targets=admin?points().map(([,label,p])=>[[...p],label]):playerTargets(role)
 const task=admin?(s.end||(s.phase==='setup'?(s.ready?'四人已就位':'等待四人就位'):paused?'測試已暫停':cargoProgress(s)||'測試進行中')):hint(role)
 const choices=admin?available.filter(o=>o.r===role&&o.ok):playerChoices(role)
 const info=admin?[]:playerInfo(role)
 let screen
 if(!admin&&s.ready&&!s.end){
  const prompt=seatPrompt(role,forcedSeat===role?playerChoices(role,true):choices,!knownIdentity.has(role)&&(s.phase==='setup'||role===$('view').value))
  screen={title:prompt.title,body:[prompt.body,...info].join('\n'),buttons:prompt.buttons,clock:s.phase==='setup'?'等待開局':fmt(7200-s.sec),running:s.phase==='play'&&!paused}
  if(activeDecision?.role===role)screen={title:activeDecision.title,body:activeDecision.body,buttons:[activeDecision.button,'取消'],clock:'',running:false}
 }
 return {actors,targets,task,info,screen,settlement:settlement(s,role),
  victoryAt:role==='boy'&&s.end==='男孩成功抵港'?endingAt:undefined,actions:[...choices.map(o=>[o.id,o.title]),...(role==='driver'&&!s.end&&!paused?(cargoTargets(s,'driver').length?[['viewCargo','查看貨運點']]:[]).concat(canShowPortToDriver(s)?[['viewDelivery','查看交付區']]:[]):[])]}
}
function storageError(message){
 $('storageWarning').textContent=message;$('storageWarning').hidden=!message
}
async function writePending(close){
 const batch=pending.splice(0)
 try{
   const updated=await appendFrames(archive.code,batch,close)
   if(updated)archive=updated
   storageError('')
 }catch(e){pending.unshift(...batch);storageError('回放尚未寫入本機，請保留此頁並重試。');throw e}
}
function scheduleWrite(){
 if(startedWriting||!pending.length||closed)return
 startedWriting=true
 writeQueue=writePending().catch(()=>{}).finally(()=>{
   startedWriting=false
 })
}
function capture(label,actor='admin'){
 if(closed||!archive)return
 const t=Date.now(),views={},events=[],available=paused?[]:options(s)
 if(!s.end)endingAt=null
 if(s.end&&endingAt==null){
  endingAt=t
  events.push({text:'本局結算 · '+settlement(s,'admin').outcome,roles:['admin',...roles]})
 }
 const audience=actor==='admin'?['admin']:['admin',actor]
 if(label)events.push({text:label,roles:audience})
 if(s.log[0]!==lastGameLog){
   const stop=lastGameLog?s.log.indexOf(lastGameLog):-1
   const added=s.log.slice(0,stop<0?s.log.length:stop).reverse()
   for(const [,text] of added)events.push({text,roles:['admin']})
   lastGameLog=s.log[0]
 }
 for(const r of ['admin',...roles]){
   const current=projection(r,t,available),old=lastViews[r]
   const signature=JSON.stringify(current, (key,value)=>key==='clock'&&current.screen?.running?'':value).replace(/(庇護中 )\d+:\d+/g,'$1計時')
   if(old?.signature===signature&&!label)continue
   if(old&&r!=='admin'){
     const previousIds=new Set(old.current.actions.map(([id])=>id))
     const added=current.actions.filter(([id])=>!previousIds.has(id))
     for(const [,title] of added)events.push({text:names[r]+' · 可選「'+title+'」',roles:['admin',r]})
   }
   views[r]=current;lastViews[r]={current,signature}
 }
 if(events.length||Object.keys(views).length)pending.push({t,views,events})
 scheduleWrite()
}
function flow(title,description,buttons,items=[]){
 const dialog=$('roomFlow')
 $('flowTitle').textContent=title;$('flowText').textContent=description;$('flowError').textContent=''
 $('flowButtons').replaceChildren();$('flowItems').replaceChildren()
 function add(container,spec){
   const b=document.createElement('button');b.textContent=spec.text;if(spec.primary)b.classList.add('primary')
   b.onclick=async()=>{
     const all=[...dialog.querySelectorAll('button')];all.forEach(x=>x.disabled=true)
     try{await spec.run()}catch(e){$('flowError').textContent=e.message||'儲存失敗，請重試。'}
     finally{all.forEach(x=>x.disabled=false)}
   };container.append(b)
 }
 for(const spec of items)add($('flowItems'),spec)
 for(const spec of buttons)add($('flowButtons'),spec)
 if(!dialog.open)dialog.showModal()
}
function enterGame(){
 $('roomFlow').close();document.querySelector('main').inert=false;document.querySelector('header').inert=false
 closed=false;startClock();render()
}
async function startFresh(){
 archive=await createArchive()
 localStorage.setItem(latestKey,archive.code)
 s=fresh();knownIdentity.clear();activeDecision=null;seatKey='';forcedSeat='';shownEndings.clear();endingAt=null;gameStart=null;history=[];paused=false;picking='';lastViews={};lastActors={};lastGameLog=null
 pending=[];lastUi='';$('pair').checked=false
 save();enterGame();capture('建立單人測試')
}
function confirmClose(restart){
 if(closed)return
 flow(restart?'結束本局並開始新測試？':'要結束這次測試嗎？','確認後，四個虛擬角色與遊戲計時將停止。下一步可選擇是否儲存本局回放。',[
   {text:'繼續本局',run:()=>$('roomFlow').close()},
   {text:'結束測試',primary:true,run:async()=>{
     closed=true;clearInterval(clockTimer);save()
     const end=Date.now()
     try{await writeQueue
       const event={t:end,views:{},events:[{text:'管理員結束測試',roles:['admin']}]}
       pending.push(event)
       try{await writePending({end,gameStart,title:s.end||'管理員提前結束'})}
       catch(e){pending=pending.filter(f=>f!==event);throw e}
     }catch(e){closed=false;startClock();throw e}
     selectingAfterClose=restart;picking='';$('confirm').close()
     document.querySelector('main').inert=true;document.querySelector('header').inert=true
     draftPrompt(archive)
   }}
 ])
}
function archiveTime(a){
 const wall=new Intl.DateTimeFormat('zh-HK',{timeZone:'Asia/Hong_Kong',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(a.start)
 return wall+' · '+fmt(Math.max(0,Math.round((a.end-a.start)/1000)))
}
function openSaved(a){
 window.location.assign('replay.html?id='+encodeURIComponent(a.code))
}
async function finishedDraft(a,saved){
 const current=localStorage.getItem(latestKey)===a.code
 if(current){localStorage.removeItem(key);localStorage.setItem(latestKey,'lobby')}
 if(selectingAfterClose&&current){selectingAfterClose=false;await startFresh();return}
 if(saved)flow('已儲存本局回放',a.title+' · '+archiveTime(a),[
   {text:'返回',run:()=>closed?lobby():$('roomFlow').close()},
   {text:'開啟回放',primary:true,run:()=>openSaved(a)}
 ])
 else if(closed)await lobby();else await library()
}
function draftPrompt(a){
 flow('要儲存本局回放嗎？',a.title+' · '+archiveTime(a)+' · 四個虛擬角色。草稿會在結束後保留 24 小時。',[
   {text:'稍後決定',run:()=>closed?lobby():library()},
   {text:'捨棄回放',run:async()=>{await discardDraft(a.code);await finishedDraft(a,false)}},
   {text:'儲存回放',primary:true,run:async()=>{await saveReplay(a.code);await finishedDraft(a,true)}}
 ])
}
async function library(){
 const items=await listArchives()
 flow('我的回放',items.length?'本機記錄 · 香港時間':'本機暫時沒有已儲存的回放。',[
   {text:'返回',run:()=>closed?lobby():$('roomFlow').close()},
   {text:'匯入回放檔案',run:()=>location.assign('replay.html')}
 ],items.map(a=>({text:(a.status==='draft'?'待儲存 · ':'')+archiveTime(a)+' · '+a.title,
   run:()=>a.status==='draft'?draftPrompt(a):openSaved(a)})))
}
function lobby(){
 selectingAfterClose=false
 flow('單人全流程測試','測試已結束，計時與角色模擬已停止。',[
   {text:'我的回放',run:library},{text:'開始新測試',primary:true,run:startFresh}
 ])
}
$('roomFlow').addEventListener('cancel',e=>{if(closed)e.preventDefault()})
async function initialize(){
 const id=localStorage.getItem(latestKey)
 await listArchives()
 if(id){
   if(id==='lobby'){lobby();return}
   archive=await getArchive(id)
   if(archive?.status==='draft'){draftPrompt(archive);return}
   if(!archive||archive.status==='saved'){localStorage.removeItem(key);localStorage.setItem(latestKey,'lobby');lobby();return}
 }else{
   archive=await createArchive();localStorage.setItem(latestKey,archive.code)
 }
 lastGameLog=s.log[0];enterGame();capture(s.ready?'從目前測試狀態開始記錄':'建立單人測試')
}
// A single editing tab keeps the simulator's local state and recording in the same order.
async function boot(){
 try{
   if(!navigator.locks){await initialize();return}
   await navigator.locks.request('second-line-solo-director',{ifAvailable:true},async lock=>{
     if(!lock){
       flow('另有測試頁面開啟','請使用原來的分頁操作，或關閉它後重新進入。',[
         {text:'重新進入',run:()=>location.reload()},{text:'查看回放',run:library}
       ]);return
     }
     await initialize()
     await new Promise(resolve=>window.addEventListener('pagehide',resolve,{once:true}))
   })
 }catch(e){
   closed=true;clearInterval(clockTimer)
   flow('無法載入本機回放空間','請確認瀏覽器允許此網站儲存資料，再重試。',[
     {text:'重試',primary:true,run:()=>location.reload()}
   ])
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
boot()
