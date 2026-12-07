import {offerWording} from './offer-wording.mjs?v=2'
import {createEnding} from './ending.mjs?v=2'
'use strict';
const api='https://second-line-live.stormylotus11.chatgpt.site/room';
const $=id=>document.getElementById(id),names={boy:'男孩',worker:'工人',driver:'司機',guard:'聯防'};
const params=new URLSearchParams(location.search),storeKey='second-line-live-v1';
function stored(key){
 try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}
}
let session=stored(storeKey),view=null,watch=null,picking=false,focused=false;
const palette={boy:'#202020',worker:'#197847',driver:'#ae3532',guard:'#244877'};
const recordModule=import('./live-record.mjs');
let stopped=false, terminal=false, shutting=false, acknowledged='', paintJob=0;
let shownRequest=null, displayed=null, recordBusy=false;
let chosenPlayer=null,lastInjury=false,actionSignature='',reviewMode=false;
let gps='等待定位',sync='',received=0,lastStamp=-1,polling=false,pending=false,noticeTimer,rosterKey='',actionKey='';
const join=$('join'),inviteCode=(params.get('room')||'').trim().toUpperCase();
const preview = $('map-preview');
const previewMap = $('preview-map');
const previewSurface = $('preview-surface');
const previewButton = $('preview-fullscreen');
function showPreviewFullscreen(expanded) {
  previewSurface.classList.toggle('is-fullscreen', expanded);
  previewButton.textContent = expanded ? '退出全螢幕' : '全螢幕預覽';
  previewButton.setAttribute('aria-pressed', String(expanded));
  if (!expanded && document.fullscreenElement === previewSurface) {
    document.exitFullscreen().catch(() => {});
  }
}
preview.addEventListener('toggle', () => {
  if (preview.open && !previewMap.hasAttribute('src')) previewMap.src = previewMap.dataset.src;
  if (!preview.open) showPreviewFullscreen(false);
});
previewButton.addEventListener('click', () => {
  const expanded = !previewSurface.classList.contains('is-fullscreen');
  showPreviewFullscreen(expanded);
  if (expanded && document.fullscreenEnabled && previewSurface.requestFullscreen) {
    previewSurface.requestFullscreen().then(() => {
      if (!previewSurface.classList.contains('is-fullscreen')) return document.exitFullscreen();
    }).catch(() => {});
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) showPreviewFullscreen(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.fullscreenElement) showPreviewFullscreen(false);
});
join.elements.code.value=inviteCode;
join.elements.code.addEventListener('input',()=>{join.elements.code.value=join.elements.code.value.toUpperCase().trim()});
if(/^[A-F0-9]{8}$/.test(inviteCode)){
 $('codeField').hidden=true;$('invited').hidden=false;$('invited').textContent='房間 '+inviteCode;
 $('join-help').textContent=params.has('watch')?'輸入暱稱後，以觀察席身份進房。':'輸入暱稱後進房，等候管理員分配角色。';
 if(params.has('watch'))$('entry-title').textContent='加入觀察席';
}
function fold(open){scheduleShown();$('sheet').hidden=!open;$('fold').setAttribute('aria-expanded',String(open));$('chevron').textContent=open?'⌄':'⌃'}
$('fold').onclick=()=>fold($('sheet').hidden);
$('back').onclick=()=>$('decision').close();
$('decision').addEventListener('close',()=>{chosenPlayer=null;reviewMode=false});
function details(title,body,buttons=[]){
 $('dialog-title').textContent=title;$('detail').textContent=body;$('back').textContent='返回地圖';
 $('decision-actions').replaceChildren(...buttons.map(([text,fn])=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b}));
 if(!$('decision').open)$('decision').showModal()
}
function describe(m){return [m.name+' · '+(names[m.role]||'待命'),m.status,m.last?'定位 '+Math.max(0,Math.floor((view.now-m.last)/1000))+' 秒前 · ±'+Math.round(m.acc)+' 米':'等待定位'].join('　')}
function inspect(m){if(m){chosenPlayer=m.id;details('玩家狀態',describe(m))}}
function review(){
 reviewMode=true;
 const info=view.roster.filter(x=>['boy','guard'].includes(x.role)).map(describe);
 const event=view.log?.find(x=>x.line.includes('申請裁判復核'));
 if(event)info.unshift('申請時間 '+new Date(event.t).toLocaleTimeString());
 details('現場抓捕復核',info.join('\n\n'),[['駁回復核',()=>submitDecision('dismiss')],['核對後繼續',()=>{reviewMode=false;details('確認結束本局？','此操作將判定男孩被抓獲，並結束全員主線。',[['確認現場抓獲',()=>submitDecision('approve')]])}]])
 if(view.evidence){const img=document.createElement('img');img.alt='復核照片';img.style.maxWidth='100%';img.src=view.evidence;$('decision-actions').prepend(img)}
}
function addPhotoInput(){
 const input=document.createElement('input');input.type='file';input.accept='image/*';input.id='reviewPhoto';input.setAttribute('aria-label','現場照片（可選）');$('decision-actions').prepend(input)
}
async function sendReview(){
 const f=$('reviewPhoto')?.files[0];let photo=null
 if(f){try{const bm=await createImageBitmap(f);const c=document.createElement('canvas');c.width=Math.min(640,bm.width);c.height=Math.round(c.width*bm.height/bm.width);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);photo=c.toDataURL('image/jpeg',.60);bm.close();if(photo.length>220000)throw Error()}catch{say('照片無法讀取，請另選一張。');return}}
 $('decision').close();act('review',{photo})
}
function submitDecision(a){$('decision').close();act(a)}
if(params.get('watch'))join.querySelector('button').textContent='加入觀察席';
function say(text){$('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',4500)}
function escapeText(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function call(body,identity=session){
 let res;try{res=await fetch(api,{method:'POST',body:JSON.stringify({...identity,...body}),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000)})}catch{throw Error('暫時無法連線，請檢查網絡後重試。')}
 const data=await res.json();if(!res.ok)throw Object.assign(Error(data.error||'連接失敗'),{status:res.status});return data;
}
function enter(s,fromLogin=true){session=s;startScreenJournal(s,fromLogin);localStorage.setItem(storeKey,JSON.stringify(s));$('entry').hidden=true;$('game').hidden=false;
 preview.open=false;showPreviewFullscreen(false);previewMap.removeAttribute('src');$('atlas').src='./geo.html?embed=1&field=1&live=1&v=6';$('identity').textContent='房間 '+s.code;$('goal').textContent='正在恢復房間…';refresh()}
