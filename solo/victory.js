/* Load once per page; present on transition into the successful Hong Kong ending. */
(() => {
  'use strict';
  let currentDialog = null;
  const css = `
    #sz-victory::backdrop { background: #172135; }
    #sz-victory {
      border: 0; padding: 0; margin: 0; inset: 0;
      width: 100%; max-width: none; height: 100%; height: 100dvh;
      max-height: none; box-sizing: border-box; color: white;
      background: linear-gradient(115deg, #bc3549 0%, #cb6a32 17%, #d5a83e 33%, #538657 48%, #267d9c 64%, #485bb2 81%, #8e499e 100%);
      font-family: system-ui, -apple-system, "PingFang HK", "Noto Sans TC", sans-serif;
      isolation: isolate; z-index: 2147483647; overflow: auto;
    }
    #sz-victory[open] { display: grid; place-items: center; }
    #sz-victory::before { content: ""; position: absolute; inset: 0; z-index: -1;
      background: linear-gradient(to bottom, transparent, rgba(10,18,26,.25) 30%,rgba(10,18,26,.54) 52%,rgba(10,18,26,.32) 72%, transparent);
    }
    #sz-victory .sz-message { width: min(52rem,100%); box-sizing: border-box;
      padding: max(28px,env(safe-area-inset-top)) 20px max(28px,env(safe-area-inset-bottom));
      text-align: center; margin: auto;
    }
    #sz-victory h1 { color: white; font: 750 clamp(2.05rem,7.6vw,5.2rem)/1.2 system-ui,sans-serif;
      text-wrap: balance; margin: 0; padding: 0; white-space: normal; letter-spacing: .025em;
    }
    #sz-victory p { margin: .65rem auto 2.1rem; color: white;
      font: 550 clamp(1rem,3vw,1.55rem)/1.45 system-ui,sans-serif; text-wrap: balance; }
    #sz-victory button { display: inline-block; width: auto; height: auto; min-width: 8rem; min-height: 48px;
      margin: 0; border: 1px solid white; background: white; color: #182024; border-radius: 999px;
      padding: .7rem 1.4rem; cursor: pointer; font: 650 1rem/1.4 system-ui,sans-serif; }
    #sz-victory button:focus-visible { outline: 3px solid #10202a; outline-offset: 3px; }
    @media (forced-colors: active) {
      #sz-victory { background: Canvas; color: CanvasText; }
      #sz-victory h1, #sz-victory p { color: CanvasText; }
      #sz-victory button { color: ButtonText; background: ButtonFace; border-color: ButtonText; }
    }
  `;
  window.showZoneVictory = function showZoneVictory(onClose) {
    if (currentDialog?.isConnected) return currentDialog;
    if (!document.getElementById('sz-victory-css')) {
      const style = document.createElement('style');
      style.id = 'sz-victory-css';
      style.textContent = css;
      document.head.append(style);
    }
    const priorFocus = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.id = 'sz-victory';
    dialog.lang = 'zh-Hant';
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'sz-victory-title');
    dialog.setAttribute('aria-describedby', 'sz-victory-en');
    dialog.innerHTML = '<div class="sz-message"><h1 id="sz-victory-title">恭喜你已通關</h1><p id="sz-victory-en" lang="en">Congratulations, you made it through!</p><button type="button">查看結算</button></div>';
    currentDialog = dialog;
    document.body.append(dialog);
    const button = dialog.querySelector('button');
    const finish = () => {
      if (currentDialog !== dialog) return;
      currentDialog = null;
      dialog.remove();
      if (priorFocus?.isConnected && typeof priorFocus.focus === 'function') priorFocus.focus({preventScroll:true});
      if (typeof onClose === 'function') onClose();
    };
    dialog.addEventListener('close', finish, {once:true});
    button.addEventListener('click', () => typeof dialog.close === 'function' ? dialog.close() : finish());
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      dialog.style.position = 'fixed';
      dialog.addEventListener('keydown', e => {
        if (e.key === 'Tab') { e.preventDefault(); button.focus(); }
        if (e.key === 'Escape') finish();
      });
    }
    button.focus({preventScroll:true});
    return dialog;
  };
})();
