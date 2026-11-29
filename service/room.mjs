import {fresh as createGame,names,roles,pts,labels,cargo,act,options,move,setPin,tick as advance,visible} from './rules.mjs'
const titles={...names,driver:'出租車司機',guard:'聯防隊員',admin:'管理員',observer:'觀察席',waiting:'等待分配'}
const palette={boy:'#202020',worker:'#197847',driver:'#ae3532',guard:'#244877'}
const start={boy:'民樂村 A 點',worker:'民樂村 B 點',driver:'梅林關內',guard:'水圍村'}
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
 const g=s.game;g.live=true;g.ready=!!s.started;g.phase=s.end?'ended':s.started?'play':'setup'
 for(const r of roles){const f=member(s,r)?.fix;g.pos[r]=freshFix(f,t)?f.p:away(r)}
 return g
}
function elapsedMs(s,t){return Math.max(0,(s.pausedAt??t)-s.started-(s.pausedMs||0))}
function tick(s,t){const g=state(s,t);if(!s.started||s.end||s.pausedAt!=null)return;advance(g,Math.max(0,Math.floor(elapsedMs(s,t)/1000)-g.sec));s.end=g.end}
function command(s,m,a,b,t){
 tick(s,t);const g=s.game;let r=m.role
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
 const paused=s.pausedAt!=null
 const actions=(paused?[]:options(g)).filter(o=>o.r===r&&o.ok&&!['begin','ready','approve','dismiss'].includes(o.id))
 if(r==='admin'&&s.started&&!s.end)actions.unshift({id:paused?'resume':'pause',title:paused?'繼續遊戲':'暫停遊戲'})
 const stage=role=>{
  if(paused)return '遊戲已暫停 · 等候管理員繼續'
  if(s.end)return '主線結束 · '+s.end
  if(!s.started&&role==='waiting')return '已進房，等候管理員分配角色'
  if(!s.started)return start[role]?'前往'+start[role]+'，等待開局':'等待角色就位'
  if(role==='guard')return g.port?'交付區停止追捕':'巡查關內，可現場確認抓獲'
  if(role==='driver'&&r==='driver'&&g.bribe)return '聯防提出 50 元賄賂，等待你的決定'
  if(role==='driver'&&g.requested)return '收到關內接應請求，請選擇是否接應'
  if(role==='driver'&&g.accepted)return '與乘客會合，確認接應對象與費用'
  if(role==='driver')return g.result|| (g.route==='taxi'?(g.inside.boy?'送男孩到福田口岸交付區':g.board.length===3?'同車越過梅林檢查站':'前往關外碰頭點接人'):g.route==='request'?'收到關外載客請求，請選擇是否接單':g.job==='cargo'?'前往貨運點，或接應乘客':'等待載客請求或選擇貨運')
  if(!roles.includes(role))return '查看房間進度'
  if(!g.met.includes(role))return '到民樂村找老鄉，現場確認會合'
  if(!g.route)return '與老鄉商量入關路線，由工人確認'
  if(!g.inside[role])return ({request:'等待司機回復',taxi:'三人確認上車後，一同越過梅林檢查站',pair:'與老鄉從同一破洞一起越線',split:!g.pin?'約定關內再會點':role==='boy'?'按工人指引由破洞越線':'持證從檢查站越線'})[g.route]
  if(g.route==='split'&&!g.reunited)return '到約定地點與老鄉會合'
  if(g.port)return role==='boy'?'正常通關，等待定位確認抵港':'男孩已到口岸'
  if(g.passengers.includes(role))return role==='worker'?'隨車同行，可下車掩護':(g.bribes?'司機已停止庇護，可隨時離車':'司機庇護中，可隨時離車')
  return role==='boy'?'前往福田口岸交付區':'現場接應老鄉或分頭掩護'
 }
 const actors=s.members.filter(x=>roles.includes(x.role)&&x.fix&&(staff||x===m||s.started&&visible(g,r,x.role))).map(x=>({p:x.fix.p,time:x.fix.time,acc:x.fix.acc,own:x===m,color:palette[x.role==='worker'&&g.passed?'driver':x.role],label:staff?x.name+' · '+titles[x.role]:x===m?'我':''}))
 const targets=[]
 if(s.started&&!s.end){
 if((['boy','worker'].includes(r)&&!g.met.includes(r))||(g.route==='taxi'&&!g.inside.boy&&g.board.length<3&&r!=='guard'))targets.push([pts.meet,labels.meet])
 if(r==='worker'&&['pair','split'].includes(g.route)&&!g.inside.boy)targets.push([pts.gap,labels.gap])
 if(g.pin&&['boy','worker'].includes(r)&&!g.reunited)targets.push([g.pin,labels.pin])
 if((g.route==='taxi'&&g.board.length===3&&!g.inside.boy&&r==='driver')||(g.route==='split'&&!g.inside.worker&&r==='worker'))targets.push([pts.gate,labels.gate])
 if(r==='driver'&&g.job==='cargo'&&g.cargo<5&&!g.result)targets.push([cargo[g.cargo],'貨運檢查站'])
 if(r==='boy'&&g.inside.boy)targets.push(g.port?[pts.hk,labels.hk]:[pts.port,labels.port])
 }
 const director=r==='admin'&&s.started&&!s.end?roles.map(role=>{
  const ordinary=new Set((paused?[]:options(g)).filter(o=>o.r===role&&o.ok).map(o=>o.id))
  return {role,task:stage(role),money:g.cash[role],choices:options(g,true).filter(o=>o.r===role&&o.ok).map(o=>[o.id,o.title,ordinary.has(o.id)])}
 }):undefined
 return {director,paused,remainingMs:s.started?Math.max(0,7200000-elapsedMs(s,t)):7200000,evidence:r==='admin'&&g.review?s.evidence:null,role:r,title:titles[r],started:s.started,end:s.end,won:g.port&&['男孩成功抵港','抵港'].includes(s.end),now:t,actors,targets,task:stage(r),actions:actions.map(o=>[o.id,o.title]),money:g.cash[r],injured:['boy','worker'].includes(r)&&g.injured,shield:['boy','worker'].includes(r)&&g.inside.boy?g.cover*1000:null,covering:g.on&&['boy','worker'].includes(r),result:r==='driver'||staff?g.result:null,feedback:m.feedback,review:staff&&!paused&&g.review,roster:staff?s.members.filter(x=>roles.includes(x.role)||x.role==='waiting').map(x=>({id:x.id,name:x.name,role:x.role,status:stage(x.role),last:x.fix?.time,acc:x.fix?.acc})):undefined,log:staff?[...g.log.map(([sec,line])=>({line,t:s.started+sec*1000})),...s.log]:undefined}
}
export {command,snapshot,tick,roles}