async function login(create){
 if(pending)return;pending=true;$('join-error').textContent='正在連接房間…';
 try{const code=join.elements.code.value.trim().toUpperCase(),saved=stored('second-line-key-'+code);
 const s={token:!create&&saved?saved:crypto.randomUUID(),code};
 if(!create&&!join.elements.name.value.trim())throw Error('請輸入暱稱。');
 if(create)s.code=(await call({op:'create'},s)).code;
 else {
   const result=await call({op:'join',name:join.elements.name.value,invite:params.get('watch')},s);
   if(result.closed)throw Error('這個房間已關閉。');
 }
 localStorage.setItem('second-line-key-'+s.code,JSON.stringify(s.token));enter(s);
 }catch(e){$('join-error').textContent=e.message}finally{pending=false}
}
join.onsubmit=e=>{e.preventDefault();login(false)};$('create').onclick=()=>login(true);
let delegatedPin=null;
function mapUpdate(){if(!view)return;const doFocus=!focused&&view.actors.some(a=>a.own||view.roster);if(doFocus)focused=true;
 $('atlas').contentWindow?.postMessage({type:'field',actors:view.actors,targets:view.targets,guard:view.role==='guard',staff:!!view.roster,now:view.now,pick:picking?'rendezvous':false,focus:doFocus},location.origin)}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==$('atlas').contentWindow)return;
 if(e.data?.type==='field-ready'){focused=false;mapUpdate()}
 if(e.data?.type==='inspect-player')inspect(view?.roster?.find(m=>e.data.label===m.name+' · '+({driver:'出租車司機',guard:'聯防隊員'}[m.role]||names[m.role])));
 if(e.data?.type==='map-note'){$('response').textContent=e.data.text;fold(true)}
 if(e.data?.type==='field-pick'&&picking)act('pin',{p:e.data.p,...(delegatedPin||{})});
});
function pickMode(on){if(!on)delegatedPin=null;picking=on;$('response').textContent=on?'拖曳地圖，將中心十字對準約定地點。':'';mapUpdate();drawActions(view);fold(true)}
function controls(actions){
 const key=JSON.stringify(actions);if(key===actionKey)return;actionKey=key;
 $('actions').replaceChildren(...actions.map(([a,l])=>{
 const b=document.createElement('button');b.textContent=l;
 b.onclick=()=>{
  if(a==='pin')pickMode(true);
  else if(a==='cancelPin')pickMode(false);
  else if(a==='savePin')$('atlas').contentWindow.postMessage({type:'pin-submit'},location.origin);
  else if(a==='begin'){
   const missing=Object.keys(names).filter(role=>!view.roster.some(m=>m.role===role));
   if(!missing.length){act('begin');return}
   details('人未到齊，現在開局？',view.roster.length+'/4 名玩家已分配角色。空缺：'+missing.map(r=>names[r]).join('、')+'。開局後立即計時，本房間將停止接收新玩家。',[['確認提前開局',()=>{$('decision').close();act('begin',{confirmMissing:missing})}]])
  }
  else if(a==='viewPort')focusPort();
  else if(a==='viewCargo'||a==='viewDelivery'||a==='viewCargoAll')focusTask(a==='viewCargo'?'cargo':a==='viewCargoAll'?'cargoAll':'delivery');
  else if(decisionGuide(a,view.role))confirmChoice(a,l);
  else if(a==='reviewDetails')review();
  else if(a==='fieldReview'){details('現場復核','僅在現場已發現男孩、需要裁判核對時提交。',[['提交復核申請',sendReview]]);addPhotoInput()}
  else if(a==='caught'||a==='catch')details('現場確認抓獲','請核對現場身份，確認後本局主線結束。',[['確認已抓獲',()=>submitDecision(a)]]);
  else act(a)
 };return b}));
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
function confirmChoice(id,label){
 details(label,decisionGuide(id,view.role),[[id==='cargo'?'選定貨運':label,()=>submitDecision(id)]])
}
function focusPort(){const atlas=$('atlas');atlas.contentWindow.postMessage({type:'view-port-target'},location.origin)}
function focusTask(kind){$('atlas').contentWindow?.postMessage({type:'view-task-target',kind},location.origin)}
function showIdentity(){
 if(!view?.identityCard)return
 details('你是'+view.title,view.identityCard,[[view.started?'查看當前任務':'我知道了，查看起點',()=>$('decision').close()]])
}
$('role-card').onclick=()=>{$('settings').close();showIdentity()}
const seenGuides=new Set()
function noticeOnce(v,tag,show){
 const key='sz-guide-'+session.code+'-'+v.role+'-'+tag
 if(seenGuides.has(key)||stored(key)||document.querySelector('dialog[open]'))return
 seenGuides.add(key);try{localStorage.setItem(key,'true')}catch{}
 show()
}
function playerGuide(v){
 $('role-card').hidden=!v.identityCard
 if(!v.identityCard||v.paused||v.settlement)return
 if(v.end){
  if(!(v.won&&v.role==='boy'))noticeOnce(v,'end-'+v.end+'-'+(v.catchCount||0),()=>details('本局結束',v.task+(v.role==='driver'&&v.result?'　你的個人結果：'+v.result:'')))
  return
 }
 noticeOnce(v,'identity',showIdentity)
 if(v.atPort)noticeOnce(v,'delivery',()=>details('已抵達交付區，追捕結束','請繼續前往地圖上的「抵港確認區」。抵達後才算通關，倒數仍在繼續。',[['查看抵港確認區',()=>{$('decision').close();focusPort()}]]))
}
function drawActions(v){
 let actions=v.actions.filter(([a])=>a!=='review').map(([a,label])=>[a,a==='wireCross'?'支付 30 元並通過':label]);
 if(picking&&!actions.some(([a])=>a==='pin')&&!(delegatedPin&&v.director?.some(row=>row.choices.some(([a])=>a==='pin')))){picking=false;mapUpdate()}
 if(v.atPort&&!v.end&&!v.paused)actions.push(['viewPort','查看抵港確認區']);
 if(!v.end&&!v.paused&&v.role==='driver'){
  if(v.targets?.some(x=>x[1].startsWith('貨運點 ')))actions.push(['viewCargo','查看貨運點'])
  if(v.targets?.some(x=>x[1]==='福田口岸交付區'))actions.push(['viewDelivery','查看交付區'])
 }
 if(v.role==='admin'&&!v.end&&!v.paused&&v.targets?.some(x=>x[1].startsWith('貨運點 '))){actions.push(['viewCargoAll','查看全部貨運點']);if(v.targets.some(x=>x[1].includes('（當前）')))actions.push(['viewCargo','查看當前貨運點'])}
 if(picking)actions=[['cancelPin','取消'],['savePin','確認約在這裡']];
 if(v.role==='guard'&&v.actions.some(([a])=>a==='review'))actions.push(['fieldReview','現場復核']);
 if(v.role==='admin'&&!v.started&&v.roster.length&&v.roster.every(x=>names[x.role]))actions.push(['begin',v.roster.length<4?'提前開始遊戲':'確認就位，開始遊戲']);
 if(v.role==='admin'&&v.review&&!v.end)actions.push(['reviewDetails','1 項待裁定']);
 controls(actions)
}
function renderDirector(staff,rows){
 let panel=staff.querySelector('.director')
 if(!rows){panel?.remove();return}
 if(!panel){
  panel=document.createElement('details');panel.className='director';panel.open=true
  const title=document.createElement('summary');title.textContent='代玩家選擇';panel.append(title);staff.prepend(panel)
 }
 for(const row of rows){
  let group=panel.querySelector('[data-seat="'+row.role+'"]')
  if(!group){group=document.createElement('details');group.dataset.seat=row.role;group.append(document.createElement('summary'),document.createElement('div'));panel.append(group)}
  group.firstChild.textContent=names[row.role]+' · '+row.money+' 元 · '+row.task
  const signature=JSON.stringify(row.choices)
  if(group.dataset.choices===signature)continue
  group.dataset.choices=signature
  const buttons=row.choices.map(([id,title,offered])=>{
   const b=document.createElement('button');b.textContent=title+(offered?'':'（手動觸發）')
   b.onclick=()=>{
    const extra={asRole:row.role,choiceTitle:title}
    if(id==='pin'){delegatedPin=extra;pickMode(true);return}
    details('代'+names[row.role]+'選擇',title,[['確認選擇',()=>{$('decision').close();act(id,extra)}]])
   };return b
  })
  group.lastChild.replaceChildren(...(buttons.length?buttons:['目前沒有待選項']))
 }
}
function staffPanel(v){
 const staff=$('staff');if(!v.roster){staff.replaceChildren();return}
 const key=JSON.stringify(v.roster.map(m=>[m.id,m.role]));const admin=v.role==='admin';
 if(!v.started&&admin&&v.roster.length>0){
 if(rosterKey!==key){rosterKey=key;
 const waiting=v.roster.filter(m=>m.role==='waiting');const defaults={};
 for(const role of Object.keys(names))defaults[role]=v.roster.find(m=>m.role===role)?.id;
 for(const role of Object.keys(names))if(!defaults[role])defaults[role]=waiting.shift()?.id;
 staff.innerHTML='<details open><summary>分配角色</summary>'+Object.entries(names).map(([r,n],i)=>'<label>'+n+'<select data-role="'+r+'"><option value="">空缺</option>'+v.roster.map((m,j)=>'<option value="'+m.id+'" '+(m.id===defaults[r]?'selected':'')+'>'+escapeText(m.name)+'</option>').join('')+'</select></label>').join('')+'<button id="assign">確認角色分配</button></details>';const selects=[...staff.querySelectorAll('select')];
 // Swap the other assignment when a player is selected, so all four roles stay unique.
 for(const sel of selects){sel.dataset.previous=sel.value;sel.onchange=()=>{const other=sel.value&&selects.find(x=>x!==sel&&x.value===sel.value);if(other){other.value=sel.dataset.previous;other.dataset.previous=other.value}sel.dataset.previous=sel.value}}
 $('assign').onclick=()=>act('assign',{ids:[...staff.querySelectorAll('select')].map(n=>n.value)})}return}
 const keyList='list:'+v.roster.map(m=>m.id).join(',');
 if(rosterKey!==keyList){
  rosterKey=keyList;
  staff.innerHTML='<details id="players"><summary></summary><div></div></details><details class="events"><summary>事件記錄</summary><div></div></details>';
  $('players').open=!v.started;
  const list=$('players').querySelector('div');
  for(const m of v.roster){const b=document.createElement('button');b.className='roster-line';b.dataset.id=m.id;b.onclick=()=>inspect(view.roster.find(x=>x.id===m.id));list.append(b)}
 }
 renderDirector(staff,v.director);
 const stale=v.roster.filter(m=>!m.last||v.now-m.last>20000).length;
 $('players').querySelector('summary').textContent=v.roster.length+' 人在局'+(stale?' · '+stale+' 人定位待更新':'');
 for(const b of staff.querySelectorAll('[data-id]')){const m=v.roster.find(x=>x.id===b.dataset.id);b.textContent=describe(m)}
 const log=staff.querySelector('.events'),last=v.log?.map(e=>e.t+e.line).join('|')||'';
 log.hidden=!last;
 if(log.dataset.last!==last){log.dataset.last=last;log.querySelector('div').replaceChildren(...(v.log||[]).map(e=>{const p=document.createElement('p');p.textContent=new Date(e.t).toLocaleTimeString()+'　'+offerWording(e.line);return p}))}
 if(chosenPlayer){const m=v.roster.find(x=>x.id===chosenPlayer);if(m)$('detail').textContent=describe(m)}
 if(reviewMode&&!v.review)$('decision').close()
}
const ending = createEnding();
let presentedEnding='',presentedOffer=''
function endingControls(v){
 const back=['返回地圖',()=>ending.close()];
 if(v.role!=='admin')return [back];
 return [back,['儲存本局回放',()=>{ending.close();confirmClose(true)}],
  ['關閉房間',()=>{ending.close();confirmClose()}]];
}
function showResult(v,celebrate=false){
 for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close();
 ending.show(v.settlement,endingControls(v),celebrate);
}
function presentResult(v){
 if(!v.end){if(presentedEnding)ending.close();presentedEnding='';return}
 if(!v.settlement||document.hidden||terminal)return;
 const key=JSON.stringify([session.code,v.started,v.end,v.catchCount]);
 if(presentedEnding===key)return;
 presentedEnding=key;
 showResult(v,v.role==='boy'&&v.won);
}
function driverNotice(v){
 const bribe=v.role==='driver'&&v.actions.some(([id])=>id==='bribe')
 const priority=!!names[v.role]&&v.actions.some(([id])=>['bribe','take','yes','no','board','ride','pay','gift','charge','cover','deliver','cancelPickup'].includes(id)||id.startsWith('choose'))
 $('card').classList.toggle('priority-choice',priority)
 const dialog=$('decision')
 if(!bribe){
  if(dialog.open&&dialog.dataset.offer==='bribe')dialog.close()
  delete dialog.dataset.offer;presentedOffer=''
  return
 }
 const key=session.code+v.started
 if(presentedOffer===key||document.querySelector('dialog[open]'))return
 presentedOffer=key
 dialog.dataset.offer='bribe'
 details('聯防想用 50 元收買你','聯防要你透露男孩是否在車上。收下這筆錢，男孩就會失去你的庇護。你也可以拒絕，照約定送他到交付區。',v.actions.filter(([id])=>id==='bribe'||id==='hide').map(([id,label])=>[label,()=>{dialog.close();act(id)}]));$('back').textContent='稍後決定'
}
$('decision').addEventListener('close',()=>{delete $('decision').dataset.offer})

function receive(v){
 if(v.closed){endRoom(v);return}
 if(stopped||!v.role||v.now<lastStamp)return;const previousEnd=view?.end;lastStamp=v.now;view=v;received=Date.now();sync='進度已同步';
 $('identity').textContent=v.title;$('identity').style.setProperty('--role',v.actors.find(a=>a.own)?.color||palette[v.role]||'#656359');
 $('goal').textContent=v.roster?(v.end?'主線結束 · '+v.end:v.paused?'遊戲已暫停':v.started?(v.review?'有待裁定事項':v.cargoProgress||v.roster.length+' 名玩家 · 查看狀態'):'房間 '+session.code+' · '+v.roster.length+'/4 人已進房'):v.task;
 const signature=JSON.stringify([!!v.started,v.task,v.actions,!!v.review,v.end]);
 if(signature!==actionSignature){actionSignature=signature;fold(v.role==='admin'||!(v.roster&&v.started&&!v.review&&!v.end));$('response').textContent=''}
 if(!previousEnd&&view.end&&$('decision').open&&$('dialog-title').textContent!=='本局結束')$('decision').close();
 if(!view.end&&$('decision').open&&$('dialog-title').textContent==='本局結束')$('decision').close();
 if(v.injured&&!lastInjury){$('response').textContent='男孩已受傷 · 通過鐵絲網已付 30 元。庇護期間仍可能短暫暴露。';lastInjury=true}
 $('lobby-tools').hidden=v.role!=='admin'||!!v.started;
 $('lobby-help').textContent=v.role==='admin'&&!v.started?(v.roster.length?'確認在場玩家的角色後開局。':'將邀請連結傳給四位玩家。'):'';
 drawActions(v);staffPanel(v);mapUpdate();clock();driverNotice(v);playerGuide(v);scheduleShown();
 if(v.settlement&&!$('view-ending')){
  const button=document.createElement('button');button.id='view-ending';button.type='button';button.textContent='查看結算';
  button.onclick=()=>showResult(view);$('actions').append(button);
 }
 presentResult(v);$('observe').hidden=v.role!=='admin';
 if(names[v.role]&&!v.end&&watch===null)locate();if((v.end||!names[v.role])&&watch!==null){navigator.geolocation.clearWatch(watch);watch=null}
}
function format(ms){let s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function clock(){if(!view)return;const elapsed=Date.now()-received,v=view;
 $('time-label').hidden=!v.started||!!v.end;
 $('time-label').textContent=v.paused?'已暫停':'剩餘時間';
 $('clock').textContent=v.end?'已結算':v.started?format((v.remainingMs??(v.started+7200000-v.now))-(v.paused?0:elapsed)):'等待開局';
 $('meta').textContent=[v.money!=null?v.money+' 元':'',v.injured?'男孩受傷':'',v.vehicleCover?'隨車庇護':v.shield!=null?(v.covering?'庇護中 ':'庇護可用 ')+format(v.shield-(v.covering&&!v.paused?elapsed:0)):'',v.result,v.feedback].filter(Boolean).join('　');
 $('status').textContent=[sync,names[v.role]?(v.actors.find(a=>a.own)&&v.now+elapsed-v.actors.find(a=>a.own).time>20000?'上次定位 '+Math.floor((v.now+elapsed-v.actors.find(a=>a.own).time)/1000)+' 秒前':gps):''].filter(Boolean).join(' · ')}
async function act(action,extra={}){if(pending||stopped||shutting)return;pending=true;
 $('response').textContent='正在提交…';
 try{const payload={op:'action',action,nonce:crypto.randomUUID(),...extra};
 let next;try{next=await call(payload)}catch(e){
   if(stopped||shutting||e.status&&e.status<500)throw e;
   next=await call(payload);
 }if(action==='pin'){picking=false;delegatedPin=null}receive(next);if(stopped)return;if(action==='wireCross')$('response').textContent='已確認翻網入關。';else if(action.startsWith('inspect'))$('response').textContent=next.feedback||'查驗已完成。';else if(action==='deliver')$('response').textContent='交貨完成 +20 元'+(next.money!=null?' · 累計 '+next.money+' 元':'');else $('response').textContent=action==='pin'?'約定地點已同步給兩人。':'操作已確認。'}
 catch(e){$('response').textContent=action==='review'?'當前無法提交復核，請與裁判聯繫。':e.message;refresh()}finally{pending=false}}
async function refresh(){if(!session||polling||stopped||shutting)return;polling=true;try{receive(await call({op:'state'}))}
 catch(e){if([403,404,410].includes(e.status)){endRoom({closed:true,expired:true});return}if(stopped)return;sync='等待重新連接';$('status').textContent=sync;clock()}finally{polling=false}}
async function fix(p){if(!session||view?.end||!names[view?.role]||stopped||shutting)return;try{receive(await call({op:'fix',p:[p.coords.latitude,p.coords.longitude],acc:p.coords.accuracy,time:p.timestamp}));gps='定位 ±'+Math.round(p.coords.accuracy)+' 米';clock()}catch(e){gps='定位待同步';clock()}}
const opts={enableHighAccuracy:true,maximumAge:0,timeout:15000};
function geoError(e){gps=e.code===1?'請允許瀏覽器定位，再點刷新':'等待新的定位';clock()}
function locate(force=false){if(!navigator.geolocation){gps='此裝置未支援定位';return}
 if(document.hidden||stopped||shutting||view?.end)return;
 if(force&&watch!==null){navigator.geolocation.clearWatch(watch);watch=null}
 if(watch===null)watch=navigator.geolocation.watchPosition(fix,geoError,opts);if(force)navigator.geolocation.getCurrentPosition(fix,geoError,opts)}
function resume(){if(!session||stopped||shutting)return;sync='正在同步進度';clock();refresh();if(names[view?.role]&&!view?.end){gps='正在重新定位';clock();locate(true)}}
$('refresh').onclick=resume;document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});window.addEventListener('pageshow',resume);window.addEventListener('online',resume);
$('menu').onclick=()=>{$('roomCode').textContent='房間號 '+session.code;$('leave').disabled=false;$('leave').textContent=!view?'返回入口':view.role==='admin'?'退出房間':!view.started?'退出並釋放席位':'暫離房間';$('settings').showModal()};$('close').onclick=()=>$('settings').close();
async function invite(observer){const u=new URL(location.href);u.search='';u.searchParams.set('room',session.code);if(observer)u.searchParams.set('watch',view.invite);try{await navigator.clipboard.writeText(u.href);say('邀請連結已複製')}catch{$('roomCode').textContent=u.href;if(!$('settings').open)$('settings').showModal();say('請選取並複製邀請連結。')}}
$('lobby-invite').onclick=()=>invite(false);$('invite').onclick=()=>invite(false);$('observe').onclick=()=>invite(true);$('leave').onclick=()=>{if(view?.role==='admin'){confirmClose();return}if(!view||view.started){returnHome();return}
 $('settings').close();
 details('退出等候室？','你的席位將開放給其他玩家。開局前，你可以用邀請連結重新加入。',[['確認退出',async()=>{
  try{await call({op:'leaveLobby'});returnHome()}catch(e){$('decision').close();say(e.message);refresh()}
 }]])};
