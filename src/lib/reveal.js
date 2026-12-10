// Shows the answer word by word. The AI writes far faster than anyone reads, so what has arrived is revealed at a steady pace that speeds
// up when much is waiting: the screen is never more than a moment or two behind.

const TICK = 40; // ms

export function createReveal(onShow, { instant = false, every = setInterval, stopEvery = clearInterval } = {}) {
  let target = '';
  let shown = 0;
  let timer = null;
  let waiting = [];
  const halt = () => { if (timer !== null) stopEvery(timer); timer = null; waiting.forEach((done) => done()); waiting = []; };
  const hidden = () => instant || (typeof document !== 'undefined' && document.hidden);
  const tick = () => {
    if (shown < target.length) {
      let next = hidden() ? target.length : Math.min(target.length, shown + Math.max(4, Math.ceil((target.length - shown) / 24)));
      while (next < target.length && !/\s/.test(target[next]) && !/[\u4e00-\u9fff]/.test(target[next])) next++; // whole words only
      shown = next;
      onShow(target.slice(0, shown));
    }
    if (shown >= target.length) halt();
  };
  return {
    push({ at, add }) {
      target = target.slice(0, at) + add;
      if (shown > at) { shown = at; onShow(target.slice(0, shown)); }
      if (timer === null) timer = every(tick, TICK);
    },
    /* resolves once everything that arrived is on the screen */
    finish() { return shown >= target.length ? Promise.resolve() : new Promise((done) => { waiting.push(done); if (timer === null) timer = every(tick, TICK); }); },
    stop: halt,
  };
}
