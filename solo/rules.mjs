export const names={boy:'男孩',worker:'工人',driver:'司機',guard:'聯防'}
export const roles=Object.keys(names)
export const pts={meet:[22.5999,114.0464],gate:[22.5970528,114.0468],gap:[22.5967419,114.0449],port:[22.518425,114.064321],hk:[22.511,114.0656]}
export const labels={meet:'民樂村碰頭點',gate:'梅林檢查站',gap:'鐵絲網 · 遊戲點',port:'福田口岸交付區',hk:'抵港確認區',pin:'約定再會點'}
export const cargo=[[22.590787,114.050235],[22.566,114.037],[22.555,114.05],[22.5401,114.0653],[22.5292,114.0553]]
// Station 01 is distinct from the driver's spawn. Existing cargo sessions retain their original point.
const cargoPoints=s=>s.cargoVersion===2?cargo:[[22.5914,114.0483],...cargo.slice(1)]
export const cargoNames=['梅林關內','下梅林','蓮花山西側','崗廈村','皇崗村']
export const cargoLabel=i=>'貨運點 '+String(i+1).padStart(2,'0')+' · '+cargoNames[i]
export function cargoTargets(s,role){
 if(s.job!=='cargo')return []
 if(role==='admin')return cargoPoints(s).map((p,i)=>[p,cargoLabel(i)+'（'+(i<s.cargo?'已完成':s.result?'已停止':i===s.cargo?'當前':'待完成')+'）'])
 if(role==='driver'&&!s.result&&s.cargo<cargo.length)return [[cargoPoints(s)[s.cargo],cargoLabel(s.cargo)]]
 return []
}
export function cargoProgress(s){
 if(s.job!=='cargo')return ''
 const riders=s.passengers.filter(r=>r!=='boy'||!s.port).map(r=>names[r]).join('、')
 return '貨運 '+s.cargo+'/'+cargo.length+' 站 · 收入 '+s.cash.driver+'/100 元'+(riders?' · 隨車：'+riders:'')+(s.requested?' · 接應待回覆':s.accepted?' · 接應待確認':'')+(s.result?' · '+s.result:'')
}
export function driverCargoTask(s){
 if(s.job!=='cargo')return ''
 const boy=s.passengers.includes('boy')&&!s.port,worker=s.passengers.includes('worker')
 const tail=s.result?(s.result==='收入達標'?'個人收入目標已達成。仍可協助關內乘客。':s.result+'。'):s.cargo<cargo.length?'貨運 '+s.cargo+'/'+cargo.length+' 站，收入 '+s.cash.driver+'/100 元。下一站：'+cargoLabel(s.cargo)+'（20 元）。':'貨運已完成。'
 if(boy)return '男孩'+(worker?'與工人':'')+'已上車，隨車庇護生效。可繼續貨運或前往福田口岸交付區。'+tail
 if(worker)return '工人已上車，男孩不在車上。'+tail
 if(s.recap?.pickupDelivered)return '已協助男孩抵達交付區。'+tail
 return tail
}
export const canOfferBribe=s=>s.job==='taxi'&&s.route==='taxi'&&s.inside.boy&&s.passengers.includes('boy')&&!s.port&&!s.result&&!s.answered
export const canShowPortToDriver=s=>!s.port&&s.inside.boy&&s.passengers.includes('boy')
export const starts={boy:[22.6012,114.044],worker:[22.6012,114.0489],driver:[22.5914,114.0483],guard:[22.52475,114.05796]}
export const dist=(a,b)=>Math.hypot((a[0]-b[0])*111195,(a[1]-b[1])*102700)
const near=(s,r,p)=>p&&dist(s.pos[r],p)<=45
export const side=p=>p[0]-(22.596614+(p[1]-114.044118)*.000586/.003582)
export function crossed(a,b,target){
 const n=side(a),m=side(b)
 if(n<-.0000001||m>=-.0000001||n===m)return false
 const t=n/(n-m),mid=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
 return dist(mid,target)<=45
}
export function fresh(){return {phase:'setup',taxiVersion:2,cargoVersion:2,recap:{reviews:0,pickupTrips:0,freePickups:0,pickupDelivered:false},ready:false,autoCatch:true,pos:structuredClone(starts),sec:0,log:[],cash:{boy:30,worker:70,driver:0,guard:80},met:[],inside:{driver:true,guard:true},route:'',job:'',pin:null,reunited:false,injured:false,cover:1200,on:false,cargo:0,board:[],passengers:[],requested:false,accepted:false,bribe:false,answered:false,result:'',port:false,end:'',review:false,checks:0,seized:[],fees:0,rides:0,bribes:0,shieldUsed:0,boarding:[],payment:'worker',free:false,flashAt:42,flashEnd:47,seed:7213}}
function log(s,m){s.log.unshift([s.sec,m]);s.log.length=Math.min(s.log.length,160)}
function end(s,message){s.end=message;s.phase='ended';s.on=false;if(s.job==='taxi'&&!s.result)s.result='訂單失敗';log(s,message)}
function earn(s,n){s.cash.driver+=n;if(s.cash.driver>=100&&!s.result){s.result='收入達標';log(s,'司機收入累計 100 元，個人目標完成')}}
export function migrateTaxi(s){
 const oldLabels={"\u7537\u5b69\u6210\u529f\u62b5\u6e2f": "\u7537\u5b69\u6210\u529f\u62b5\u6e2f", "\u7537\u5b69\u88ab\u6293\u83b7": "\u7537\u5b69\u88ab\u6293\u7372", "\u4e94\u7c73\u5185\u6293\u83b7\u7537\u5b69": "\u4e94\u7c73\u5167\u6293\u7372\u7537\u5b69", "\u65f6\u95f4\u8017\u5c3d": "\u6642\u9593\u8017\u76e1", "\u590d\u6838\u901a\u8fc7\uff0c\u7537\u5b69\u88ab\u6293\u83b7": "\u5fa9\u6838\u901a\u904e\uff0c\u7537\u5b69\u88ab\u6293\u7372", "\u51fa\u5356\u4e58\u5ba2": "\u51fa\u8ce3\u4e58\u5ba2", "\u6536\u5165\u8fbe\u6807": "\u6536\u5165\u9054\u6a19", "\u5b88\u7ea6\u9001\u8fbe": "\u5b88\u7d04\u9001\u9054", "\u8ba2\u5355\u5931\u8d25": "\u8a02\u55ae\u5931\u6557", "\u4e2d\u9014\u7ec8\u6b62": "\u4e2d\u9014\u7d42\u6b62", "\u88ab\u6293\u83b7": "\u88ab\u6293\u7372", "\u8d85\u65f6": "\u8d85\u6642"}
 s.result=oldLabels[s.result]||s.result;s.end=oldLabels[s.end]||s.end
 if(s.taxiVersion===2)return s
 if(s.route==='taxi'&&s.inside.boy&&!s.port&&!s.end){
   s.passengers=['boy','worker']
   for(const r of s.passengers)s.pos[r]=[...s.pos.driver]
 }
 s.taxiVersion=2
 return s
}
function togetherOnFoot(s){return dist(s.pos.boy,s.pos.worker)<=45}
function canReceiveCover(s){return !s.passengers.includes('boy')||s.bribes>0}
function leaveTaxi(s,r){
 s.passengers=s.passengers.filter(k=>k!==r)
 if(r==='worker')(s.recap??={}).workerExit=true
 if(r==='boy'){
   if(!s.result)s.result='中途終止'
   s.bribe=false;s.answered=true
 }
}
export function visible(s,r,k){
 if(r==='admin'||r===k||r==='driver')return true
 if(r==='worker')return k==='driver'&&(s.accepted||s.route==='taxi'&&!s.result||s.passengers.length>0)
 if(r!=='guard'||!s.inside[k])return false
 if(s.passengers.includes(k)&&!(k==='boy'&&s.bribes>0)&&(!s.live||dist(s.pos[k],s.pos.driver)<=45))return false
 if(k!=='boy')return true
 if(s.port)return false
 if(s.route==='pair'&&dist(s.pos.worker,s.pos.boy)<=45||s.injured&&s.on)return s.sec>=s.flashAt&&s.sec<s.flashEnd
 return !s.on
}
function arrivePort(s,withDriver){
 const carried=s.passengers.includes('boy')&&withDriver
 s.port=true;s.on=false;s.bribe=false;s.review=false
 if(s.job==='taxi'&&carried&&!s.result)s.result='守約送達'
 if(s.route!=='taxi'&&carried){(s.recap??={}).pickupDelivered=true;s.passengers=s.passengers.filter(r=>r!=='boy');log(s,'司機協助男孩抵達交付區，隨車庇護結束')}
 log(s,'男孩抵達交付區，停止追捕')
}
function crossWire(s,ok){s.cash.boy-=30;s.inside.boy=true;s.injured=!ok;if(ok){s.inside.worker=true;s.reunited=true}log(s,ok?'兩人結伴越線，男孩免傷，工人保持綠點':'男孩獨自越線，支付 30 元並受傷')}
function crossTaxi(s){s.inside.boy=s.inside.worker=true;s.passed=true;log(s,'三人同車入關，守約庇護生效')}
function crossWorker(s){s.inside.worker=true;s.passed=true;log(s,'工人持證入關，綠點變紅')}
function sync(s){
 if(s.phase!=='play')return
 if(s.on&&!s.manualCover&&!togetherOnFoot(s)){s.coverMessage='你們已分開，庇護已暫停，餘時保留。';s.on=false;s.coverConsent={};log(s,'兩人已分開，工人庇護暫停')}
 if(s.sec>=7200){end(s,'時間耗盡');return}
 if(canOfferBribe(s)&&!s.bribe&&dist(s.pos.guard,s.pos.driver)<=1000){s.bribe=true;log(s,'聯防試圖用 50 元收買司機')}
 if(s.inside.boy&&(s.route!=='split'||s.reunited)&&!s.port&&(!s.passengers.includes('boy')||dist(s.pos.driver,s.pos.boy)<=45)&&near(s,'boy',pts.port)){arrivePort(s,dist(s.pos.driver,s.pos.boy)<=45)}
 if(s.port&&near(s,'boy',pts.hk))end(s,'男孩成功抵港')
 const separation=dist(s.pos.guard,s.pos.boy)
 if(s.catchHold&&s.pos.guard[0]>0&&s.pos.boy[0]>0&&separation>5+1e-7)s.catchHold=false
 if(s.autoCatch&&!s.catchHold&&s.inside.boy&&!s.port&&separation<=5+1e-7){
  s.catchCount=(s.catchCount||0)+1;s.catchUndo={result:s.result,on:s.on}
  end(s,'五米內抓獲男孩')
 }
}
export function tick(s,seconds){
 if(s.phase!=='play')return
 const n=Math.min(seconds,7200-s.sec);s.sec+=n
 if(s.on){let used=Math.min(n,s.cover);s.cover-=used;s.shieldUsed+=used;if(!s.cover){s.coverMessage='庇護時間已用盡。';s.coverConsent={};s.on=false;log(s,'工人庇護時間用盡')}}
 while(s.sec>=s.flashEnd){s.seed=(s.seed*16807)%2147483647;s.flashAt=s.flashEnd+30+s.seed%60;s.flashEnd=s.flashAt+5}
 sync(s)
}
export function move(s,k,to,linked=[]){
 if(!s.ready||s.end||!roles.includes(k))return
 const prev=structuredClone(s.pos),who=new Set([k,...linked]);if(!s.live&&!s.port&&who.has('driver'))for(const r of s.passengers)who.add(r)
 if(!s.live&&!s.port&&s.passengers.includes(k))return
 for(const r of who)s.pos[r]=prev[r].map((v,i)=>v+to[i]-prev[k][i])
 if(s.phase!=='play')return
 const cross=(r,p)=>who.has(r)&&crossed(prev[r],s.pos[r],p)
 if(!s.inside.boy){
 if(s.route==='pair'){
   s.gapCross ||= {}
   for(const r of ['boy','worker']){
     if(side(s.pos[r])>=0||dist(s.pos[r],pts.gap)>90) delete s.gapCross[r]
     if(cross(r,pts.gap))s.gapCross[r]=s.sec
   }
 }
 let ok=s.route==='pair'&&['boy','worker'].every(r=>s.gapCross[r]!==undefined&&s.sec-s.gapCross[r]<=45)&&dist(s.pos.worker,s.pos.boy)<=45
 if(ok||s.route==='split'&&s.pin&&cross('boy',pts.gap)){crossWire(s,ok)}
 if(s.live&&s.route==='taxi'&&s.board.length===3){
   s.gateCross ||= {}
   if(side(to)>0)delete s.gateCross[k]
   if(cross(k,pts.gate))s.gateCross[k]=s.sec
 }
 if(s.route==='taxi'&&s.board.length===3&&['driver','boy','worker'].every(r=>s.live?s.gateCross?.[r]!==undefined&&s.sec-s.gateCross[r]<=60&&dist(s.pos.driver,s.pos[r])<=45:cross(r,pts.gate))){crossTaxi(s)}
 }
 if(s.route==='split'&&s.pin&&!s.inside.worker&&cross('worker',pts.gate)){crossWorker(s)}
 sync(s)
}
export function options(s,manual=false){
 const nearby=(r,p)=>manual||near(s,r,p)
 let out=[]
 function add(r,id,title,func,ok=true,why=''){out.push({r,id,title,ok:!!ok,why:ok?'':why,func})}
 if(!s.ready){add('admin','ready','四人就位',()=>{s.ready=true;s.pos=structuredClone(starts)});return out}
 if(s.phase==='setup'){add('admin','begin','開始遊戲',()=>s.phase='play');return out}
 if(s.end)return out
 for(const r of ['boy','worker'])if(!s.met.includes(r))add(r,'meet','我已見到老鄉',()=>s.met.push(r),['boy','worker'].every(k=>nearby(k,pts.meet))&&(manual||dist(s.pos.boy,s.pos.worker)<=45),'兩人需在民樂村碰頭點會合')
 if(s.met.length===2&&!s.route){
 for(const [id,title] of [['pair','一起翻網'],['split','分頭入關'],['request','請求關外載客']])add('worker',id,title,()=>{s.route=id},id!=='request'||(!s.job&&!s.refused),'司機已選貨運或已拒絕')
 }
 if(!s.job&&!['taxi','request'].includes(s.route))add('driver','cargo','選擇走私貨運',()=>{s.job='cargo';s.cargoVersion=2;const recap=s.recap??={};recap.pickupTrips??=0;recap.freePickups??=0;recap.pickupDelivered??=false})
 if(s.route==='request'){
 add('driver','take','接受載客訂單',()=>{s.job=s.route='taxi'})
 add('driver','refuse','拒絕載客',()=>{s.route='';s.refused=true})
 }
 if(s.route==='taxi'&&!s.inside.boy)for(const r of ['driver','worker','boy'])if(!s.board.includes(r))add(r,'board',r==='boy'?'確認同車，車費 20 元':r==='worker'?'確認同車，車費 30 元':'確認接載兩人，共收 50 元',()=>{s.board.push(r);if(s.board.length===3){s.cash.worker-=30;s.cash.boy-=20;s.rides+=50;earn(s,50);s.passengers=['boy','worker'];s.pos.boy=[...s.pos.driver];s.pos.worker=[...s.pos.driver];log(s,'三人確認同車，車費合計 50 元')}},['driver','worker','boy'].every(k=>nearby(k,pts.meet)),'三人需到關外碰頭點')
 if(s.route==='split'&&!s.reunited){add('worker','pin','地圖選再會點',()=>{})
 if(s.pin&&s.inside.boy&&s.inside.worker)add('worker','reunite','確認關內再會',()=>s.reunited=true,['boy','worker'].every(k=>nearby(k,s.pin)),'兩人到約定地點')}
 if((s.reunited||s.route==='taxi'&&s.inside.boy)&&!s.port&&s.cover&&canReceiveCover(s)&&(s.on||manual||togetherOnFoot(s))){
   if(s.on)add('worker','cover','暫停庇護',()=>{s.coverMessage='工人已暫停庇護，餘時保留。';s.on=false;s.coverConsent={}})
   else for(const r of ['worker','boy']){
     if(!manual&&s.passengers.includes('boy')&&r==='boy'&&!(s.coverConsent?.worker!=null&&s.sec-s.coverConsent.worker<=45))continue
     if(!manual&&s.coverConsent?.[r]!=null&&s.sec-s.coverConsent[r]<=45)continue
     add(r,'cover',r==='worker'?'向男孩提供庇護':'接受工人庇護',()=>{
       s.coverMessage='';s.coverConsent ||= {};s.coverConsent[r]=s.sec
       if(Object.keys(s.coverConsent).length===2&&(manual||Object.values(s.coverConsent).every(t=>s.sec-t<=45)&&togetherOnFoot(s))&&canReceiveCover(s)){
         s.on=true;s.manualCover=manual;s.coverConsent={};log(s,'工人與男孩現場確認，庇護開始')
       }
     })
   }
 }
 if(s.route==='taxi'&&s.inside.boy&&!s.port){
   for(const r of s.passengers)add(r,'exit',r==='worker'?'下車掩護':'離開出租車',()=>leaveTaxi(s,r))
 }
 if(s.job==='cargo'&&s.cargo<cargo.length&&!s.result)add('driver','deliver','確認交貨 · '+cargoLabel(s.cargo),()=>{const station=s.cargo++;earn(s,20);log(s,cargoLabel(station)+' 交貨完成，收入 +20 元，累計 '+s.cash.driver+' 元')},nearby('driver',cargoPoints(s)[s.cargo]),'司機到當前貨運點 45 米範圍內')
 if(s.reunited&&!s.port&&!s.requested&&!s.accepted&&s.passengers.length<2)add('worker','pickup','請求關內接應',()=>{s.requested=true;s.pickupDeclined=false;s.pickupCancelled=false})
 if((s.requested||s.accepted)&&!s.port){
  const cancel=()=>{s.requested=false;s.accepted=false;s.boarding=[];s.confirm=[];s.free=false;s.pickupDeclined=false;s.pickupCancelled=true}
  add('worker','cancelPickup','取消接應請求',cancel)
  if(s.accepted)add('driver','cancelPickup','取消本次接應',cancel)
 }
 if(s.requested){add('driver','yes','同意接應',()=>{s.accepted=true;s.requested=false});add('driver','no','拒絕接應',()=>{s.requested=false;s.pickupDeclined=true;s.pickupCancelled=false})}
 if(s.accepted&&!s.port){
 const available=['boy','worker'].filter(r=>!s.passengers.includes(r))
 if(!s.boarding.length){for(const rs of [ ['boy'],['worker'],['boy','worker'] ].filter(a=>a.every(r=>available.includes(r)))){
 add('driver','choose'+rs.join(''),rs.map(r=>names[r]).join('、')+'上車',()=>{s.boarding=rs;s.confirm=[];s.free=false;s.payment='worker'},rs.every(r=>nearby(r,s.pos.driver)),'乘客與司機須在同一位置附近')
 }}else{
 const together=s.boarding.every(r=>nearby(r,s.pos.driver))
 if(!s.confirm.includes('driver')){
 add('driver','charge','確認收費 '+s.boarding.length*20+' 元',()=>{s.confirm.push('driver');s.free=false},together,'等乘客到場')
 add('driver','gift','免費搭載',()=>{s.confirm.push('driver');s.free=true},together,'等乘客到場')}
 for(const r of s.boarding)if(!s.confirm.includes(r))add(r,'ride','確認上車',()=>s.confirm.push(r),together,'與司機會合')
 const payer=s.payment,amount=s.free?0:s.boarding.length*20
 add(amount?'worker':'driver','pay',amount?'為'+s.boarding.map(r=>names[r]).join('、')+'支付 '+amount+' 元':'確認免費接應',()=>{s.cash[payer]-=amount;s.fees+=amount;earn(s,amount);s.passengers.push(...s.boarding);for(const r of s.boarding)s.pos[r]=[...s.pos.driver];s.lastPickup=[...s.boarding];s.boarding=[];s.accepted=false;s.confirm=[];s.pickupDeclined=false;s.pickupCancelled=false
 const recap=s.recap??={};recap.pickupTrips=(recap.pickupTrips||0)+1
 if(s.free)recap.freePickups=(recap.freePickups||0)+1
 log(s,'關內接應完成 · '+s.lastPickup.map(r=>names[r]).join('、')+'上車 · '+(amount?'工人支付 '+amount+' 元':'免費搭載')+' · 司機累計 '+s.cash.driver+' 元')
 if(s.passengers.includes('boy')){s.on=false;s.coverConsent={};s.coverMessage='';if(s.lastPickup.includes('boy'))log(s,'男孩隨車庇護生效，黑點對聯防隱藏（有效同車定位）')}
 if(s.lastPickup.includes('worker'))log(s,'工人隨車，定位對聯防隱藏（有效同車定位）')},together&&(!amount||nearby('worker',s.pos.driver))&&s.confirm.length===s.boarding.length+1&&s.cash[payer]>=amount,'工人到場，司機與每名乘客確認且餘額足夠')
 add('driver','cancel','取消此次上車',()=>{s.boarding=[];s.confirm=[]})
 }}
 if(s.inside.boy&&s.route!=='taxi')for(const r of s.passengers)add(r,'exit',r==='worker'?'下車掩護':'離開出租車',()=>{s.passengers=s.passengers.filter(k=>k!==r);log(s,names[r]+(r==='boy'?'已離車，隨車庇護結束，恢復獨自行動及工人庇護判定':'下車掩護，恢復自身定位'))})
 if(canOfferBribe(s)&&(s.bribe||manual)){add('driver','bribe','收下 50 元，透露男孩在車上',()=>{s.bribe=false;s.answered=true;s.cash.guard-=50;s.cash.driver+=50;s.bribes=50;s.result='出賣乘客'});add('driver','hide','拒絕，繼續送男孩',()=>{s.bribe=false;s.answered=true})}
 if(manual){
  if(!s.inside.boy){
   if(s.route==='pair'||s.route==='split'&&s.pin)add('boy','wireCross','確認翻網入關',()=>crossWire(s,s.route==='pair'))
   if(s.route==='taxi'&&s.board.length===3)add('driver','taxiCross','確認三人同車入關',()=>crossTaxi(s))
  }
  if(s.route==='split'&&s.pin&&!s.inside.worker)add('worker','gateCross','確認持證入關',()=>crossWorker(s))
  if(!s.port&&s.inside.boy&&(s.route!=='split'||s.reunited))add('boy','portArrival','確認抵達交付區',()=>arrivePort(s,true))
  if(s.port)add('boy','hkArrival','確認成功抵港',()=>end(s,'男孩成功抵港'))
 }
 if(!s.port){
 for(const r of ['worker','driver'])if(s.inside[r]&&(manual||visible(s,'guard',r))&&nearby('guard',s.pos[r]))add('guard','inspect'+r,'查驗附近'+(r==='worker'&&!s.passed?'綠':'紅')+'點',()=>{
 s.checks++;let msg='查驗未發現男孩';if(r==='driver'&&s.job==='cargo'&&!s.result&&!s.seized.includes(s.cargo)){s.seized.push(s.cargo);msg+='，查獲貨物'}if(near(s,'guard',s.pos.boy)&&s.inside.boy)msg='現場發現男孩，可確認抓獲';s.inspectResult=msg;log(s,msg)})
 if(!s.review){add('guard','caught','現場確認抓獲',()=>{if(s.inside.boy)end(s,'男孩被抓獲');else log(s,'男孩尚未進入可追捕區域，本次抓獲無效')})
 add('guard','review','提交抓捕復核',()=>{
  s.review=true
  if(Number.isFinite(s.recap?.reviews))s.recap.reviews++
 })}else{add('admin','approve','確認抓獲',()=>{s.review=false;if(s.inside.boy)end(s,'復核通過，男孩被抓獲')});add('admin','dismiss','駁回復核',()=>s.review=false)}
 }
 return out
}
export function act(s,r,id,manual=false){const a=options(s,manual).find(o=>o.r===r&&o.id===id);if(!a?.ok)return false;a.func();if(!['deliver','pay'].includes(id)&&!(id==='exit'&&s.route!=='taxi'))log(s,(names[r]||'管理員')+' · '+a.title);if(!manual)sync(s);return true}
export function setPin(s,p){if(s.route!=='split'||s.reunited||side(p)>=0||p[0]<22.519)return false;s.pin=p;log(s,'工人更新關內再會點');return true}