const syncTimer=setInterval(()=>{if(!document.hidden)refresh()},3000);
const fixTimer=setInterval(()=>{if(!document.hidden&&!stopped&&!shutting&&names[view?.role]&&!view.end&&navigator.geolocation)navigator.geolocation.getCurrentPosition(fix,geoError,opts)},12000);
const clockTimer=setInterval(clock,1000);


function syncMapInsets(){
 if(!view)return;
 const bottom=innerHeight-$('card').getBoundingClientRect().top;
 const top=$('game').querySelector('header').getBoundingClientRect().bottom;
 $('atlas').contentWindow?.postMessage({type:'map-insets',bottom,top},location.origin)
}
new ResizeObserver(syncMapInsets).observe($('card'));
$('atlas').addEventListener('load',syncMapInsets);

// Persist changes in what the player actually sees, independently of polling.
let screenQueue=[],screenKey='',screenBusy=false,lastScreen='',screenPaint=0
function startScreenJournal(identity,fromLogin){
 screenKey='sz-room-screens-'+identity.code
 screenQueue=stored(screenKey)||[]
 if(fromLogin&&!$('entry').hidden&&!document.hidden){
  const entry={title:'進入二線關',body:$('entry').innerText,buttons:[...$('entry').querySelectorAll('button')].filter(n=>n.getClientRects().length).map(n=>n.innerText),clock:'',running:false}
  enqueueScreen(entry,JSON.stringify(entry))
 }
}
function saveScreens(){try{localStorage.setItem(screenKey,JSON.stringify(screenQueue))}catch{}}
function enqueueScreen(screen,signature){
 if(signature===lastScreen||!screenKey)return
 lastScreen=signature;screenQueue.push({id:crypto.randomUUID(),at:Date.now(),screen});saveScreens()
}
function captureScreen(){
 if(!session||!view||document.hidden||(!names[view.role]&&view.role!=='waiting'))return
 const dlg=[...document.querySelectorAll('dialog[open]')].at(-1)
 const visible=node=>node&&node.getClientRects().length
 const title=(dlg?.querySelector('h1,h2')?.innerText||$('goal').innerText||'遊戲地圖').trim()
 const root=dlg||$('game')
 const body=dlg?[...dlg.querySelectorAll('p,details[open],label,dt,dd')].filter(visible).map(n=>n.innerText):['identity','meta','response','status','notice'].map($).filter(visible).map(n=>n.innerText)
 const buttons=[...root.querySelectorAll('button,summary')].filter(visible).map(n=>n.innerText.trim()||n.getAttribute('aria-label')).filter(Boolean)
 const screen={title,ending:dlg?.dataset.ending,body:body.filter(Boolean).join('\n').slice(0,8000),buttons,clock:dlg?'':$('clock').innerText,running:!dlg&&!!view.started&&!view.paused&&!view.end}
 const signature=JSON.stringify([title,screen.body.replace(/(庇護中 )\d+:\d+/g,'$1計時').replace(/上次定位 \d+ 秒前/g,'上次定位逾時'),buttons,screen.running,screen.running?'':screen.clock])
 enqueueScreen(screen,signature)
 flushScreens()
}
async function flushScreens(){
 if(screenBusy||!names[view?.role]||!screenQueue.length)return
 screenBusy=true
 const batch=screenQueue.slice(0,12)
 try{
  const response=await call({op:'screens',screens:batch})
  if(response.ack){screenQueue.splice(0,batch.length);saveScreens()}
 }catch{ return }finally{screenBusy=false}
 if(screenQueue.length)flushScreens()
}
function queueScreen(){
 if(screenPaint||document.hidden||!session)return
 screenPaint=requestAnimationFrame(()=>{screenPaint=requestAnimationFrame(()=>{screenPaint=0;captureScreen()})})
}
new MutationObserver(queueScreen).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['open','hidden','disabled']})
document.addEventListener('click',captureScreen,true)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueScreen()})
// Confirm exposure only after the role's task and options have had a paint
// opportunity in a visible tab. A state fetch on a background phone is not a view.
function scheduleShown(){
 cancelAnimationFrame(paintJob);
 if(stopped||document.hidden||!view?.promptKey||!names[view.role])return;
 const v=view;
 paintJob=requestAnimationFrame(()=>{paintJob=requestAnimationFrame(()=>{
  if(stopped||document.hidden||view?.promptKey!==v.promptKey||v.promptKey===acknowledged)return;
  if(document.querySelector('dialog[open]')||$('sheet').hidden&&v.actions.length)return;
  if(displayed?.signature!==v.promptKey)displayed={signature:v.promptKey,shownAt:Date.now(),nonce:crypto.randomUUID()};
  reportShown();
 })});
}
async function reportShown(){
 if(shownRequest||!displayed||stopped||shutting)return;
 const record=displayed;
 shownRequest=record;
 try{
  const response=await call({op:'shown',...record});
  if(response.closed){endRoom(response);return}
  if(response.ack){acknowledged=record.signature;if(displayed===record)displayed=null}
 }catch{/* The next visible state poll retries an unconfirmed receipt. */}
 finally{shownRequest=null;if(displayed&&displayed!==record&&!stopped)scheduleShown()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleShown()});
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',scheduleShown);

