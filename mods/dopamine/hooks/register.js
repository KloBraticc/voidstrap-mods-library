const FILL = `
  *:has(iframe#game-element) {
    transform: none !important;
    filter: none !important;
    contain: none !important;
    overflow: visible !important;
    z-index: 2147483646 !important;
  }
  html:not(#a#b),body:not(#a#b) {
    overflow: hidden !important;
    background: #000 !important;
  }
  *::-webkit-scrollbar {
    display: none !important;
  }
  iframe#game-element {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    max-width: none !important;
    max-height: none !important;
    z-index: 2147483647 !important;
    border: 0 !important;
  }
`;

const GAME = { url: 'https://poki.com/en/g/subway-surfers', title: 'Subway Surfers on Poki', css: FILL };

const canDock = $ => typeof $.web.close === 'function';

const open = $ => {
  const result = $.web.open(canDock($) ? { ...GAME, dock: 'right', width: 340 } : { ...GAME, width: 420, height: 720 });
  if (!result.ok) $.ui.message(result.reason, 'Subway Surfers');
};

export const register = on => {
  on('session.start', ($, e, next) => {
    $.modpages.add({ id: 'play', title: 'Subway Surfers', icon: 'Games24', action: true });
    if (canDock($)) open($);
    return next(e);
  });
  on('ui.event', { id: 'play', plugin: 'dopamine' }, ($, e, next) => {
    if (!canDock($) || !$.web.close()) open($);
    return next(e);
  });
};
