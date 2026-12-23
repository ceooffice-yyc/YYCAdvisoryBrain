// While any pop-up is open the page behind it stays still: only the pop-up's own content scrolls.
//
// It needs no change in the pop-ups themselves: every pop-up sits in a ".yyc-modal-backdrop", so this watches for one to be in the page. The page is locked while at least one
// is there, so stacked pop-ups (a confirmation over a window) unlock it only when the last one has gone. Locking removes the page's scroll bar, which would make the page
// jump sideways, so the width of that bar is kept as padding for as long as the lock lasts. The place on the page is not touched, so it is where it was after closing.

const LOCK = 'yyc-scroll-locked';

export function installScrollLock(doc = document) {
  const root = doc.documentElement;
  let locked = false;
  const sync = () => {
    const want = !!doc.querySelector('.yyc-modal-backdrop');
    if (want === locked) return;
    locked = want;
    if (want) {
      const bar = Math.max(0, (doc.defaultView || window).innerWidth - root.clientWidth); // the width of the scroll bar the page is about to lose
      root.style.setProperty('--yyc-scrollbar', `${bar}px`);
      root.classList.add(LOCK);
    } else {
      root.classList.remove(LOCK);
      root.style.removeProperty('--yyc-scrollbar');
    }
  };
  const watcher = new MutationObserver(sync);
  watcher.observe(doc.body, { childList: true, subtree: true });
  sync();
  return () => { watcher.disconnect(); locked = true; root.classList.remove(LOCK); root.style.removeProperty('--yyc-scrollbar'); };
}
