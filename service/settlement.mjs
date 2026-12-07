const roles = {boy:'男孩', worker:'工人', driver:'出租車司機', guard:'聯防隊員'};
const outcomes = {
  '男孩成功抵港': '男孩成功抵港',
  '抵港': '男孩成功抵港',
  '男孩被抓獲': '男孩被截獲',
  '五米內抓獲男孩': '男孩被截獲',
  '復核通過，男孩被抓獲': '男孩被截獲',
  '時間耗盡': '時間耗盡',
  '超時': '時間耗盡',
  '管理員提前結束': '管理員提前結束'
};
const format = seconds => {
  const n = Math.max(0, Math.floor(seconds));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
};

function playerResult(game, role, outcome, end) {
  const arrived = outcome === '男孩成功抵港';
  const caught = outcome === '男孩被截獲';
  const stats = [];
  const money = (label, amount) => {
    if (Number.isFinite(amount)) stats.push([label, amount + ' 元']);
  };
  const count = (label, amount) => {
    if (Number.isFinite(amount)) stats.push([label, amount + ' 次']);
  };
  let title, closing;

  if (role === 'boy') {
    title = arrived ? '你抵達了香港' : caught ? '你被截獲了' : '你的旅程到此為止';
    closing = arrived ? '你到了香港。下一步，是去找家人。' :
      caught ? '你停在了去香港的路上。' :
      game.port ? '你已到了交付區。香港還在前面。' : '去香港找家人的路，這一局還沒有走完。';
    const entry = !game.inside?.boy ? '尚未入關' :
      ({taxi:'出租車', pair:'與老鄉結伴翻網', split:'獨自翻網'})[game.route];
    if (entry) stats.push(['入關方式', entry]);
    if (game.inside?.boy && ['pair','split'].includes(game.route)) stats.push(['翻網結果',game.injured ? '受傷' : '未受傷']);
    money('剩餘金額',game.cash?.boy);
  }

  if (role === 'worker') {
    title = '你的同行記錄';
    closing = '這一局到此為止。';
    const entry = !game.inside?.worker ? '尚未入關' :
      ({taxi:'同車過關', pair:'與老鄉結伴翻網', split:'持證過關'})[game.route];
    if (entry) stats.push(['入關方式',entry]);
    if (game.rides === 50 || game.fees > 0) money('已付車費',(game.rides === 50 ? 30 : 0) + (game.fees || 0));
    else money('剩餘金額',game.cash?.worker);
    if (game.recap?.workerExit || game.log?.some(([, line]) => line === '工人 · 下車掩護')) {
      title = '你選擇下車掩護';
      stats.push(['入關後的選擇','下車掩護']);
      closing = '你下了車，把接下來的路交給了他。';
    } else if (game.route === 'taxi' && game.inside?.worker && game.inside?.boy) {
      title = '你陪老鄉過了關';
      if (game.passengers?.includes('worker')) stats.push(['結束時','仍在車上']);
      closing = '過關那一段路，你和他坐在同一輛車裡。';
    } else if (game.route === 'pair' && game.inside?.worker && game.inside?.boy) {
      title = '你陪老鄉過了關';
      closing = '翻過那道線時，你們走在一起。';
    } else if (game.route === 'split' && game.reunited) {
      title = '你在關內與老鄉再會';
      closing = '分開過關之後，你們在約定的地方再見。';
    } else if (game.route === 'split' && game.inside?.worker) {
      title = '你持證過了關';
      closing = '通行證讓你過了這一道關。';
    }
    if (game.shieldUsed > 0) stats.push(['已用庇護時間',format(game.shieldUsed)]);
  }

  if (role === 'driver') {
    [title,closing] = ({
      '守約送達': ['你守約送達','你把人送到了約定的地方。'],
      '收入達標': ['你的收入達標','一筆一筆，你完成了這一局的收入目標。'],
      '出賣乘客': ['你收下 50 元，出賣了乘客','你收下了聯防的錢，透露男孩在車上。'],
      '訂單失敗': ['載客訂單未完成','這趟訂單在送達前就結束了。'],
      '中途終止': ['載客訂單中途終止','乘客中途離車，這趟訂單到此為止。']
    })[game.result] || ['你的行車記錄','這一局的行程到此結束。'];
    if (game.rides > 0) money('關外車費收入',game.rides);
    if (game.fees > 0) money('關內接應收入',game.fees);
    if (game.bribes > 0) money('聯防支付的款項',game.bribes);
    if (game.job === 'cargo') {
      count('已交貨',game.cargo);
      money('貨運收入',Number.isFinite(game.cargo)?game.cargo*20:0);
      stats.push(['個人收入目標',game.result==='收入達標'?'已達標':'未達標']);
      if (!game.result) {
        title=game.recap?.pickupDelivered?'你協助男孩抵達交付區':'你的貨運行程結束';
        closing=game.recap?.pickupDelivered?'你的收入未達標，但你把男孩送到了交付區。':game.recap?.pickupTrips?'你完成了一部分貨運，也選擇了接應乘客。':'你的貨運收入還未達標。';
      }
    }
    if (game.rides!==50&&(game.job==='cargo'||game.recap?.pickupTrips)) {
      count('關內接應',game.recap?.pickupTrips);
      count('免費接應',game.recap?.freePickups);
      if (game.recap?.pickupDelivered)stats.push(['協助男孩送達','已送至交付區']);
      else if(game.job==='cargo'&&game.cargoVersion===2)stats.push(['協助男孩送達','未送至交付區']);
    }
    money('最終金額',game.cash?.driver);
  }

  if (role === 'guard') {
    title = caught ? '你截獲了目標' : '追捕結束';
    closing = caught ? '追捕停在了目標被截獲的這一刻。' :
      game.port ? '目標已進入交付區。你的巡查到此為止。' : '你的巡查到此為止。';
    stats.push(['追捕結果',caught ? '截獲目標' : '未截獲目標']);
    if (Number.isFinite(game.recap?.guardFirstFix)) stats.push(['首次收到目標定位',format(game.recap.guardFirstFix)]);
    count('現場查驗',game.checks);
    if (game.recap?.reviews != null) count('提交抓捕復核',game.recap.reviews);
    if (caught && end.startsWith('復核')) stats.push(['結案方式','復核確認']);
    if (game.seized?.length) count('查獲貨物',game.seized.length);
  }

  return {role,name:roles[role],outcome,title,stats,closing};
}

export function settlement(game, role, assigned = Object.keys(roles), end = game.end) {
  const outcome = outcomes[end] || (end ? '本局結束' : '');
  if (!outcome) return;
  if (Object.hasOwn(roles, role)) return playerResult(game,role,outcome,end);
  if (role === 'admin') {
    return {role,outcome,title:'本局結算',stats:Number.isFinite(game.sec) ? [['遊戲經過',format(game.sec)]] : [],
      players:assigned.filter(seat=>Object.hasOwn(roles,seat)).map(seat=>playerResult(game,seat,outcome,end))};
  }
  if (role === 'observer') return {role,outcome,title:'本局結束',stats:[]};
}
