import {settlement} from './settlement.mjs'
import {newRoom,command,snapshot,tick} from './room.mjs'
import {day,indefinitely,shared,event,roomArchive,closed,makeFrame,connectionEvents,issuePrompt,acknowledge,appendRules,chosenEvent,screenEvents} from './recording.mjs'

const headers={'access-control-allow-origin':'https://nbian8.github.io','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'Content-Type','cache-control':'no-store'}
const reply=(data,status=200)=>Response.json(data,{status,headers})
const uuid=()=>crypto.randomUUID()
const denied=()=>reply({error:'僅管理員可管理回放'},403)
const archiveOps=new Set(['saveReplay','discardReplay','replayPage'])
const allowed=new Set(['screens','state','action','fix','join','leaveLobby','shown','close',...archiveOps])

async function page(db,code,archive,cursor=0){
 if(!Number.isSafeInteger(cursor)||cursor<0)return reply({error:'無效的頁碼'},400)
 if(archive.status==='discarded')return reply({error:'回放已捨棄'},410)
 const {results}=await db.prepare('SELECT revision,frame FROM replay_frames WHERE room=? AND revision>? ORDER BY revision LIMIT 65').bind(code,cursor).all()
 const page=results.slice(0,64)
 return reply({archive,frames:page.map(x=>JSON.parse(x.frame)),nextCursor:results.length>64?page.at(-1).revision:null})
}

async function resolveArchive(db,s,m,b,rev,t){
 if(archiveOps.has(b.op)&&m.role!=='admin')return denied()
 if(b.op==='replayPage')return page(db,b.code,s.archive,b.cursor)
 if(!['saveReplay','discardReplay'].includes(b.op))return reply(closed(s,m))
 const target=b.op==='saveReplay'?'saved':'discarded'
 if(s.archive.status===target)return reply(closed(s,m))
 if(s.archive.status!=='pending')return reply({error:'本局回放已處理'},409)
 s.archive.status=target;s.archive.expires=target==='saved'?null:t+day
 const update=db.prepare('UPDATE rooms SET state=?,expires=?,rev=rev+1 WHERE code=? AND rev=?').bind(JSON.stringify(s),s.archive.expires||indefinitely,b.code,rev)
 let changed
 if(target==='discarded'){
  const drop=db.prepare('DELETE FROM replay_frames WHERE room=? AND EXISTS (SELECT 1 FROM rooms WHERE code=? AND rev=?)').bind(b.code,b.code,rev)
  changed=(await db.batch([drop,update]))[1].meta.changes
 }else changed=(await update.run()).meta.changes
 return changed?reply(closed(s,m)):null
}

async function commit(db,code,rev,state,expires,frame){
 const write=db.prepare('UPDATE rooms SET state=?,expires=?,rev=rev+1 WHERE code=? AND rev=?').bind(state,expires,code,rev)
 if(!frame)return (await write.run()).meta.changes
 // Both statements see the same revision inside one transactional D1 batch.
 const insert=db.prepare('INSERT INTO replay_frames(room,revision,frame) SELECT code,rev+1,? FROM rooms WHERE code=? AND rev=?')
  .bind(JSON.stringify(frame),code,rev)
 return (await db.batch([insert,write]))[1].meta.changes
}

export default {async fetch(req,env){
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({service:'二線關房間'})
 try{
  const b=await req.json(),db=env.DB
  if(typeof b.token!=='string'||!/^[-0-9a-f]{36}$/.test(b.token))return reply({error:'無效的設備身份'},401)
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b.token))),x=>x.toString(16).padStart(2,'0')).join('')
  if(b.op==='create'){
   const code=uuid().replaceAll('-','').slice(0,8).toUpperCase(),s=newRoom(),now=Date.now()
   s.created=now;s.members.push({key,id:uuid(),name:'裁判',role:'admin'});s.invite=uuid()
   await db.prepare('INSERT INTO rooms(code,rev,state,expires) VALUES (?,0,?,?)').bind(code,JSON.stringify(s),now+day).run()
   await db.prepare('DELETE FROM rooms WHERE expires<=?').bind(now).run()
   return reply({code})
  }
  if(!allowed.has(b.op)||typeof b.code!=='string')return reply({error:'操作無效'},400)
  for(let attempt=0;attempt<8;attempt++){
   const t=Date.now(),row=await db.prepare('SELECT rev,state,expires FROM rooms WHERE code=? AND expires>?').bind(b.code,t).first()
   if(!row){
    await db.prepare('DELETE FROM rooms WHERE code=? AND expires<=?').bind(b.code,t).run()
    return reply({error:'房間不存在或已過期'},404)
   }
   let s=JSON.parse(row.state),m=s.members.find(x=>x.key===key)
   if(b.op==='screens'){
    if(!m||!['boy','worker','driver','guard'].includes(m.role))return reply({error:'此席位無法提交玩家畫面'},403)
    if(s.archive?.status==='discarded')return reply({ack:true})
    const events=screenEvents(s,m,b,t)
    if(!events.length)return reply({ack:true})
    const stamp=Math.max(t,s.lastFrameTime||s.archive?.end||0)
    s.lastFrameTime=stamp
    if(s.archive)s.archive.end=Math.max(s.archive.end,...events.map(e=>e.shownAt))
    if(!await commit(db,b.code,row.rev,JSON.stringify(s),row.expires,{t:stamp,views:{},events}))continue
    return reply({ack:true})
   }
   if(s.archive){
    if(!m)return reply({error:'房間已關閉'},410)
    const response=await resolveArchive(db,s,m,b,row.rev,t)
    if(response)return response
    continue
   }
   if(!m&&b.op==='join'){
    if(b.invite!=null&&b.invite!==s.invite)return reply({error:'觀察席邀請連結無效，請向管理員索取新連結。'},403)
    const observer=!!b.invite
    if(observer?s.members.some(x=>x.role==='observer'):s.started||s.members.filter(x=>!['admin','observer'].includes(x.role)).length>=4)return reply({error:'此席位已滿或已開局'},409)
    const name=String(b.name||'').trim().slice(0,18);if(!name)return reply({error:'請輸入暱稱'},400)
    m={id:uuid(),key,name,role:observer?'observer':'waiting'};s.members.push(m)
   }
   if(b.op==='leaveLobby'){
    if(!m)return reply({left:true})
    if(m.role==='admin'||s.started)return reply({error:'房間狀態已改變，請重新確認。'},409)
    s.members=s.members.filter(x=>x!==m)
    if(!await commit(db,b.code,row.rev,JSON.stringify(s),row.expires,null))continue
    return reply({left:true})
   }
   if(!m)return reply({error:'此設備尚未加入房間'},403)
   if((archiveOps.has(b.op)||b.op==='close')&&m.role!=='admin')return denied()
   if(archiveOps.has(b.op))return reply({error:'關閉房間後才可保存回放'},409)
   let delegated=null
   const events=[],priorLog=s.game?.log?.[0]
   tick(s,t)
   if(b.op==='action'&&!(m.receipts||[]).includes(b.nonce)){
    if(typeof b.nonce!=='string'||b.nonce.length!==36)return reply({error:'請重新提交'},400)
    if(b.asRole!==undefined){
     if(m.role!=='admin')return reply({error:'僅管理員可代選'},403)
     delegated=s.members.find(x=>x.role===b.asRole)||{role:b.asRole}
    }
    const choice=delegated?chosenEvent(s,delegated,b,t,b.choiceTitle):chosenEvent(s,m,b,t)
    command(s,m,b.action,b,t);events.push(choice)
    m.receipts=[...(m.receipts||[]).slice(-15),b.nonce]
   }
   if(b.op==='fix')command(s,m,'fix',b,t)
   if(b.op==='shown')acknowledge(m,b,t,events)
   if(s.started)connectionEvents(s,m,t,events)
   appendRules(s,priorLog,events)
   let result=snapshot(s,m,t),expires=row.expires
   if(!s.end&&s.started&&m.role==='guard'&&s.game.recap?.reviews!=null&&s.game.recap.guardFirstFix==null&&['state','action','fix'].includes(b.op)&&
      result.actors.some(a=>!a.own&&a.color==='#202020'&&t-a.time<=20000)){
    s.game.recap.guardFirstFix=s.game.sec
   }
   if(s.started&&!s.recordingStarted){s.recordingStarted=true;events.unshift({text:'遊戲開始',roles:shared})}
   if(b.op==='close')events.push({text:'管理員關閉房間',roles:shared})
   const endingNow=s.end&&!s.endingRecorded;
   if(s.end||s.endingRecorded)s.endingRecorded=Boolean(s.end);
   if(endingNow)events.push({text:'本局結算 · '+settlement(s.game,'admin').outcome,roles:['admin']})
   const archive=b.op==='close'?roomArchive(s,b.code,t):null;
   const finalSettlements=archive&&s.started?Object.fromEntries(s.members.map(player=>[
    player.role,settlement(s.game,player.role,s.members.map(seat=>seat.role),archive.title)
   ])):null;
   const sendingView=b.op!=='close'&&b.op!=='shown'
   if(sendingView)issuePrompt(m,result,events)
   const frame=s.started||s.members.some(player=>['boy','worker','driver','guard'].includes(player.role))||archive?makeFrame(s,t,events,delegated||(sendingView?m:null),delegated?snapshot(s,delegated,t):sendingView?result:null,endingNow||!!archive,finalSettlements):null
   if(archive){
    expires=archive.expires
    s={archive,finalSettlements,members:s.members.map(({key,role,screenReceipts})=>({key,role,screenReceipts}))};result=closed(s,m)
   }else if(b.op==='shown')result={ack:true}
   else{
    if(m.role==='admin')result.invite=s.invite
   }
   const state=JSON.stringify(s)
   if(state!==row.state||frame){
    if(!await commit(db,b.code,row.rev,state,expires,frame))continue
   }
   return reply(result)
  }
  return reply({error:'房間正在同步，請重試'},409)
 }catch(e){const internal=/D1|database|prepare|SQL/i.test(e.message);return reply({error:internal?'房間服務暫時不可用':e.message},internal?503:400)}
}}