function haltSync(){
 stopped=true;
 clearInterval(syncTimer);clearInterval(fixTimer);clearInterval(clockTimer);
 cancelAnimationFrame(paintJob);displayed=null;
 if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null}
}
function returnHome(){
 haltSync();localStorage.removeItem(storeKey);location.replace(location.pathname);
}
function recordButton(label,handler,primary=false){
 const b=document.createElement('button');b.type='button';b.textContent=label;
 if(primary)b.className='primary';
 b.onclick=async()=>{
  if(recordBusy)return;
  recordBusy=true;
  const buttons=[...$('record-dialog').querySelectorAll('button')];
  buttons.forEach(el=>el.disabled=true);$('record-status').textContent='';
  try{await handler()}catch(e){$('record-status').textContent=e.message||'未能完成，請重試。'}
  finally{recordBusy=false;buttons.forEach(el=>el.disabled=false)}
 };
 return b;
}
function recordDialog(title,body){
 const dlg=$('record-dialog');
 $('record-title').textContent=title;$('record-body').textContent=body;
 $('record-list').replaceChildren();$('record-actions').replaceChildren();$('record-status').textContent='';
 if(!dlg.open)dlg.showModal();
}
function confirmClose(saveIntent=false){
 if(shutting||stopped)return;
 $('settings').close();
 recordDialog(saveIntent?'要關閉房間並處理回放嗎？':'要關閉房間嗎？','關閉後，全員結束本局，定位與房間同步會停止。接下來可選擇是否儲存回放。');
 $('record-actions').append(recordButton(view?.end?'返回結算':'繼續遊戲',()=>{if(view?.settlement)showResult(view);else $('record-dialog').close()}),recordButton('關閉房間',async()=>{
  shutting=true;$('record-status').textContent='正在關閉房間…';
  try{const response=await call({op:'close'});if(!response.closed)throw Error('未能關閉房間，請重試。');await endRoom(response)}
  finally{shutting=false}
 },true));
}
async function endRoom(response){
 if(terminal)return;
 terminal=true;haltSync();
 for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close();
 $('game').hidden=true;$('atlas').removeAttribute('src');
 if(response.role==='admin'&&response.archive){
  const mod=await recordModule;mod.rememberArchive(response.archive);
  showArchive(response.archive,true);
 }else if(response.settlement){
  view={...view,role:response.role,end:response.settlement.outcome};
  ending.show(response.settlement,[['返回入口',returnHome]],response.role==='boy'&&response.settlement.outcome==='男孩成功抵港'&&!presentedEnding);
  queueScreen();
 }else{
  recordDialog(response.expired?'房間已過期':'管理員已關閉房間','本局的定位及同步已停止。');
  $('record-actions').append(recordButton('返回入口',returnHome,true));
 }
}

