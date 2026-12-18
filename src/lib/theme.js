// Light / dark / Auto. Auto follows the device (and changes by itself at sunset); Light and Dark are a manual choice kept on this device.
// The colours themselves are CSS (src/index.css): <html data-theme="light|dark"> overrides the device setting, no attribute means Auto.
// Switching grows a circle of the new theme from the pressed button (the View Transitions feature); a browser without it gets a short fade,
// and a person who asked for reduced motion gets an instant switch.

const KEY = 'yyc-theme';
const COLORS = { light: '#EAF5FC', dark: '#0D1720' }; // the browser's top bar, same as the page colour
const DURATION = 650;
const EASE = 'cubic-bezier(.4,0,.2,1)';
const listeners = new Set();
let busy = false;

const emit = () => listeners.forEach((f) => f());
const dark = () => { try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; } };
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/* -> 'auto' | 'light' | 'dark' */
export function getPref() {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; }
}
/* -> 'light' | 'dark': what is on screen now */
export const effective = (pref = getPref()) => (pref === 'auto' ? (dark() ? 'dark' : 'light') : pref);
/* One string for useSyncExternalStore: "<pref>|<effective>" */
export const snapshot = () => `${getPref()}|${effective()}`;
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function syncMeta(pref) {
  let m = document.getElementById('yyc-theme-color');
  if (pref === 'auto') { if (m) m.remove(); return; }
  if (!m) { m = document.createElement('meta'); m.id = 'yyc-theme-color'; m.name = 'theme-color'; document.head.insertBefore(m, document.head.firstChild); }
  m.content = COLORS[pref];
}
function commit(pref) {
  try { if (pref === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, pref); } catch { /* storage blocked: lasts until reload */ }
  const root = document.documentElement;
  if (pref === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', pref);
  syncMeta(pref);
  emit();
}

/* Applies the saved choice (the small script in public/theme-init.js already did, before the first paint) and follows the device while on Auto. */
if (typeof window !== 'undefined') {
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { syncMeta(getPref()); emit(); }); } catch { /* old browser: no live follow */ }
}

/* pref: 'auto' | 'light' | 'dark'; origin: the element that was pressed (the circle grows from its centre). */
export async function setPref(pref, origin) {
  if (pref !== 'auto' && pref !== 'light' && pref !== 'dark') return;
  if (busy) return; // a switch is still playing: ignore, never queue
  const to = pref === 'auto' ? (dark() ? 'dark' : 'light') : pref;
  if (to === effective()) { commit(pref); return; } // nothing visible changes
  if (reduced()) { commit(pref); return; }
  const root = document.documentElement;
  if (typeof document.startViewTransition !== 'function') {
    root.classList.add('yyc-theme-fade');
    commit(pref);
    setTimeout(() => root.classList.remove('yyc-theme-fade'), 450);
    return;
  }
  busy = true;
  const r = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : null;
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r ? r.top + r.height / 2 : 0;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.classList.add('yyc-vt');
  try {
    const vt = document.startViewTransition(() => { commit(pref); });
    await vt.ready;
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: DURATION, easing: EASE, pseudoElement: '::view-transition-new(root)' },
    );
    await vt.finished;
  } catch { /* the switch itself already happened in the callback */ } finally {
    root.classList.remove('yyc-vt');
    busy = false;
  }
}
