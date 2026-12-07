import {settlement} from './settlement.mjs'
import {fresh as createGame,names,roles,pts,labels,cargoTargets,cargoProgress,driverCargoTask,canOfferBribe,canShowPortToDriver,starts,act,options,move,setPin,tick as advance,visible} from './rules.mjs'
const titles={...names,driver:'出租車司機',guard:'聯防隊員',admin:'管理員',observer:'觀察席',waiting:'等待分配'}
const palette={boy:'#202020',worker:'#197847',driver:'#ae3532',guard:'#244877'}
const start={boy:'民樂村 A 點',worker:'民樂村 B 點',driver:'梅林關內',guard:'水圍村'}
const identityCards={
 boy:'你要去香港找失去聯絡的家人。你有 30 元，沒有進入特區的通行證。老鄉也在民樂村；你的地圖看不到他，要當面認出他。先到民樂村 A 點，等候開局。',
 worker:'你第一次持證進深圳上工。通行證只夠自己過關，但有個同鄉也想進去。你有 70 元，可以陪他走、替他付錢，也有合計 20 分鐘的庇護時間。地圖看不到男孩。先到民樂村 B 點，等候開局。',
 driver:'你可以自由進出二線關，看見四人的定位。走貨每站賺 20 元，貨運與關內接應收入合計 100 元達標。接下關外訂單後，守約送達男孩也能完成個人目標。先到梅林關內起點，等候開局。',
 guard:'你在關內巡查，要在男孩抵達口岸交付區前找到他。地圖上的定位點沒有姓名；靠近可疑定位點可以查驗。查獲貨物另行記錄，抓到男孩才完成主要任務。先到水圍村起點，等候開局。'
}
const member=(s,r)=>s.members.find(m=>m.role===r)
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180
const freshFix=(f,t)=>f&&t-f.time<=20000&&f.acc<=50
const away=r=>[-80+roles.indexOf(r),-160]
function note(s,line,t){s.log.unshift({line,t})}
export function newRoom(){return {members:[],started:0,end:'',log:[],game:createGame()}}
function state(s,t){
 if(!s.game){
  const g=createGame();s.game=g;g.cash={...g.cash,...s.money};g.met=roles.filter(r=>s.met?.[r]);g.board=roles.filter(r=>s.boarded?.[r]);g.route=({wire:'split',taxi:'taxi',request:'request'})[s.route]||'';g.job=({passenger:'taxi',cargo:'cargo'})[s.job]||''
  Object.assign(g,{inside:s.inside||g.inside,injured:!!s.injured,reunited:!!s.reunited,port:!!s.atPort,pin:s.pin||null,answered:!!s.answered,result:s.result||'',end:s.end||'',cargo:s.cargo||0,bribe:!!s.offer&&!s.answered,review:!!s.review,passed:!!s.inside?.worker,refused:!!s.refused})
  if(g.job==='taxi'&&g.board.length===3)g.passengers=['boy','worker']
  if(s.money?.guard===0)g.cash.guard=s.answered&&s.job==='passenger'&&s.money.driver>=100?30:80
  g.bribes=s.answered&&s.result&&s.job==='passenger'&&g.cash.driver>=100?50:0
  g.cover=Math.max(0,Math.ceil(((s.cover??1200000)-(s.since?t-s.since:0))/1000));g.on=!!s.since&&!!g.cover
  g.sec=s.started?Math.min(7200,Math.floor((t-s.started)/1000)):0
 }
 const g=s.game;if(g.bribe&&!canOfferBribe(g))g.bribe=false;g.live=true;g.ready=!!s.started;g.phase=s.end?'ended':s.started?'play':'setup'
 for(const r of roles){const f=member(s,r)?.fix;g.pos[r]=freshFix(f,t)?f.p:away(r)}
 return g
}
function elapsedMs(s,t){return Math.max(0,(s.pausedAt??t)-s.started-(s.pausedMs||0))}
function tick(s,t){const g=state(s,t);if(!s.started||s.end||s.pausedAt!=null)return;advance(g,Math.max(0,Math.floor(elapsedMs(s,t)/1000)-g.sec));s.end=g.end}
function command(s,m,a,b,t){
 tick(s,t);const g=s.game;let r=m.role
 if(a==='undoAutoCatch'){
  check(r==='admin'&&b.asRole===undefined&&s.end==='五米內抓獲男孩'&&g.catchUndo,'目前沒有可撤銷的自動抓捕')
  Object.assign(g,g.catchUndo,{end:'',phase:'play',catchHold:true})
  delete g.catchUndo;s.end='';s.pausedMs=Math.max(0,t-s.started-g.sec*1000)
  s.resumedAt=t;for(const player of s.members)delete player.fix
  note(s,'管理員撤銷自動抓捕，恢復遊戲',t);return
 }
 if(a==='offerBribe'){
  check(r==='admin'&&b.asRole===undefined&&s.started&&!s.end&&canOfferBribe(g)&&!g.bribe,'目前無法發出選擇')
  g.bribe=true;note(s,'聯防試圖用 50 元收買司機',t);return
 }
 if((a==='pause'||a==='resume')&&b.asRole===undefined){
  check(r==='admin'&&s.started&&!s.end,'僅管理員可暫停或繼續進行中的遊戲')
  if(a==='pause'&&s.pausedAt==null){s.pausedAt=t;note(s,'管理員暫停遊戲',t)}
  if(a==='resume'&&s.pausedAt!=null){
   s.pausedMs=(s.pausedMs||0)+Math.max(0,t-s.pausedAt);delete s.pausedAt;s.resumedAt=t
   for(const player of s.members)delete player.fix
   note(s,'管理員繼續遊戲',t)
  }
  return
 }
 const manual=b.asRole!==undefined
 if(manual){
  check(r==='admin'&&s.started&&!s.end&&roles.includes(b.asRole),'僅管理員可代選進行中的角色')
  r=b.asRole
  const option=options(g,true).find(o=>o.r===r&&o.id===a&&o.ok)
  check(option&&option.title===b.choiceTitle,'選項已更新，請重新選擇')
 }
 if(!manual&&s.pausedAt!=null){if(a==='fix')return;throw Error('遊戲已暫停，請等候管理員繼續')}
 if(a==='fix'){
  check(roles.includes(r)&&valid(b.p)&&Number.isFinite(b.acc)&&b.acc>=0&&Number.isFinite(b.time),'定位無效')
  if(s.end||b.time<(s.resumedAt||0)||b.time<t-20000||b.time>t+2000||m.fix&&b.time<=m.fix.time)return
  const previous=m.fix;m.fix={p:b.p,acc:b.acc,time:Math.min(t,b.time)}
  if(g.manualCover&&['boy','worker'].includes(r)&&['boy','worker'].every(role=>freshFix(member(s,role)?.fix,t)))g.manualCover=false
  if(s.started&&freshFix(previous,t)&&freshFix(m.fix,t))move(g,r,b.p)
  tick(s,t);return
 }
 if(a==='assign'){
  check(r==='admin'&&!s.started,'無法分配');const chosen=b.ids;
  const players=s.members.filter(x=>roles.includes(x.role)||x.role==='waiting');
  check(Array.isArray(chosen)&&chosen.length===4&&players.every(x=>chosen.includes(x.id))&&chosen.filter(Boolean).length===players.length&&chosen.every(id=>id===''||players.some(x=>x.id===id)),'請為每位在場玩家分配一個不同角色');
  roles.forEach((role,i)=>{
   const player=players.find(x=>x.id===chosen[i])
   if(player&&player.role!==role){player.role=role;delete player.fix}
  });return;
 }
 if(a==='begin'){
  check(r==='admin'&&!s.started,'僅管理員可開啓待命中的房間');
  check(!s.members.some(x=>x.role==='waiting'),'請先給已進房的玩家分配角色');
  const missing=roles.filter(role=>!member(s,role));
  check(!missing.length||JSON.stringify(b.confirmMissing)===JSON.stringify(missing),'請重新確認本局空缺的角色');
  s.started=t;note(s,missing.length?'提前開局 · 空缺：'+missing.map(role=>titles[role]).join('、'):'遊戲開始',t);return;
 }

 if(r==='worker'&&a==='pin'){check(options(g).some(o=>o.r===r&&o.id==='pin')&&valid(b.p)&&b.p[0]<22.61&&b.p[1]>=114.0075&&b.p[1]<=114.0775&&setPin(g,b.p),'請選擇關內再會地點');return}
 check(act(g,r,a,manual),'請確認現場條件並刷新進度');s.end=g.end
 if(a==='review')s.evidence=typeof b.photo==='string'&&b.photo.length<=220000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.photo)?b.photo:null
 if(['approve','dismiss'].includes(a))s.evidence=null
}
function snapshot(s,m,t){
 const g=state(s,t),r=m.role,staff=['admin','observer'].includes(r)
 const paused=!s.end&&s.pausedAt!=null
 const actions=(paused?[]:options(g)).filter(o=>o.r===r&&o.ok&&!['begin','ready','approve','dismiss'].includes(o.id))
 if(r==='admin'&&s.started&&!s.end)actions.unshift({id:paused?'resume':'pause',title:paused?'繼續遊戲':'暫停遊戲'})
 if(r==='admin'&&s.started&&!s.end&&canOfferBribe(g)&&!g.bribe)actions.push({id:'offerBribe',title:'向司機提出收買條件'})
 if(r==='admin'&&s.end==='五米內抓獲男孩'&&g.catchUndo)actions.push({id:'undoAutoCatch',title:'撤銷自動抓捕，恢復遊戲'})
 const stage=role=>{
  if(paused)return '遊戲已暫停 · 等候管理員繼續'
  if(s.end){
   if(s.end==='男孩成功抵港')return '主線結束 · 男孩成功抵港'
   if(s.end==='時間耗盡')return '時間已到，男孩未能在限時內抵港。'
   return '主線結束 · 男孩被抓獲'
  }
  if(!s.started&&role==='waiting')return '已進房，等候管理員分配角色'
  if(!s.started)return start[role]?'前往'+start[role]+'，等待開局':'等待角色就位'
  if(role==='guard')return g.port?'男孩已進入交付區，請停止追捕。':g.review?'已交管理員裁定，尚未確認抓獲。':'巡查關內，靠近可疑定位點後可查驗。'
  if(role==='driver'&&r==='driver'&&g.bribe)return '聯防想用 50 元收買你，等待你的決定'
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
  if(!roles.includes(role))return role==='admin'?(cargoProgress(g)||'查看房間進度'):'查看房間進度'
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
 const actors=s.members.filter(x=>roles.includes(x.role)&&x.fix&&(staff||x===m||s.started&&visible(g,r,x.role))).map(x=>({p:x.fix.p,time:x.fix.time,acc:x.fix.acc,own:x===m,color:palette[x.role==='worker'&&g.passed?'driver':x.role],label:staff?x.name+' · '+titles[x.role]:x===m?'我':''}))
 const targets=[]
 if(!s.started&&roles.includes(r))targets.push([starts[r],start[r]])
 if(s.started&&r==='admin')targets.push(...cargoTargets(g,'admin'))
 if(s.started&&!s.end){
 if((['boy','worker'].includes(r)&&!g.met.includes(r))||(g.route==='taxi'&&!g.inside.boy&&g.board.length<3&&r!=='guard'))targets.push([pts.meet,labels.meet])
 if(r==='worker'&&['pair','split'].includes(g.route)&&!g.inside.boy)targets.push([pts.gap,labels.gap])
 if(g.pin&&['boy','worker'].includes(r)&&!g.reunited)targets.push([g.pin,labels.pin])
 if((g.route==='taxi'&&g.board.length===3&&!g.inside.boy&&r==='driver')||(g.route==='split'&&!g.inside.worker&&r==='worker'))targets.push([pts.gate,labels.gate])
 if(r!=='admin')targets.push(...cargoTargets(g,r))
 if((r==='driver'||r==='admin')&&canShowPortToDriver(g))targets.push([pts.port,labels.port])
 if(r==='boy'&&g.inside.boy)targets.push(g.port?[pts.hk,labels.hk]:[pts.port,labels.port])
 }
 const director=r==='admin'&&s.started&&!s.end?roles.map(role=>{
  const ordinary=new Set((paused?[]:options(g)).filter(o=>o.r===role&&o.ok).map(o=>o.id))
  return {role,task:stage(role),money:g.cash[role],choices:options(g,true).filter(o=>o.r===role&&o.ok).map(o=>[o.id,o.title,ordinary.has(o.id)])}
 }):undefined
 return {cargoProgress:staff||r==='driver'?cargoProgress(g):undefined,settlement:s.end?settlement(g,r,s.members.map(player=>player.role)):undefined,catchCount:s.end==='五米內抓獲男孩'?g.catchCount:undefined,identityCard:identityCards[r],atPort:r==='boy'&&g.port,director,paused,remainingMs:s.started?Math.max(0,7200000-elapsedMs(s,t)):7200000,evidence:r==='admin'&&g.review?s.evidence:null,role:r,title:titles[r],started:s.started,end:!staff&&s.end==='五米內抓獲男孩'?'男孩被抓獲':s.end,won:g.port&&['男孩成功抵港','抵港'].includes(s.end),now:t,actors,targets,task:stage(r),actions:actions.map(o=>[o.id,o.title]),money:g.cash[r],injured:['boy','worker'].includes(r)&&g.injured,shield:['boy','worker'].includes(r)&&g.inside.boy?g.cover*1000:null,vehicleCover:!g.port&&g.passengers.includes(r)&&!(r==='boy'&&g.bribes>0),covering:g.on&&['boy','worker'].includes(r),result:r==='driver'||staff?g.result:null,feedback:r==='guard'?g.inspectResult:m.feedback,review:staff&&!paused&&g.review,roster:staff?s.members.filter(x=>roles.includes(x.role)||x.role==='waiting').map(x=>({id:x.id,name:x.name,role:x.role,status:stage(x.role),last:x.fix?.time,acc:x.fix?.acc})):undefined,log:staff?[...g.log.map(([sec,line])=>({line,t:s.started+sec*1000})),...s.log]:undefined}
}
export {command,snapshot,tick,roles}