const hkTime=new Intl.DateTimeFormat('zh-HK',{timeZone:'Asia/Hong_Kong',dateStyle:'medium',timeStyle:'medium'});
function archiveDescription(a){
 const elapsed=Math.max(0,Math.floor((a.end-a.start)/1000));
 return [a.title,'房間 '+a.code,hkTime.format(a.start)+'（香港時間）',
  '記錄時長 '+Math.floor(elapsed/60)+' 分 '+elapsed%60+' 秒',
  (a.players||[]).map(p=>names[p.role]||p.role).join('、')].filter(Boolean).join('\n');
}
function openArchive(a){location.assign('./replay.html?id='+encodeURIComponent(a.code))}
function showArchive(a,atEnd=false){
 const finish=()=>atEnd?returnHome():archiveLibrary();
 if(a.status==='discarded'){
  recordDialog('已捨棄本局回放','本局記錄已刪除。');
  $('record-actions').append(recordButton(atEnd?'返回入口':'我的回放',finish,true));return;
 }
 const pending=a.status==='pending';
 recordDialog(pending?'要儲存本局回放嗎？':'已儲存本局回放',archiveDescription(a));
 if(pending){
  $('record-body').textContent+='\n暫存至 '+hkTime.format(a.expires||a.end+86400000)+'。';
  const decide=async op=>{
   $('record-status').textContent=op==='saveReplay'?'正在儲存…':'正在捨棄…';
   const mod=await recordModule;
   const result=await mod.requestArchive(a.code,op);
   if(!result.archive)throw Error('未取得儲存狀態，請重試。');
   showArchive(result.archive,atEnd);
  };
  $('record-actions').append(recordButton('儲存回放',()=>decide('saveReplay'),true),
   recordButton('捨棄回放',()=>decide('discardReplay')),recordButton('稍後決定',finish));
 }else{
  $('record-actions').append(recordButton('開啟回放',()=>{
   if(atEnd)localStorage.removeItem(storeKey);
   openArchive(a);
  },true),recordButton(atEnd?'返回入口':'我的回放',finish));
 }
}
async function archiveLibrary(){
 const mod=await recordModule;
 const rows=mod.listArchives();
 recordDialog('我的回放',rows.length?'此瀏覽器管理的房間':'此瀏覽器尚未保存回放。');
 for(const row of rows){
  const label=(row.status==='pending'?'待決定':'已儲存')+' · '+row.code+' · '+hkTime.format(row.end);
  $('record-list').append(recordButton(label,()=>showArchive(row)));
 }
 $('record-actions').append(recordButton('匯入回放檔案',()=>location.assign('./replay.html')),recordButton('返回入口',()=>$('record-dialog').close()));
}
$('archives').onclick=()=>archiveLibrary().catch(e=>say(e.message));
$('record-dialog').addEventListener('cancel',e=>{if(recordBusy||terminal)e.preventDefault()});

if(session?.token&&session?.code&&(!params.get('room')||inviteCode===session.code))enter(session,false);else session=null;
