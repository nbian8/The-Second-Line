const roles={boy:{name:'男孩',en:'THE BOY',color:'#151515',cash:30,goal:'在兩小時內抵達香港，尋找失聯的家人。',start:'關外 · 男孩起點'},worker:{name:'工人',en:'THE WORKER',color:'#18743b',cash:70,goal:'帶男孩入關，爭取時間，引開聯防。',start:'關外 · 工人起點'},driver:{name:'出租車司機',en:'THE DRIVER',color:'#b01818',cash:0,goal:'守約送男孩到口岸，或完成五單貨運。',start:'關內 · 出租車站'},guard:{name:'聯防隊員',en:'THE PATROL',color:'#173578',cash:0,goal:'在允許追捕的區域內找到男孩，現場確認抓獲。',start:'關內 · 巡查崗'}};
const regularKey='special-zone-demo-1',testKey='special-zone-field-test';
let key=regularKey;try{if(sessionStorage.getItem('zone-field-active'))key=testKey}catch{}
const main=document.querySelector('#main'),modal=document.querySelector('#modal'),body=document.querySelector('#modalBody');
const $=id=>document.getElementById(id);
const roll=()=>Object.keys(roles)[Math.floor(Math.random()*4)];
function fresh(){return {version:2,ready:{},confirmed:{},seen:{},first:'boy',page:'home',role:'boy',started:0,end:'',phase:'outside',route:'',job:'',offer:'',aboard:false,workerOK:false,driverOK:false,boyOK:false,driverResult:'',bribeAsked:false,atPort:false,workerInside:false,cash:{boy:30,worker:70,driver:0,guard:80},pos:{boy:'boy',worker:'worker',driver:'driver',guard:'guard'},cargo:0,seized:0,inspected:0,guardMoved:0,cover:600000,coverSince:0,flashAt:0,log:[]}}
let s=fresh();try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&[1,2].includes(saved.version)&&roles[saved.role]){s={...fresh(),...saved,version:2};if(saved.version===1){s.cash.guard=s.driverResult==='出賣乘客'?30:80;s.first=s.role;if(!s.started&&s.page==='setup')s.page='brief';s.log=[]}}}catch{}
let previewOnEntry=s.page!=='home';
let watch=null,fix=null,geoText='尚未啓用定位',notice='',remainFocus=null;
function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{}}
function add(line){s.log.unshift({role:s.role,line});s.log=s.log.slice(0,60);notice=line}
function time(ms){const n=Math.max(0,Math.ceil(ms/1000));return (n>=3600?String(Math.floor(n/3600)).padStart(2,'0')+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function left(){return s.coverSince?Math.max(0,s.cover-(Date.now()-s.coverSince)):s.cover}
function stopCover(){s.cover=left();s.coverSince=0}
function finish(reason){stopCover();s.finishedAt=Date.now();s.end=reason;s.page='result';if(reason==='抵港'){s.pos.boy='hk';s.wonAt=Date.now();window.showZoneVictory()}if(reason!=='抵港'&&s.job==='passenger'&&!s.driverResult)s.driverResult='訂單失敗';add('主線結束 · '+reason);stopGeo()}
function requestGeo(){if(watch!==null)return;if(!navigator.geolocation){geoText='此瀏覽器未提供定位';return}geoText='正在等待手機定位…';watch=navigator.geolocation.watchPosition(p=>{fix=p.coords;recordGPS(p);geoText='定位精度約 ±'+Math.round(fix.accuracy)+' 米';updateGPS()},e=>{gpsRecord=null;geoText=e.code===1?'定位權限未開啓':'暫時無法取得位置';stopGeo();refreshPanel();syncField();updateGPS()},{enableHighAccuracy:true,maximumAge:0,timeout:15000})}
function stopGeo(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null}
function updateGPS(){if($('geo'))$('geo').textContent=geoText;if($('coords'))$('coords').textContent=fix?'緯度 '+fix.latitude.toFixed(5)+' / 經度 '+fix.longitude.toFixed(5):''}
function point(id){return id.startsWith('cargo')?sites.cargo[Number(id.slice(5))]:sites[id]}
function coord(r){return point(s.pos[r])}
function distance(a,b){return Math.hypot(...a.map((n,i)=>n-b[i]))}
function workerRed(){return s.workerInside||s.aboard&&s.phase==='inside'}
function isFlash(){return s.route==='wire'&&s.coverSince&&Date.now()>=s.flashAt&&Date.now()<s.flashAt+5000}
function boyShown(){return s.phase==='inside'&&!s.atPort&&(s.route==='taxi'?s.driverResult==='出賣乘客':!s.coverSince||isFlash())}
function canInspect(){return s.phase==='inside'&&!s.atPort}
function viewMarkers(){
 const me=s.role,allowed=new Set([me]);
 if(me==='driver')Object.keys(roles).forEach(k=>allowed.add(k));
 if(me==='worker'&&s.offer==='accepted')allowed.add('driver');
 if(me==='guard'){if(workerRed())allowed.add('worker');if(!['meet','gate'].includes(s.pos.driver))allowed.add('driver');if(boyShown())allowed.add('boy')}
 const out=[...allowed].sort((a,b)=>Number(a===me)-Number(b===me)).map(k=>({p:coord(k),c:k==='worker'&&workerRed()?roles.driver.color:roles[k].color,me:me===k}));
 if((me==='worker'||me==='boy')&&s.phase==='outside')out.push({p:sites.meet,task:'碰頭點',offset:-15});
 if(me==='worker')out.push({p:sites.gap,task:'破洞',offset:24});
 return out;
}
const btn=(id,label,primary=false)=>'<button data-act="'+id+'" class="'+(primary?'primary':'wide')+'">'+label+'</button>';
const switchBtn=r=>btn('switch-'+r,'切換到'+roles[r].name);
function nextMove(){
 const r=s.role,wait=(msg,k)=>[msg,'切換視角，接著完成另一名玩家的操作。',switchBtn(k)];
 if(r==='driver'){
 if(s.driverResult)return [s.driverResult,s.driverResult==='出賣乘客'?'已收取 100 點，男孩的位置已暴露。':'個人結果已鎖定。主線仍由男孩繼續。',switchBtn('boy')];
 if(!s.job)return ['選擇今天的生意','載客向男孩和工人發出邀約。貨運每單收入 20 點。',btn('offer','發出載客邀約',true)+btn('freight','選擇貨運')];
 if(s.job==='cargo')return ['貨運檢查站 '+(s.cargo+1)+' / 5','前往下一個任務點，交付一單貨物獲得 20 點。',btn('deliverCargo','到站交貨',true)];
 if(s.offer==='pending')return wait('等待工人答復','worker');
 if(!s.driverOK)return ['到碰頭點接客','請兩名乘客確認上車，車費合計 50 點。',btn('driverOK','確認接人',true)];
 if(!s.workerOK)return wait('等待工人上車','worker');if(!s.boyOK)return wait('等待男孩上車','boy');
 if(s.phase==='outside')return ['駛過二線關','兩名乘客均已上車，可一同進入特區。',btn('crossTaxi','確認過關',true)];
 if(!s.bribeAsked&&!s.atPort&&s.offerNear)return ['聯防詢問','你載過這兩個人嗎？',btn('hide','拒絕，隱瞞載客',true)+btn('bribe','接受 50 點，承認載客')];
 return ['護送男孩到口岸','司機可以分開行動。男孩抵達交付區時，守約訂單完成。',btn('driverDecoy','前往另一處檢查站')+switchBtn('boy')];
 }
 if(r==='worker'){
 if(s.pos.worker==='worker')return ['與男孩碰頭','你們從相距約 500 米的兩個起點出發。',btn('meet','確認會合',true)];
 if(s.pos.boy==='boy')return wait('等待男孩到碰頭點','boy');
 if(!s.job)return wait('等待司機選擇業務','driver');
 if(s.offer==='pending')return ['商量入關路線','出租車合付 50 點。走鐵絲網由男孩付 30 點，過關後會受傷。兩條路都有可能被聯防抓到。',btn('accept','接受邀約',true)+btn('decline','走鐵絲網路線')];
 if(s.route==='taxi'&&!s.driverOK)return wait('等待司機到達','driver');
 if(s.route==='taxi'&&!s.workerOK)return ['支付 30 點車費','本次試玩工人支付 30 點，男孩支付 20 點。',btn('workerOK','確認上車',true)];
 if(s.route==='taxi'&&s.phase==='outside')return wait('等待同車入關',s.boyOK?'driver':'boy');
 if(!s.workerInside)return ['持證通過檢查站','男孩已獲知遊戲路線點。你可以獨自從檢查站入關。',btn('workerCross','確認持證入關',true)];
 return ['為男孩打掩護','你可以獨自前往另一處檢查站，讓聯防追錯目標。',(s.route==='wire'&&s.phase==='inside'&&left()>0?btn('cover',s.coverSince?'暫停庇護':'開啓庇護',true):'')+btn('workerDecoy',s.pos.worker==='decoy'?'返回關內會合處':'前往另一處檢查站')+switchBtn('boy')];
 }
 if(r==='guard'){
 if(s.atPort)return ['停止追捕','男孩已進入口岸查驗階段。',switchBtn('boy')];
 const targets=['driver','worker'].filter(k=>k==='worker'?workerRed():driverInside()).filter(k=>apart(k,'guard')<=45).sort((a,b)=>sample(a).p[1]-sample(b).p[1]);
 let buttons=targets.map((k,i)=>btn('inspect-'+k,'查驗'+(targets.length>1?'紅點 '+(i+1):'')+'')).join('');
 if(canInspect()&&apart('boy','guard')<=5)buttons+=btn('catch','現場確認抓獲',true);
 return [targets.length?'附近有可查驗的目標':'巡查關內目標','選擇紅點查驗。',buttons||switchBtn('boy')];
 }
 if(s.pos.boy==='boy')return ['去找老鄉','工人知道入關的路。先去兩人約好的碰頭點。',btn('meet','確認會合',true)];
 if(s.pos.worker==='worker')return wait('等待工人會合','worker');
 if(!s.job)return wait('等待司機選擇業務','driver');
 if(s.offer==='pending')return ['和工人商議入關路線','出租車兩人合付 50 點，鐵絲網由你支付 30 點並受傷。兩條路都有可能被聯防抓到。',switchBtn('worker')];
 if(s.route==='taxi'&&!s.driverOK)return wait('等待司機接客','driver');
 if(s.route==='taxi'&&!s.boyOK)return ['支付 20 點車費','本次試玩你支付 20 點，工人支付 30 點。',btn('boyOK','確認上車',true)];
 if(s.route==='taxi'&&s.phase==='outside')return wait('等待乘車入關',s.workerOK?'driver':'worker');
 if(s.phase==='outside')return ['支付 30 點，經破洞入關','在遊戲地圖上確認通過，支付 30 點。受傷後，位置可能短暫暴露。',btn('crossWire','嘗試入關',true)];
 if(!s.atPort)return ['前往福田口岸','抵達交付區時結算司機訂單。你還要繼續過關。',btn('port','確認抵達交付區',true)];
 return ['正常通關，抵達香港','查驗區域停止追捕。完成最後一段行程，結算這一局。',btn('hk','確認抵港',true)];
}
function roleButtons(){return '<div class="rolelist">'+Object.entries(roles).map(([k,r])=>'<button data-act="role-'+k+'" aria-pressed="'+(s.role===k)+'"><i class="dot" style="--dot:'+r.color+'"></i>'+r.name+'<small>'+(s.role===k?'已選擇':'選擇')+'</small></button>').join('')+'</div>'}
function atlasFrame(field=false){
 return '<iframe '+(field?'data-field ':'')+'class="atlas-frame" title="可縮放的 1994 深圳街道簡圖" src="./geo.html?embed=1&v=11'+(field?'&field=1':'')+'" allow="geolocation"></iframe>';
}
function atlasBar(expanded){
 return '<div class="atlas-bar"><h2>1994 街道簡圖</h2><button class="subtle" data-act="atlas-size" aria-expanded="'+expanded+'">'+(expanded?'收起地圖':'展開地圖')+'</button></div>';
}
function homeAtlas(){
 return '<section class="home-atlas" aria-label="地圖預覽">'+atlasBar(false)+atlasFrame()+'</section>';
}
function closeAtlas(){
 const dialog=$('play-atlas');
 if(dialog.open){dialog.close();return}
 const panel=document.querySelector('.home-atlas.expanded');
 if(!panel)return;
 panel.classList.remove('expanded');document.body.classList.remove('atlas-open');
 const b=panel.querySelector('button');b.textContent='展開地圖';b.setAttribute('aria-expanded','false');b.focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAtlas()});
window.addEventListener('message',e=>{
 if(e.origin===location.origin&&e.data==='atlas-close'&&Array.from(document.querySelectorAll('.atlas-frame')).some(f=>f.contentWindow===e.source))closeAtlas();
});
$('play-atlas').addEventListener('close',()=>{$('play-atlas').replaceChildren();document.body.classList.remove('atlas-open')});
function home(){
 const resume=previewOnEntry||(s.started&&!s.end);
 return '<section class="page entry"><div class="top"><b class="brand">SPECIAL ZONE</b><button class="subtle" data-act="rules">規則手冊</button></div><h1><span>1994</span>深圳經濟特區</h1>'+homeAtlas()+'<div class="intro-text"><p>進入特區，需要通行證。</p><p>有人可以自由穿行，有人第一次持證過關，也有人沒有獲得通行證的辦法。</p><p>你將成為其中一員。前往自己的起點，等待其他人就位。</p></div><div class="entry-actions">'+btn('lab','流程測試台')+btn('enter',resume?(s.end?'查看上局結果':'繼續試玩'):'確認參加',true)+'</div></section>';
}
const birth={
 boy:'你是一個剛剛成年的少年，需要前往香港尋找失聯的家人。一位老鄉會幫助你。請先找到他，避免自己的黑點暴露。',
 worker:'你是一個工人，第一次持證進深圳上工。從檢查站過關後，你會獲得紅色身份。請先在關外找到你的老鄉。你可以提供十分鐘的庇護，過關後為他打掩護。',
 driver:'你是一名特區的紅色出租車司機，可以自由過關。你可以走完五處檢查站，每單賺二十點。也可以接兩人上車，先收五十點車費。男孩抵達福田口岸交付區，你就完成了載客訂單。',
 guard:'你是一名特區的聯防隊員。追蹤地圖上的黑點，查驗可能藏著他的紅點。抓到男孩即可獲勝，查到走私貨物另有獎勵。'
};
const topLine='<div class="top"><b class="brand">SPECIAL ZONE</b><button class="subtle" data-act="rules">規則手冊</button></div>';
function legend(){
 const items=[['driver','紅色','擁有通行權，可以自由過關。'],['worker','綠色','持有通行證，尚未第一次入關。'],['boy','黑色','沒有通行證，需要避免被發現。']];
 return '<section class="page stage">'+fieldToolbar()+topLine+'<h1>定位點顏色</h1><div class="legend">'+items.map(([k,n,d])=>'<div><i class="dot" style="--dot:'+roles[k].color+'"></i><span><b>'+n+'</b>　'+d+'</span></div>').join('')+'</div><div class="stage-actions">'+btn('readColors','查看我的身份',true)+'</div></section>';
}
function briefing(){
 const r=roles[s.role];
 if(s.role!=='guard'&&!s.seen[s.role])return legend();
 const actions=s.role==='driver'&&!s.job?btn('job-cargo','走私貨物')+btn('job-passenger','偷渡旅客'):btn('toReady','前往起點',true);
 return '<section class="page stage">'+fieldToolbar()+topLine+'<h1 style="color:'+r.color+'">'+r.name+'</h1><div class="copy"><p>'+birth[s.role]+'</p><p>待所有成員就位，點選進入地圖。</p></div><div class="stage-actions">'+actions+'</div></section>';
}
function readyView(){
 const count=Object.keys(s.ready).length,confirmed=Object.keys(s.confirmed).length,r=roles[s.role];
 let action='';
 if(!s.ready[s.role])action=btn('ready','確認到達起點',true);
 else if(count<4)action=btn('next-ready','切換到下一位試玩角色');
 action+=count===4&&!s.confirmed[s.role]?btn('start','進入地圖',true):'<button disabled>進入地圖</button>';
 return '<section class="page stage">'+fieldToolbar()+topLine+'<h1>等待就位</h1><p>'+r.start+'</p>'+fieldMap()+'<p id="field-read" class="notes"></p>'+'<div class="ready-line"><span>已就位 '+count+' / 4</span><span>已確認 '+confirmed+' / 4</span></div><div class="controls">'+action+'</div><p class="notes">單機試玩，依次代四人就位、確認。</p></section>';
}
function hud(){
 return '<div class="hud"><b id="clock" aria-label="剩餘時間">'+time(Math.max(0,s.started+7200000-(s.finishedAt||Date.now())))+'</b><span>餘額 '+s.cash[s.role]+'</span></div>';
}
function playPanel(){
 const [title,desc,actions]=nextMove(),event=title==='聯防詢問'||title.includes('商議入關')||title==='商量入關路線';
 const cover=s.coverSince&&['worker','boy'].includes(s.role)?'<p class="hint">身份已隱藏 · 剩餘庇護時間 <b id="coverTime"></b></p>':s.role==='worker'&&s.route==='wire'?'<p class="hint">剩餘庇護時間 <b id="coverTime"></b></p>':'';
 const count=(actions.match(/<button/g)||[]).length;
 const panel=count===1&&!event?'<div class="compact"><h2>'+title+'</h2>'+actions+'</div>':'<h2>'+title+'</h2>'+(event?'<p>'+desc+'</p>':'')+'<div class="controls">'+actions+'</div>';
 return panel+cover+(notice?'<div class="notes" role="status">'+notice+'</div>':'');
}
function playView(){
 return '<section class="page play">'+hud()+fieldToolbar()+fieldMap()+'<p id="field-read" class="notes"></p><section class="sheet" id="field-panel">'+playPanel()+'</section></section>';
}
function resultView(){
 const won=s.end==='抵港',boyMarker={p:coord('boy'),c:won?'#fff':roles.boy.color,me:s.role==='boy',win:won&&Date.now()-(s.wonAt||0)<1600};
 return '<section class="page play">'+hud()+fieldToolbar()+fieldMap()+'<section class="sheet summary"><h2>'+({抵港:'男孩抵達香港',被抓:'男孩被抓獲',超時:'行動已超時',主動掉線:'主動掉線 · 本局結束'}[s.end]||'行動結束')+'</h2><p>男孩 · '+(s.route==='wire'?'鐵絲網路線':s.route==='taxi'?'出租車路線':'尚未選路')+'，'+(s.route==='wire'&&s.phase==='inside'?'受傷':'未受傷')+'，'+(s.atPort?'已到口岸':'未到口岸')+'。</p><p>工人 · 庇護 '+time(600000-left())+'，受到 '+s.inspected+' 次盤查。</p><p>司機 · 收入 '+s.cash.driver+' 點，'+(s.driverResult||'未完成')+'。</p><p>聯防 · '+(s.end==='被抓'?'抓獲男孩':'未抓獲男孩')+'，查獲貨物 '+s.seized+' 次。</p><div class="controls">'+btn('restart','再玩一局',true)+'</div></section></section>';
}
function render(){
 if(s.page==='setup')s.page='brief';
 const views={home,brief:briefing,ready:readyView,play:playView,result:resultView};
 if(document.querySelector('.home-atlas.expanded'))document.body.classList.remove('atlas-open');
 main.innerHTML=(previewOnEntry?home:(views[s.page]||home))();fieldEvents();refreshPanel();save();updateGPS();tick();
}
function show(title,content){
 if(!modal.open)remainFocus=document.activeElement;
 body.innerHTML='<h2 id="dialog-title">'+title+'</h2>'+content;if(!modal.open)modal.showModal();modal.scrollTop=0
}
function closeModal(){modal.close()}
modal.addEventListener('close',()=>{if(remainFocus?.isConnected)remainFocus.focus()});
$('close').onclick=closeModal;
function showRules(){show('規則手冊','<p>1994 年，男孩想穿過深圳二線關，去香港尋找失聯的家人。四個人拿著不同的地圖，有各自的目的。</p><details class="info" open><summary>怎麼玩這一版</summary><p>單機共用一局。依次代四名角色就位並確認進入地圖。開局後在「試玩選項」里切換角色。測試台可將本機 GPS 綁定一名角色，也可點圖模擬移動。計時在離開頁面時繼續，刷新可接著玩。</p></details><details class="info"><summary>兩條路線與兩次結算</summary><p>出租車合付 50 點，司機守約時男孩的黑點隱藏。鐵絲網花費 30 點，必然受傷。工人的庇護共十分鐘，可暫停，期間仍可能閃現。兩條路都有可能被聯防抓到。</p><p>男孩到達福田口岸交付區，守約司機完成訂單。男孩正常通關抵港後才獲勝。</p></details><details class="info"><summary>司機和聯防</summary><p>司機也可選五單貨運，每單 20 點。載客入關後，聯防靠近會觸發一次抉擇。收下 50 點會暴露男孩位置。僅在關內允許追捕的區域現場確認抓獲，聯防才獲勝。口岸查驗區域停止追捕。</p></details><details class="info"><summary>定位與試玩參數</summary><p>允許定位後，可在行動記錄查看本機經緯度和精度。位置僅在本機顯示。實地測試使用 WGS84 坐標。測試點位與觸發圈為試玩參數。五個任務站暫用編號。車費暫分男孩 20 點、工人 30 點，拒絕收買後本局不再詢問。星級留待實測。</p></details>')}
function tick(){
 if(gpsRole&&$('field-read'))refreshPanel();
 if(s.page==='result')return;
 if(!s.started||s.end)return;const remaining=s.started+7200000-Date.now();
 if(remaining<=0){finish('超時');render();return}
 if($('clock'))$('clock').textContent=time(remaining);
 if(s.coverSince&&left()===0){stopCover();render();return}
 if($('coverTime'))$('coverTime').textContent=time(left());
 if(s.coverSince&&Date.now()>=s.flashAt+5000){s.flashAt=Date.now()+15000+Math.random()*30000;save()}
 if(s.page==='play'&&s.role==='guard'&&s.coverSince&&lastFlash!==!!isFlash()){lastFlash=!!isFlash();render()}
}
let lastFlash=false;
function boardIfReady(){if(s.driverOK&&s.boyOK&&s.workerOK&&!s.aboard){s.aboard=true;s.cash.boy-=20;s.cash.worker-=30;s.cash.driver+=50;add('乘客已上車，車費 50 點已付清。')}}
function enterTaxi(){s.phase='inside';s.workerInside=true;for(const k of ['driver','worker','boy']){s.pos[k]='inner';if(k!==gpsRole)setPoint(k,fieldSites.inner)}add('三人已入關，司機開始庇護男孩。')}
function arrivePort(){
 s.atPort=true;s.pos.boy='port';if(s.route==='taxi'&&!s.driverResult)s.driverResult='守約交付';
 add('男孩已到交付區，進入正常通關階段。');
}
function act(id){
 if(fieldAction(id))return;
 if(targetFor(id)&&!inReach(id)){notice='請先抵達任務點。';refreshPanel();return}

 if(id==='enter'&&previewOnEntry){previewOnEntry=false;if(gpsRole&&!s.end)requestGeo();render();return}
 if(id==='atlas-play'){
   if(modal.open)closeModal();
   const dialog=$('play-atlas');dialog.innerHTML=atlasBar(true)+atlasFrame();dialog.showModal();document.body.classList.add('atlas-open');return;
 }
 if(id==='atlas-size'){
   const panel=document.querySelector('.home-atlas');
   if($('play-atlas').open||panel?.classList.contains('expanded')){closeAtlas();return}
   if(panel){panel.classList.add('expanded');document.body.classList.add('atlas-open');const b=panel.querySelector('button');b.textContent='收起地圖';b.setAttribute('aria-expanded','true')}
   return;
 }
 if(id==='rules'){showRules();return}
 else if(id==='menu'){show('試玩選項','<button class="map-entry" data-act="atlas-play">查看 1994 街道簡圖</button>'+btn('switch','切換角色')+btn('details','定位與個人行動記錄')+btn('rules','規則手冊')+btn('home','回到首頁'));return}
 else if(id==='home'){closeModal();s.page='home';notice=''}
 else if(id==='enter'||id==='restart'){
  if(id==='enter'&&s.started&&!s.end)s.page='play';
  else{stopGeo();gpsRole=null;gpsRecord=null;fix=null;fieldStatus='';pickPosition=false;s=fresh();s.first=roll();s.role=s.first;s.page='brief';notice=''}
  if(key===regularKey&&!gpsRole)gpsRole=s.role;
  if(gpsRole)requestGeo();
 }
 else if(id==='readColors'){s.seen[s.role]=true}
 else if(id==='toReady'){s.page='ready'}
 else if(id.startsWith('job-')&&s.page==='brief'&&s.role==='driver'){s.job=id.slice(4);s.route=s.job==='cargo'?'wire':'';s.offer=s.job==='cargo'?'declined':'pending';s.page='ready'}
 else if(id==='ready'&&s.page==='ready'){s.ready[s.role]=true}
 else if(id==='next-ready'&&s.page==='ready'){const k=Object.keys(roles).find(r=>!s.ready[r]);if(k){s.role=k;s.page='brief'}}
 else if(id.startsWith('role-')||id.startsWith('switch-')){s.role=id.split('-')[1];if(modal.open)closeModal();notice=''}
 else if(id==='start'&&s.page==='ready'&&Object.keys(s.ready).length===4){
  s.confirmed[s.role]=true;const k=Object.keys(roles).find(r=>!s.confirmed[r]);
  if(k)s.role=k;
  else{s.role=s.first;s.started=Date.now();s.page='play';add('四人已確認進入地圖。')}
 }
 else if(id==='switch'){show('切換視角',roleButtons());return}
 else if(id==='details'){show('定位與行動記錄','<p class="gps" id="geo"></p><p class="gps" id="coords"></p>'+(!s.end?btn('gps','重新請求定位'):'')+'<ol class="log">'+s.log.filter(t=>s.end||t.role===s.role).map(t=>'<li>'+t.line+'</li>').join('')+'</ol>');updateGPS();return}
 else if(id==='gps'){stopGeo();gpsRole=s.role;gpsRecord=null;requestGeo();updateGPS();return}
 else if(s.page!=='play'||s.end)return;
 else if(id==='meet'){s.pos[s.role]='meet';add(roles[s.role].name+'抵達碰頭點。')}
 else if(id==='offer'){s.job='passenger';s.offer='pending';add('司機已發出載客邀約。')}
 else if(id==='freight'||id==='decline'){s.job='cargo';s.route='wire';s.offer='declined';add(id==='decline'?'工人婉拒邀約。司機轉為貨運。':'司機選擇貨運。男孩和工人將走鐵絲網路線。')}
 else if(id==='accept'){s.offer='accepted';s.route='taxi';add('工人接受邀約，等待司機接客。')}
 else if(['driverOK','workerOK','boyOK'].includes(id)){s[id]=true;s.pos[s.role]='meet';add(roles[s.role].name+'已確認。');boardIfReady()}
 else if(id==='crossTaxi')enterTaxi();
 else if(id==='crossWire'){s.phase='inside';s.pos.boy='inner';s.cash.boy-=30;add('男孩已入關，受傷並付出 30 點。')}
 else if(id==='workerCross'){s.workerInside=true;s.pos.worker='inner';add('工人持證入關，定位轉為紅點。')}
 else if(id==='cover'){if(s.coverSince){stopCover();add('工人暫停庇護。')}else{s.coverSince=Date.now();s.flashAt=Date.now()+12000+Math.random()*25000;add('工人開啓庇護。')}}
 else if(id==='workerDecoy'||id==='driverDecoy'){if(gpsRole===s.role){notice='請按實際路線行走。';refreshPanel();return}s.pos[s.role]=s.pos[s.role]==='decoy'?'inner':'decoy';setPoint(s.role,fieldSites[s.pos[s.role]]);add(roles[s.role].name+'已移動。')}
 else if(id==='hide'||id==='bribe'){s.bribeAsked=true;if(id==='bribe'){s.cash.driver+=50;s.cash.guard-=50;s.driverResult='出賣乘客';add('司機收下 50 點，男孩的位置已暴露。')}else add('司機隱瞞載客，庇護繼續。')}
 else if(id==='deliverCargo'){s.pos.driver='cargo'+s.cargo;s.cargo++;s.cash.driver+=20;if(s.cargo===5)s.driverResult='貨運達標';add('交付第 '+s.cargo+' 單貨物，收入 20 點。')}
 else if(id.startsWith('inspect-')){const k=id.split('-')[1];if(apart('guard',k)>45)return;if(k==='worker'){s.inspected++;add('查到工人。'+(apart('boy','guard')<=5&&canInspect()?'男孩也在現場。':'此次盤查落空。'))}else if(s.job==='cargo'&&s.cargo<5){if(s.lastSeized!==s.cargo){s.seized++;s.lastSeized=s.cargo;add('查獲一批遊戲貨物，記入附加成績。')}else add('本批貨物已查驗。')}else add('查到司機。'+(s.aboard&&s.phase==='inside'&&!s.bribeAsked?'切換司機視角作出答復。':'未查獲貨物。'))}
 else if(id==='catch'&&canInspect()&&apart('guard','boy')<=5){s.pos.guard=s.pos.boy;finish('被抓')}
 else if(id==='port')arrivePort();
 else if(id==='hk'&&s.atPort)finish('抵港');
 render()
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)act(b.dataset.act)});
setInterval(tick,1000);render();
