import {roles,snapshot} from './room.mjs'

const names={admin:'管理員',boy:'男孩',driver:'司機',guard:'聯防',worker:'工人'}
export const day=86400000
export const indefinitely=8640000000000000
export const shared=['admin',...roles]
const audience=role=>role==='admin'?['admin']:['admin',role]
export const event=(text,role='admin')=>({text,roles:audience(role)})
export function roomArchive(s,code,t){
 return {code,gameStart:s.started||null,start:s.created||s.started||t,end:Math.max(t,s.lastFrameTime||0),title:s.end||'管理員提前結束',status:'pending',expires:t+day,
  players:s.members.filter(m=>roles.includes(m.role)).map(({role,name})=>({role,name}))}
}
export function closed(s,m){
 return {closed:true,role:m.role,settlement:s.finalSettlements?.[m.role],...(m.role==='admin'?{archive:s.archive}:{})}
}

export function connectionEvents(s,m,t,events){
 for(const u of s.members){
  if(!roles.includes(u.role))continue
  if(u.lastSeen&&t-u.lastSeen>20000&&!u.offline){
   u.offline=true;events.push(event(names[u.role]+' · 連線中斷（最後同步後 20 秒）',u.role))
  }
  if(u!==m)continue
  if(u.offline){u.offline=false;events.push(event(names[u.role]+' · 恢復連線',u.role))}
  u.lastSeen=t
 }
}
function getView(v){
 const {actors,targets,task}=v,actions=v.actions.slice()
 if(v.role==='admin'&&v.review&&!v.end)actions.push(['reviewDetails','現場抓捕復核'])
 if(!v.end&&!v.paused&&v.role==='driver'){
  if(targets.some(x=>x[1].startsWith('貨運點 ')))actions.push(['viewCargo','查看貨運點'])
  if(targets.some(x=>x[1]==='福田口岸交付區'))actions.push(['viewDelivery','查看交付區'])
 }
 if(!v.end&&!v.paused&&v.role==='admin'&&targets.some(x=>x[1].startsWith('貨運點 '))){actions.push(['viewCargoAll','查看全部貨運點']);if(targets.some(x=>x[1].includes('（當前）')))actions.push(['viewCargo','查看當前貨運點'])}
 const info=[v.money==null?'':v.money+' 元',v.injured?'男孩受傷':'',v.vehicleCover?'隨車庇護':v.covering?'庇護中':'',v.result||'',v.role==='guard'?v.feedback||'':''].filter(Boolean)
 return {actors,targets,task,actions,info,...(v.settlement?{settlement:v.settlement}:{})}
}
export function makeFrame(s,t,events,responseMember,responseView,projectEnding=false,finalSettlements){
 const views={},prior=s.recordViews||{}
 for(const role of shared){
  const m=s.members.find(m=>m.role===role)
  let v
  if(role==='admin')v=getView(snapshot(s,m,t))
  else if(m&&projectEnding)v=getView(snapshot(s,m,t))
  else if(role===responseMember?.role&&responseView)v=getView(responseView)
  else if(prior[role])continue
  else v={actors:[],targets:[],actions:[],task:m?'等待玩家首次同步':'本局角色空缺'}
  if(finalSettlements?.[role])v.settlement=finalSettlements[role]
  const encoded=JSON.stringify(v)
  if(encoded!==prior[role]){views[role]=v;prior[role]=encoded}
 }
 s.recordViews=prior
 if(!Object.keys(views).length&&!events.length)return null
 // Revisions establish the order. Multiple edge isolates can disagree slightly on wall time.
 const stamp=Math.max(t,s.lastFrameTime||0)
 s.lastFrameTime=stamp
 return {t:stamp,views,events}
}
export function issuePrompt(m,v,events){
 if(!roles.includes(m.role)||!v.started)return
 const summary=JSON.stringify([v.task,v.actions,v.injured,v.end])
 if(m.promptSummary!==summary){
  m.promptSummary=summary;m.offers??=[]
  m.offers.push({key:crypto.randomUUID(),text:[v.task,...v.actions.map(a=>a[1])].join(' ／ ')})
  if(m.offers.length>32)m.offers.shift()
  events.push(event(names[m.role]+' · 伺服器提供提示：'+m.offers.at(-1).text,m.role))
 }
 v.promptKey=m.offers.at(-1).key
}
export function acknowledge(m,b,t,events){
 const offer=m.offers?.find(o=>o.key===b.signature)
 if(!offer||offer.seen)return
 offer.seen=true
 const rendered=Number.isFinite(b.shownAt)&&Math.abs(b.shownAt-t)<=120000?b.shownAt:t
 events.push({...event(names[m.role]+' · 提示已顯示：'+offer.text,m.role),shownAt:rendered})
}
export function appendRules(s,previous,events){
 const entries=s.game?.log||[]
 // Existing log entries retain object identity in each in-memory command.
 const stop=previous?entries.indexOf(previous):-1
 for(const [,line] of entries.slice(0,stop<0?entries.length:stop).reverse())events.push(event(line))
}
export function chosenEvent(s,m,b,t,choiceTitle){
 const v=snapshot(s,m,t)
 const title=choiceTitle||v.actions.find(([id])=>id===b.action)?.[1]||({begin:'開始遊戲',approve:'確認現場抓獲',dismiss:'駁回復核',pin:'確認再會地點',assign:'確認角色分配'})[b.action]||b.action
 return event((names[m.role]||'管理員')+'選擇「'+title+'」',m.role)
}

// Receipts are authored by the authenticated seat. They never change gameplay.
export function screenEvents(s,m,b,t){
 if(!roles.includes(m.role))throw Error('此席位無法提交玩家畫面')
 if(!Array.isArray(b.screens)||!b.screens.length||b.screens.length>12)throw Error('畫面記錄格式無效')
 const events=[]
 m.screenReceipts??=[]
 for(const item of b.screens){
  if(!item||typeof item.id!=='string'||item.id.length!==36||!Number.isFinite(item.at))throw Error('畫面記錄無效')
  if(m.screenReceipts.includes(item.id))continue
  const x=item.screen
  if(!x||typeof x.title!=='string'||typeof x.body!=='string'||x.body.length>8000||!Array.isArray(x.buttons)||x.buttons.length>60)throw Error('畫面內容無效')
  const screen={title:x.title.slice(0,160),body:x.body,buttons:x.buttons.map(v=>String(v).slice(0,200)),clock:String(x.clock||'').slice(0,32),running:!!x.running}
  if(['victory','settlement'].includes(x.ending))screen.ending=x.ending
  const shownAt=Math.max(s.created||s.archive?.start||0,Math.min(t,item.at))
  events.push({...event(names[m.role]+' · 畫面已顯示：'+screen.title,m.role),screen,screenRole:m.role,shownAt})
  m.screenReceipts.push(item.id)
 }
 m.screenReceipts=m.screenReceipts.slice(-128)
 return events
}
