export const victoryDuration = 2500;

function entry(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function renderEnding(container, result, kind) {
  if (kind === 'victory') {
    const rainbow = entry('div', '', 'ending-rainbow');
    rainbow.setAttribute('aria-hidden','true');
    const copy = entry('div','','ending-victory-copy');
    const title = entry('h1','恭喜你已通關');
    title.id = container.id + '-title';
    const english = entry('p','Congratulations. You made it.');
    english.lang = 'en';
    copy.append(title,english);
    container.replaceChildren(rainbow,copy);
    return;
  }

  const sheet = entry('div','','ending-sheet');
  sheet.append(entry('p','本局結果 · '+result.outcome,'ending-outcome'));
  if (result.name) sheet.append(roleLabel(result));
  const title = entry('h2',result.title);
  title.id = container.id + '-title';
  sheet.append(title);
  appendStats(sheet,result);

  if (Array.isArray(result.players)) {
    const seats = entry('div','','ending-seats');
    for (const player of result.players) {
      const section = entry('section','','ending-seat');
      section.append(roleLabel(player),entry('h3',player.title));
      appendStats(section,player);
      seats.append(section);
    }
    sheet.append(seats);
  }
  container.replaceChildren(sheet);
}

function roleLabel(result) {
  const label = entry('p',result.name,'ending-role');
  label.dataset.role = result.role;
  return label;
}

function appendStats(section, result) {
  const rows = result.stats?.filter(([label]) => result.role !== 'boy' || label !== '抵港用時');
  if (rows?.length) {
    const stats = entry('dl','','ending-stats');
    for (const [label, value] of rows) {
      const row = entry('div', '');
      row.append(entry('dt',label),entry('dd',value));
      stats.append(row);
    }
    section.append(stats);
  }
  if (result.closing) section.append(entry('p',result.closing,'ending-closing'));
}

export function createEnding() {
  const dialog = entry('dialog','','ending-dialog');
  dialog.id = 'game-ending';
  dialog.setAttribute('aria-labelledby','game-ending-title');
  document.body.append(dialog);
  let timer;

  function show(result, controls, celebrate = false) {
    clearTimeout(timer);
    const view = kind => {
      dialog.dataset.ending = kind;
      renderEnding(dialog,result,kind);
      const actions = entry('div','','ending-actions');
      if (kind === 'victory') {
        const next = entry('button','查看結算');
        next.type = 'button';
        next.onclick = () => { clearTimeout(timer); view('settlement'); };
        actions.append(next);
      } else {
        for (const [label, run] of controls) {
          const button = entry('button',label);
          button.type = 'button';
          button.onclick = run;
          actions.append(button);
        }
      }
      dialog.append(actions);
      if (!dialog.open) dialog.showModal();
      else actions.firstElementChild?.focus();
      dialog.scrollTop = 0;
    };
    view(celebrate ? 'victory' : 'settlement');
    if (celebrate) timer = setTimeout(() => { if (dialog.open) view('settlement'); }, victoryDuration);
  }
  dialog.addEventListener('close', () => { if (!dialog.open) clearTimeout(timer); });
  return {show, close:()=>{clearTimeout(timer);dialog.close();}};
}
