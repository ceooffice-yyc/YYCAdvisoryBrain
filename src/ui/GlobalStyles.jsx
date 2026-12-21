// The stylesheet for the whole app.
// Split out of src/App.jsx (PERF-02): the code is unchanged, only moved.
import { P, S, btnG, btnP } from "../theme.js";
import { AVATAR_TONES } from "../lib/initials.js";

export function GlobalStyles() {
  return (
    <style>{`
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body::-webkit-scrollbar { display: none; }
      body { background-color: ${P.paper}; background-image: var(--page-bg); background-attachment: fixed; }
      .yyc-root { background: transparent; color: ${P.ink}; min-height: 100vh; }
      .yyc-brandbar { height: 0px; background: linear-gradient(90deg, ${P.brand} 0%, ${P.brandDeep} 100%); position: sticky; top: 0; z-index: 50; }
      .yyc-shell { display: flex; min-height: calc(100vh); max-width: 1560px; margin: 0 auto; }
      @media (min-width: 1580px) { .yyc-shell { border-left: 1px solid ${P.line}; border-right: 1px solid ${P.line}; } }
      .yyc-sidebar { width: 256px; flex-shrink: 0; background: var(--side-bg); -webkit-backdrop-filter: blur(14px) saturate(1.2); backdrop-filter: blur(14px) saturate(1.2); border-right: 1px solid ${P.line}; display: none; flex-direction: column; padding: 22px 14px 16px; position: sticky; top: 0; height: 100vh; height: 100dvh; overflow-y: auto; } /* "top: 0" is what keeps it in place while the page scrolls */
      @media (min-width: 900px) { .yyc-sidebar { display: flex; } }
      .yyc-brand { display: flex; align-items: center; gap: 12px; padding: 2px 6px 24px; }
      .yyc-brand-mark { width: 42px; height: 42px; flex-shrink: 0; display: block; border-radius: 12px; box-shadow: 0 8px 16px -8px rgba(var(--brand-rgb), 0.6), 0 1px 2px rgba(0, 0, 0, 0.1); }
      .yyc-brand-mark svg { display: block; width: 100%; height: 100%; }
      .yyc-brand-text { min-width: 0; }
      .yyc-brand-name { font-size: 16px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.15; color: ${P.title}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .yyc-brand-sub { color: ${P.faint}; font-size: 12px; line-height: 1.3; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .yyc-search-btn { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; margin: 0 0 18px; padding: 8px 12px; border-radius: 13px; border: 1px solid ${P.lineDark}; background: ${P.paper}; color: ${P.sub}; font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; text-align: left; }
      .yyc-search-btn:hover { border-color: ${P.ink}; color: ${P.ink}; background: ${P.card}; }
      .yyc-search-btn-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .yyc-kbd { font-family: inherit; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.faint}; }
      .yyc-nav { display: flex; flex-direction: column; gap: 4px; flex: 1; }
      .yyc-nav-label { font-size: 11.5px; font-weight: 700; color: ${P.faint}; text-transform: uppercase; letter-spacing: 0.09em; padding: 0 10px 8px; }
      .yyc-nav-item { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 7px 10px 7px 7px; border-radius: 14px; background: transparent; border: none; cursor: pointer; font-size: 14px; font-weight: 600; color: ${P.sub}; text-align: left; font-family: inherit; transition: background .15s, color .15s; position: relative; }
      .yyc-nav-ico { width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center; border-radius: 10px; background: ${P.wash}; color: ${P.sub}; transition: background .15s, color .15s, box-shadow .15s; }
      .yyc-nav-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .yyc-nav-item:hover { background: ${P.wash}; color: ${P.ink}; }
      .yyc-nav-item:hover:not(.is-active) .yyc-nav-ico { background: ${P.card}; box-shadow: inset 0 0 0 1px ${P.lineDark}; color: ${P.ink}; }
      .yyc-nav-item.is-active { background: var(--nav-active-bg); box-shadow: var(--nav-active-shadow); color: ${P.brandText}; font-weight: 700; }
      .yyc-nav-item.is-active .yyc-nav-ico { background: linear-gradient(135deg, ${P.brand}, ${P.brandFill}); color: #fff; box-shadow: 0 6px 12px -6px rgba(var(--brand-rgb), 0.6); }

      .yyc-sidebar-foot { padding-top: 14px; border-top: 1px solid ${P.line}; margin-top: 14px; display: flex; flex-direction: column; gap: 10px; }
      .yyc-lang { display: flex; border: 1px solid ${P.lineDark}; border-radius: 8px; overflow: hidden; background: ${P.card}; }
      .yyc-lang-btn { flex: 1; padding: 6px 8px; font-size: 12px; font-weight: 650; background: transparent; color: ${P.sub}; border: none; cursor: pointer; font-family: inherit; }
      .yyc-lang-btn:hover { background: ${P.wash}; }
      .yyc-lang-btn.is-active { background: ${P.ink}; color: ${P.paper}; }
      .yyc-admin-btn { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 12px; border-radius: 8px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font-size: 12.5px; font-weight: 650; cursor: pointer; font-family: inherit; }
      .yyc-profile-btn { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border-radius: 13px; border: 1px solid ${P.line}; background: ${P.wash}; color: ${P.ink}; cursor: pointer; font-family: inherit; text-align: left; }
      .yyc-profile-btn:hover:not(:disabled) { background: ${P.wash}; border-color: ${P.ink}; }
      .yyc-profile-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .yyc-profile-compact { width: auto; padding: 3px; border-radius: 999px; }
      .yyc-avatar { width: 30px; height: 30px; border-radius: 50%; background: ${P.brandDeep}; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; flex-shrink: 0; }
      .yyc-admin-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-admin-btn.is-on { background: ${P.brandDeep}; border-color: ${P.brandDeepText}; color: #fff; }
      /* light / dark switch (src/lib/theme.js, src/ui/ThemeToggle.jsx): the new theme grows as a circle from the pressed button */
      .yyc-vt::view-transition-old(root), .yyc-vt::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
      .yyc-vt::view-transition-old(root) { z-index: 1; } .yyc-vt::view-transition-new(root) { z-index: 2; }
      .yyc-theme-fade, .yyc-theme-fade * { transition: background-color .35s ease, color .35s ease, border-color .35s ease, fill .35s ease, box-shadow .35s ease !important; }
      .yyc-theme-btn { display: flex; align-items: center; gap: 10px; font-family: inherit; font-size: 12.5px; font-weight: 600; color: ${P.ink}; background: ${P.card}; border: 1px solid ${P.line}; cursor: pointer; }
      .yyc-theme-btn:hover { border-color: ${P.ink}; }
      .yyc-theme-btn.is-row { width: 100%; padding: 8px 10px; border-radius: 11px; text-align: left; }
      .yyc-theme-btn.is-row small { margin-left: auto; font-size: 10.5px; font-weight: 700; color: ${P.sub}; border: 1px solid ${P.lineDark}; border-radius: 999px; padding: 1px 8px; }
      .yyc-theme-btn.is-icon { width: 36px; height: 36px; padding: 0; justify-content: center; border-radius: 50%; border-color: ${P.lineDark}; color: ${P.sub}; }
      .yyc-theme-ico { position: relative; width: 18px; height: 18px; flex: none; }
      .yyc-theme-ico svg { position: absolute; inset: 0; transition: transform .5s cubic-bezier(.34, 1.56, .64, 1), opacity .25s ease; }
      .yyc-theme-btn:not(.is-dark) .yyc-sun { transform: rotate(90deg) scale(.3); opacity: 0; }
      .yyc-theme-btn.is-dark .yyc-moon { transform: rotate(-90deg) scale(.3); opacity: 0; }
      .yyc-theme-seg { display: flex; background: ${P.wash}; border: 1px solid ${P.line}; border-radius: 12px; padding: 3px; gap: 2px; }
      .yyc-theme-seg button { flex: 1; font-family: inherit; font-size: 13px; font-weight: 600; padding: 8px 10px; border-radius: 9px; border: 0; background: transparent; color: ${P.sub}; cursor: pointer; min-height: 36px; }
      .yyc-theme-seg button[aria-checked="true"] { background: ${P.card}; color: ${P.brandText}; box-shadow: 0 1px 4px rgba(8, 41, 60, 0.2); }
      @media (prefers-reduced-motion: reduce) { .yyc-theme-ico svg { transition: none; } }
      @media (max-width: 899px) { .yyc-theme-btn.is-icon { width: 44px; height: 44px; } .yyc-theme-seg button { min-height: 44px; } .yyc-topbar .yyc-brand { min-width: 0; } .yyc-topbar-actions { flex-shrink: 0; } }
      @media (max-width: 359px) { .yyc-topbar .yyc-brand-text { display: none; } } /* the narrowest phones: the logo alone, so the three buttons fit */
      .yyc-foot-note { display: flex; gap: 9px; align-items: flex-start; font-size: 11.5px; color: ${P.faint}; line-height: 1.5; padding: 2px 6px 0; }
      .yyc-foot-note::before { content: ""; flex-shrink: 0; width: 7px; height: 7px; margin-top: 6px; border-radius: 50%; background: ${P.brand}; box-shadow: 0 0 0 3px rgba(var(--brand-rgb), 0.16); }
      .yyc-main { flex: 1; min-width: 0; display: flex; flex-direction: column; background: transparent; }
      .yyc-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; background: var(--glass); backdrop-filter: blur(10px); border-bottom: 1px solid ${P.line}; position: sticky; top: 0px; z-index: 30; }
      @media (min-width: 900px) { .yyc-topbar { display: none; } }
      .yyc-topbar .yyc-brand { padding: 0; }
      .yyc-topbar-actions { display: flex; align-items: center; gap: 8px; }
      .yyc-topbar-actions .yyc-lang { width: 84px; }
      .yyc-content { flex: 1; padding: 26px 28px; max-width: 1360px; width: 100%; margin: 0 auto; }
      .yyc-fade { animation: yycFadeUp .3s ease-out; } /* replays whenever a hidden panel is shown again (display none → block) */
      @media (min-width: 900px) { .yyc-content { padding: 20px 28px; } }
      @media (max-width: 899px) { .yyc-content { padding: 12px 12px 90px; } }
      @keyframes yycFadeUp { from { transform: translateY(8px); } to { transform: translateY(0); } }
      @keyframes yycPopIn { from { transform: scale(.97); } to { transform: scale(1); } }
      @keyframes yycFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes yycSpin { to { transform: rotate(360deg); } }
      @keyframes yycToastIn { from { opacity: 0; transform: translateY(12px) scale(.97); } to { opacity: 1; transform: none; } }
      @keyframes yycToastOut { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-10px) scale(.97); } }
      @keyframes yycDot { 0%, 80%, 100% { opacity: .3; transform: scale(.8); } 40% { opacity: 1; transform: scale(1); } }
      .yyc-botnav { display: flex; position: fixed; left: 0; right: 0; bottom: 0; background: var(--glass); backdrop-filter: blur(12px); border-top: 1px solid ${P.line}; padding: 6px 4px calc(8px + env(safe-area-inset-bottom)); z-index: 40; }
      @media (min-width: 900px) { .yyc-botnav { display: none; } }
      .yyc-botnav-item { flex: 1; min-width: 0; min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 6px 2px; background: transparent; border: none; border-radius: 10px; cursor: pointer; font-family: inherit; font-size: 11.5px; font-weight: 650; line-height: 1.15; text-align: center; color: ${P.sub}; }
      .yyc-nav-badge { margin-left: auto; min-width: 22px; padding: 2px 7px; border-radius: 999px; background: ${P.brandFill}; color: var(--on-brand); font-size: 12px; font-weight: 800; line-height: 1.3; text-align: center; }
      .yyc-botnav-item { position: relative; }
      .yyc-botnav-item .yyc-nav-badge { position: absolute; top: 2px; right: 18%; margin: 0; min-width: 20px; padding: 1px 6px; }
      .yyc-botnav-item span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .yyc-botnav-item.is-active { color: ${P.brandText}; background: ${P.brandSoft}; }
      .yyc-section-head { display: flex; align-items: center; justify-content: space-between; gap: 14px 20px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid ${P.line}; }
      .yyc-section-head > div:first-child { min-width: 0; flex: 1 1 320px; }
      .yyc-section-title { margin: 0; font-size: clamp(1.3rem, 1.1rem + .7vw, 1.65rem); font-weight: 800; letter-spacing: -0.02em; line-height: 1.2; color: ${P.title}; text-wrap: balance; overflow-wrap: anywhere; }
      .yyc-section-sub { color: ${P.sub}; font-size: 13.5px; margin-top: 3px; line-height: 1.5; max-width: min(100%, 90ch); }
      .yyc-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 20px; }
      .yyc-stat { position: relative; background: ${P.card}; border: 1px solid ${P.line}; border-radius: 18px; padding: 16px 18px; box-shadow: ${P.s1}; overflow: hidden; }
      .yyc-stat::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: ${P.brand}; }
      .yyc-stat.is-gold::before { background: ${P.brandDeep}; }
      .yyc-stat.is-coverage::before { background: ${P.brandFill}; }
      .yyc-stat-inner { display: flex; align-items: center; gap: 12px; min-height: 44px; }
      .yyc-stat.is-clickable { cursor: pointer; transition: box-shadow .15s, transform .15s; }
      .yyc-stat.is-clickable:hover, .yyc-stat.is-clickable:focus-visible { box-shadow: ${P.s2}; transform: translateY(-1px); outline: none; }
      .yyc-stat-icon { width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .yyc-stat-icon.is-red { background: ${P.brandSoft}; color: ${P.brandText}; }
      .yyc-stat-icon.is-gold { background: ${P.brandSoft}; color: ${P.brandDeepText}; }
      .yyc-stat-icon.is-coverage { background: ${P.brandSoft}; color: ${P.brandText}; }
      .yyc-stat-label { font-size: 11.5px; color: ${P.sub}; font-weight: 650; letter-spacing: .00em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .yyc-stat-col { flex: 1 0 auto; }
      /* Users screen: the tabs, the Activity table and the Create account pop-up */
      .yyc-tabs { display: flex; gap: 4px; border-bottom: 1px solid ${P.line}; margin: 0 0 16px; overflow-x: auto; scrollbar-width: none; }
      .yyc-tab { display: inline-flex; align-items: center; gap: 8px; padding: 10px 14px; border: 0; border-bottom: 3px solid transparent; margin-bottom: -1px; background: none; color: ${P.sub}; font: inherit; font-size: 14px; font-weight: 650; cursor: pointer; white-space: nowrap; border-radius: 8px 8px 0 0; }
      .yyc-tab:hover { color: ${P.ink}; background: ${P.wash}; }
      .yyc-tab.is-on { color: ${P.brandText}; border-bottom-color: ${P.brand}; }
      .yyc-tab-count { min-width: 22px; padding: 1px 7px; border-radius: 999px; background: ${P.wash}; color: ${P.sub}; font-size: 11.5px; font-weight: 700; text-align: center; font-variant-numeric: tabular-nums; }
      .yyc-tab.is-on .yyc-tab-count { background: ${P.brandSoft}; color: ${P.brandText}; }
      .yyc-tab-count.is-alert { background: ${P.goldSoft}; color: ${P.goldText}; }

      /* Users > Activity: the People look. The tiles, search and chips are the .yyc-ppl-* ones; this is the table: a header band of sort buttons, then one row per entry.
         Person, Action and When have FIXED widths (the Action tag is the same size in every row); Details takes the rest and wraps. The root is a size container, so the
         rows turn into cards by the room the table really has. */
      .yyc-audit-root { container-type: inline-size; margin-bottom: 16px; }
      .yyc-audit-card { background: ${P.card}; border: 1px solid ${P.line}; border-radius: 14px; box-shadow: ${P.s1}; }
      .yyc-audit-empty { background: ${P.card}; border: 1px dashed ${P.lineDark}; border-radius: 12px; padding: 28px 18px; text-align: center; color: ${P.sub}; font-size: 13.5px; margin: 8px 0; }
      .yyc-ppl-tile.is-info { cursor: default; } .yyc-ppl-tile.is-info:hover { border-color: ${P.line}; }
      .yyc-pillsel { position: relative; display: inline-flex; align-items: center; max-width: 100%; }
      .yyc-pillsel select { appearance: none; -webkit-appearance: none; height: 38px; border: 1px solid ${P.lineDark}; border-radius: 999px; background: ${P.card}; color: ${P.ink}; font: inherit; font-size: 13px; font-weight: 650; padding: 0 34px 0 14px; cursor: pointer; max-width: 100%; }
      .yyc-pillsel select:focus-visible { outline: none; border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-pillsel svg { position: absolute; right: 12px; opacity: .7; pointer-events: none; }
      .yyc-pillsel.is-sort { display: none; }
      .yyc-audit-field { display: flex; flex-direction: column; gap: 3px; font-size: 11.5px; font-weight: 650; color: ${P.sub}; }
      .yyc-audit-field .yyc-input { width: auto; min-width: 140px; padding: 8px 10px; }
      .yyc-audit-clear { height: 38px; padding: 0 14px; font-size: 13px; border-radius: 999px; }
      .yyc-audit-wrap { overflow: auto; max-height: 68vh; border-radius: 14px 14px 0 0; }
      .yyc-audit { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 13.5px; line-height: 1.45; }
      .yyc-audit th { position: sticky; top: 0; z-index: 1; text-align: left; padding: 0 12px; height: 40px; background: ${P.wash}; white-space: nowrap; }
      .yyc-audit th:first-child, .yyc-audit td:first-child { padding-left: 18px; } .yyc-audit th:last-child, .yyc-audit td:last-child { padding-right: 18px; }
      .yyc-audit-sort { display: flex; align-items: center; gap: 6px; padding: 0; height: 40px; border: 0; background: none; color: ${P.faint}; font: inherit; font-size: 11.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; cursor: pointer; text-align: left; }
      .yyc-audit-sort:hover { color: ${P.ink}; } .yyc-audit-sort:focus-visible { outline: none; box-shadow: ${P.focus}; border-radius: 6px; }
      .yyc-audit-arrow { font-size: 10px; opacity: .6; }
      .yyc-audit th[aria-sort="ascending"] .yyc-audit-sort, .yyc-audit th[aria-sort="descending"] .yyc-audit-sort { color: ${P.brandText}; }
      .yyc-audit th[aria-sort="ascending"] .yyc-audit-arrow, .yyc-audit th[aria-sort="descending"] .yyc-audit-arrow { opacity: 1; }
      .yyc-audit td { padding: 10px 12px; height: 58px; border-top: 1px solid ${P.line}; vertical-align: middle; overflow-wrap: anywhere; }
      .yyc-audit tbody tr:hover td { background: rgba(var(--brand-rgb), .05); }
      .yyc-audit-person { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .yyc-audit-who { font-weight: 650; font-size: 14px; line-height: 1.3; min-width: 0; }
      .yyc-audit-who small { display: block; font-weight: 500; color: ${P.sub}; font-size: 12px; overflow-wrap: anywhere; }
      .yyc-audit-when { font-size: 12.5px; color: ${P.sub}; line-height: 1.35; }
      .yyc-audit-when b { display: block; font-weight: 650; color: ${P.ink}; font-size: 13px; }
      .yyc-audit-badge { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 32px; padding: 6px 11px; border: 1px solid ${P.lineDark}; border-radius: 8px; background: ${P.card}; color: ${P.ink}; font-size: 13px; font-weight: 650; line-height: 1.25; }
      .yyc-audit-badge svg { align-self: flex-start; margin-top: 1px; flex: none; color: ${P.faint}; }
      .yyc-audit-badge.is-good svg { color: ${P.green}; } .yyc-audit-badge.is-danger svg { color: ${P.red}; }
      .yyc-audit-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; padding: 10px 18px; border-top: 1px solid ${P.line}; font-size: 12.5px; color: ${P.sub}; }
      .yyc-audit-rows { display: inline-flex; align-items: center; gap: 8px; }
      .yyc-audit-rows .yyc-input { width: auto; padding: 5px 8px; }
      .yyc-audit-pager { display: inline-flex; align-items: center; gap: 10px; }
      .yyc-audit-pager .yyc-btn-secondary { height: 30px; padding: 0 13px; font-size: 12.5px; border-radius: 999px; }
      .yyc-audit-note { font-size: 12px; padding: 0 18px 12px; }

      .yyc-create { width: 520px; max-width: 100%; padding: 24px; }
      .yyc-create-title { margin: 0 0 4px; font-size: 18px; font-weight: 800; color: ${P.title}; }
      .yyc-create-sub { margin: 0 0 16px; font-size: 13.5px; line-height: 1.5; color: ${P.sub}; }
      .yyc-create-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; font-size: 13px; font-weight: 650; color: ${P.ink}; }
      .yyc-create-field i { color: ${P.redText}; font-style: normal; }
      .yyc-create-field em { font-style: normal; font-weight: 500; color: ${P.faint}; }
      .yyc-create-field small { font-size: 12px; font-weight: 500; color: ${P.faint}; }
      .yyc-create-group { border: 0; padding: 0; margin: 0 0 14px; min-width: 0; }
      .yyc-create-group legend { padding: 0; margin-bottom: 6px; font-size: 13px; font-weight: 650; color: ${P.ink}; }
      .yyc-opt-group { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .yyc-opt { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid ${P.lineDark}; border-radius: 10px; background: ${P.card}; cursor: pointer; }
      .yyc-opt input { margin-top: 3px; accent-color: ${P.brand}; flex-shrink: 0; }
      .yyc-opt b { display: block; font-size: 13.5px; color: ${P.ink}; }
      .yyc-opt small { display: block; font-size: 12px; line-height: 1.4; color: ${P.sub}; margin-top: 2px; }
      .yyc-opt.is-on { border-color: ${P.brand}; background: ${P.brandSoft}; }
      .yyc-opt:focus-within { box-shadow: ${P.focus}; }
      .yyc-create-note { margin: 0 0 16px; font-size: 12.5px; line-height: 1.5; color: ${P.sub}; }
      .yyc-create-actions { display: flex; gap: 8px; justify-content: flex-end; }
      @media (max-width: 640px) {
        .yyc-opt-group { grid-template-columns: 1fr; }
        .yyc-create { padding: 18px; }
        .yyc-create-actions .yyc-btn-primary, .yyc-create-actions .yyc-btn-secondary { flex: 1; justify-content: center; }
      }
      .yyc-stat-num { font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1; margin-top: 3px; white-space: nowrap; } /* a figure like 378/379 never breaks across lines */
      .yyc-toolbar { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
      .yyc-search { position: relative; flex: 1; min-width: 220px; max-width: 380px; }
      .yyc-search input { padding-left: 38px !important; }
      .yyc-search-icon { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); color: ${P.faint}; pointer-events: none; }
      .yyc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
      .yyc-doc, .yyc-skel-card { background: ${P.card}; border: 1px solid ${P.line}; border-radius: 14px; padding: 18px; cursor: pointer; box-shadow: ${P.s1}; display: flex; flex-direction: column; gap: 12px; transition: box-shadow .2s, transform .2s, border-color .2s; }
      .yyc-doc-open { display: block; width: 100%; background: none; border: 0; padding: 0; margin: 0; color: inherit; text-align: left; cursor: pointer; font-family: inherit; border-radius: 6px; }
      .yyc-doc-open:focus-visible { outline: 3px solid var(--ring); outline-offset: 3px; }
      .yyc-lever-record-hit { display: flex; flex-direction: column; gap: 9px; outline: none; border-radius: 8px; }
      .yyc-lever-record-hit:focus-visible { outline: 3px solid var(--ring); outline-offset: 4px; }
      .yyc-doc:hover { box-shadow: ${P.s3}; transform: translateY(-2px); border-color: ${P.lineDark}; }
      .yyc-doc:focus-visible { outline: none; box-shadow: ${P.focus}; border-color: ${P.brandText}; }
      .yyc-doc:focus-within .yyc-doc-actions { opacity: 1; }
      .yyc-doc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .yyc-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; font-size: 12px; font-weight: 700; border-radius: 999px; text-wrap: nowrap; }
      .yyc-doc-title { font-size: 16px; font-weight: 750; line-height: 1.35; color: ${P.ink}; }
      .yyc-doc-sig { font-size: 13.5px; color: ${P.sub}; line-height: 1.55; }
      .yyc-doc-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 10px; border-top: 1px solid ${P.line}; }
      .yyc-lever-pill {
        display: inline-block;
        padding: 3px 10px;
        font-size: 11px;
        font-weight: 700;
        border-radius: 999px;
        background: ${P.brandSoft};
        color: ${P.brandText};
        border: 1px solid rgba(var(--brand-rgb),0.3);
        max-width: 100%;
        white-space: normal;
        overflow-wrap: anywhere;
        word-break: break-word;
        line-height: 1.35;
        text-align: center;
        vertical-align: middle;
      }
      .yyc-lever-record-head .yyc-lever-pill,
      .yyc-lever-picker-item .yyc-lever-pill {
        flex: 0 1 auto;
        min-width: 0;
      }
      .yyc-lever-pill.is-empty { background: transparent; color: ${P.faint}; border: 1px dashed ${P.lineDark}; }
      .yyc-doc-actions { display: flex; gap: 6px; opacity: 0; transition: opacity .15s; }
      .yyc-doc:hover .yyc-doc-actions { opacity: 1; }
      .yyc-lever-group-head .yyc-doc-actions { opacity: 1; }
      @media (max-width: 899px) { .yyc-doc-actions { opacity: 1; } }
      .yyc-icon-btn { width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border-radius: 7px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; cursor: pointer; }
      .yyc-icon-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-icon-btn.is-danger { border-color: rgba(var(--danger-rgb), 0.4); color: ${P.redText}; }
      .yyc-icon-btn.is-danger:hover { background: ${P.redSoft}; border-color: ${P.redText}; }
      .yyc-empty { background: ${P.card}; border: 1px dashed ${P.lineDark}; border-radius: 14px; padding: 56px 32px; text-align: center; color: ${P.sub}; font-size: 13.5px; line-height: 1.6; }
      .yyc-empty-icon { width: 52px; height: 52px; border-radius: 14px; background: ${P.wash}; color: ${P.faint}; display: flex; align-items: center; justify-content: center; margin: 0 auto 14px; }
      .yyc-chip-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .yyc-chip-row-label { font-size: 11px; font-weight: 700; color: ${P.faint}; text-transform: uppercase; letter-spacing: .06em; margin-right: 4px; }
      .yyc-lever-chip { display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; font-size: 12px; font-weight: 650; border-radius: 999px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; cursor: pointer; font-family: inherit; transition: all .15s; }
      .yyc-lever-chip:hover:not(:disabled) { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-lever-chip.is-active { background: ${P.brandSoft}; border-color: ${P.brandText}; color: ${P.brandText}; }
      .yyc-lever-chip.is-active:hover:not(:disabled) { background: ${P.brandSoft}; border-color: ${P.brandText}; color: ${P.brandText}; } /* a tap leaves the hover style stuck on a phone: the selected look must win over it */
      .yyc-lever-chip:disabled { opacity: 0.4; cursor: default; }
      .yyc-lever-chip.is-empty { color: ${P.faint}; border-style: dashed; } /* no records: muted but still readable (fading with opacity failed the contrast check) */
      .yyc-lever-chip-count { font-size: 10.5px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: ${P.wash}; color: ${P.sub}; }
      .yyc-lever-chip.is-active .yyc-lever-chip-count { background: ${P.brandFill}; color: var(--on-brand); }
      .yyc-filter-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
      .yyc-filter-select { display: inline-flex; align-items: center; gap: 6px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.ink}; padding: 8px 12px; border-radius: 9px; font-size: 12.5px; font-family: inherit; font-weight: 600; cursor: pointer; min-width: 150px; }
      .yyc-filter-select:focus { outline: none; border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-lever-group { margin-bottom: 24px; }
      .yyc-lever-group-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid ${P.line}; }
      .yyc-lever-group-title { font-size: 14px; font-weight: 750; color: ${P.ink}; }
      .yyc-lever-group-count { font-size: 11.5px; color: ${P.faint}; font-weight: 650; }
      .yyc-lever-record { background: ${P.card}; border: 1px solid ${P.line}; border-radius: 12px; padding: 16px 18px; cursor: pointer; box-shadow: ${P.s1}; transition: box-shadow .2s, border-color .2s, transform .15s; display: flex; flex-direction: column; gap: 9px; outline: none; }
      .yyc-lever-record:hover { box-shadow: ${P.s2}; border-color: ${P.brand}; transform: translateY(-1px); }
      .yyc-lever-record:focus-visible { box-shadow: ${P.focus}; border-color: ${P.brandText}; }
      .yyc-lever-record-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .yyc-lever-record-doc { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 650; color: ${P.sub}; }
      .yyc-lever-record-claim { font-size: 13.5px; line-height: 1.6; color: ${P.ink}; }
      .yyc-lever-record-quote { font-size: 12.5px; color: ${P.sub}; font-style: italic; line-height: 1.55; padding: 8px 12px; background: ${P.wash}; border-radius: 8px; border-left: 3px solid ${P.lineDark}; }
      .yyc-lever-record-meta { font-size: 11px; color: ${P.faint}; font-weight: 600; }
      .yyc-lever-record-hint { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: ${P.faint}; font-weight: 650; }
      .yyc-lever-record-chevron { transition: transform .15s, color .15s; }
      .yyc-lever-record:hover .yyc-lever-record-chevron { transform: translateX(2px); color: ${P.brandText}; }
      .yyc-lever-records-stack { display: grid; gap: 10px; }
      .yyc-lever-picker-list { display: grid; gap: 6px; margin-top: 4px; }
      .yyc-lever-picker-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 9px; border: 1px solid ${P.line}; background: ${P.card}; cursor: pointer; font-family: inherit; transition: all .15s; text-align: left; }
      .yyc-lever-picker-item:hover:not(:disabled) { border-color: ${P.brand}; background: ${P.brandSoft}; transform: translateX(2px); }
      .yyc-lever-picker-item.is-active { border-color: ${P.brandText}; background: ${P.brandSoft}; }
      .yyc-lever-picker-item:disabled { opacity: .4; cursor: not-allowed; }
      .yyc-lever-picker-count { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: ${P.wash}; color: ${P.sub}; }
      .yyc-lever-picker-item.is-active .yyc-lever-picker-count { background: ${P.brandFill}; color: var(--on-brand); }
      .yyc-lever-picker-foot { display: flex; gap: 8px; justify-content: space-between; margin-top: 16px; padding-top: 14px; border-top: 1px solid ${P.line}; }
      .yyc-chat-wrap { background: ${P.card}; border: 1px solid ${P.line}; border-radius: 16px; box-shadow: ${P.s1}; display: flex; flex-direction: column; height: calc(100vh - 112px); height: calc(100dvh - 112px); min-height: 440px; overflow: hidden; } /* fills the screen: about 79px of page above it and 20px below, so about 33px of air under it */
      @media (max-width: 899px) { .yyc-chat-wrap { height: auto; min-height: 500px; max-height: none; } }
      .yyc-chat-scroll { flex: 1; overflow-y: auto; padding: 22px; display: flex; flex-direction: column; gap: 18px; scroll-behavior: smooth; }
      .yyc-msg-row { display: flex; gap: 10px; align-items: flex-start; }
      .yyc-msg-row.is-user { justify-content: flex-end; }
      /* a long chat stays smooth: the browser does not lay out or paint the messages that are off the screen (the newest one is always drawn) */
      .yyc-msg-row:not(:last-child) { content-visibility: auto; contain-intrinsic-size: auto 260px; }
      .yyc-avatar { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10.5px; font-weight: 800; flex-shrink: 0; }
      /* the answer's avatar is the site's own mark (blue tile, book and spark); the person's is a soft blue disc with a thin blue ring */
      .yyc-avatar.is-ai { background: none; padding: 0; border-radius: 10px; box-shadow: 0 3px 8px -2px rgba(var(--brand-rgb), 0.55); }
      .yyc-avatar.is-ai svg { display: block; border-radius: 10px; }
      .yyc-avatar.is-ai.is-refused { box-shadow: none; opacity: 0.55; filter: grayscale(1); }
      .yyc-avatar.is-user { background: ${P.brandSoft}; color: ${P.brandText}; box-shadow: inset 0 0 0 1.5px rgba(var(--brand-rgb), 0.6); }
      .yyc-bubble { padding: 12px 16px; font-size: 14px; line-height: 1.6; max-width: 100%; border-radius: 14px; white-space: pre-wrap; word-break: break-word; text-align: left; }
      .yyc-bubble.is-ai { white-space: normal; }
      .yyc-md > :first-child { margin-top: 0; }
      .yyc-md > :last-child { margin-bottom: 0; }
      .yyc-md p { margin: 0 0 8px; }
      .yyc-md ul, .yyc-md ol { margin: 4px 0 8px; padding-left: 22px; }
      .yyc-md li { margin-bottom: 4px; }
      .yyc-md-h { font-weight: 750; margin: 10px 0 4px; }
      .yyc-bubble.is-user { background: var(--bubble-user); color: var(--bubble-user-ink); border: 1px solid var(--bubble-user-line); border-radius: 18px 18px 5px 18px; box-shadow: 0 2px 10px -2px rgba(var(--brand-rgb), 0.28); }
      .yyc-bubble.is-ai { background: ${P.card}; color: ${P.ink}; border: 1px solid ${P.line}; border-left: 3px solid ${P.brand}; border-radius: 4px 16px 16px 16px; box-shadow: ${P.s2}; }
      .yyc-bubble.is-refused { background: ${P.wash}; color: ${P.sub}; border: 1px solid ${P.lineDark}; border-left: 3px solid ${P.faint}; font-style: italic; box-shadow: none; }
      .yyc-cites { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 9px; align-items: center; }
      .yyc-ans-note { margin-top: 7px; padding: 7px 10px; border-radius: 8px; background: ${P.goldSoft}; border: 1px solid ${P.gold}; color: ${P.ink}; font-size: 12px; line-height: 1.5; }
      .yyc-why-panel { margin-top: 6px; border: 1px solid ${P.line}; border-left: 3px solid ${P.brand}; border-radius: 10px; background: ${P.card}; padding: 10px 12px; box-shadow: ${P.s1}; animation: yycFadeUp .2s ease-out; }
      .yyc-why-row { padding: 8px 8px; border-radius: 8px; cursor: pointer; transition: background .15s; }
      .yyc-why-row:hover { background: ${P.wash}; }
      .yyc-why-row + .yyc-why-row { border-top: 1px solid ${P.line}; }
      .yyc-why-row-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .yyc-why-doc { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 700; color: ${P.brandDeepText}; min-width: 0; }
      .yyc-why-pct { font-size: 11px; font-weight: 750; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .yyc-why-passage { font-size: 12.5px; color: ${P.ink}; font-style: italic; line-height: 1.55; margin-top: 4px; }
      .yyc-why-bar { height: 4px; border-radius: 999px; background: ${P.wash}; margin-top: 7px; overflow: hidden; }
      .yyc-why-bar > div { height: 100%; border-radius: 999px; transition: width .3s ease-out; }
      .yyc-why-checked { font-size: 11px; color: ${P.faint}; margin-top: 8px; padding: 6px 8px 0; border-top: 1px dashed ${P.line}; line-height: 1.5; }
      .yyc-why-doclink { background: none; border: none; padding: 0; font-family: inherit; font-size: inherit; font-weight: 700; color: ${P.brandDeepText}; text-decoration: underline; cursor: pointer; }
      .yyc-sugg-chip { display: block; width: 100%; max-width: 420px; text-align: left; padding: 10px 14px; margin-top: 8px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.ink}; border-radius: 11px; font-family: inherit; font-size: 13px; font-weight: 550; cursor: pointer; transition: all .15s; box-shadow: ${P.s1}; }
      .yyc-sugg-chip:hover { border-color: ${P.brandText}; color: ${P.brandText}; background: ${P.brandSoft}; transform: translateY(-1px); }
      .yyc-kbar-overlay { position: fixed; inset: 0; background: var(--backdrop); z-index: 70; display: flex; align-items: flex-start; justify-content: center; padding: 12vh 16px 16px; }
      .yyc-kbar { width: 560px; max-width: 100%; background: ${P.card}; border: 1px solid ${P.lineDark}; border-radius: 14px; box-shadow: ${P.s2}; overflow: hidden; animation: yycFadeUp .15s ease-out; }
      .yyc-kbar-inputrow { display: flex; align-items: center; gap: 10px; padding: 13px 16px; border-bottom: 1px solid ${P.line}; }
      .yyc-kbar-input { flex: 1; border: none; outline: none; background: transparent; font-family: inherit; font-size: 14.5px; color: ${P.ink}; }
      .yyc-kbar-kbd { font-size: 10.5px; font-weight: 700; color: ${P.faint}; border: 1px solid ${P.lineDark}; border-radius: 5px; padding: 2px 6px; }
      .yyc-kbar-list { max-height: 340px; overflow-y: auto; padding: 6px; }
      .yyc-kbar-item { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: none; border: none; border-left: 3px solid transparent; border-radius: 8px; padding: 9px 10px; font-family: inherit; font-size: 13.5px; font-weight: 600; color: ${P.ink}; cursor: pointer; }
      .yyc-kbar-item.is-active { background: ${P.wash}; border-left-color: ${P.brandText}; }
      .yyc-kbar-badge { flex-shrink: 0; font-size: 10.5px; font-weight: 750; color: ${P.brandDeepText}; background: ${P.brandSoft}; border-radius: 999px; padding: 2px 9px; }
      .yyc-kbar-sub { color: ${P.faint}; font-weight: 500; font-size: 12.5px; }
      .yyc-kbar-empty { padding: 18px; font-size: 13px; color: ${P.faint}; text-align: center; }
      .yyc-mention-pop { position: absolute; bottom: calc(100% + 8px); left: 0; width: min(420px, 100%); background: ${P.card}; border: 1px solid ${P.lineDark}; border-radius: 12px; box-shadow: ${P.s2}; padding: 6px; z-index: 40; animation: yycFadeUp .12s ease-out; }
      .yyc-tag-row { position: absolute; bottom: calc(100% + 4px); right: 0; display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; max-width: 100%; }
      .yyc-tag-chip { display: inline-flex; align-items: center; gap: 5px; background: ${P.brandSoft}; color: ${P.brandDeepText}; border: 1px solid rgba(var(--brand-rgb),0.45); border-radius: 999px; padding: 3px 10px; font-size: 11.5px; font-weight: 700; }
      .yyc-tag-chip button { background: none; border: none; color: ${P.brandDeepText}; font-size: 13px; line-height: 1; cursor: pointer; padding: 0; }
      .yyc-carried-row { flex: 1 1 100%; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; font-size: 11.5px; color: ${P.faint}; }
      .yyc-carried-group { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; max-width: 100%; }
      .yyc-carried-row .yyc-tag-chip { min-height: 32px; padding: 3px 4px 3px 12px; }
      .yyc-carried-row .yyc-tag-chip button { position: relative; width: 24px; height: 24px; flex: none; border-radius: 999px; font-size: 15px; }
      /* on touch screens the area that can be tapped is 44px, without making the tag itself any taller */
      @media (max-width: 899px) { .yyc-carried-row .yyc-tag-chip button::after { content: ""; position: absolute; inset: -10px; } }
      .yyc-cites-label { font-size: 11px; color: ${P.faint}; font-weight: 600; }
      .yyc-cite-btn { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; padding: 5px 11px; border: 1px solid rgba(var(--brand-rgb),0.45); background: ${P.brandSoft}; color: ${P.brandDeepText}; cursor: pointer; border-radius: 999px; font-weight: 650; font-family: inherit; transition: all .15s; }
      .yyc-cite-btn:hover { background: ${P.wash}; border-color: ${P.brandText}; transform: translateY(-1px); }
      .yyc-typing { width: min(430px, 100%); min-width: 0; padding: 10px 16px 11px 12px; background: ${P.card}; border: 1px solid ${P.line}; border-radius: 4px 16px 16px 16px; box-shadow: ${P.s2}; position: relative; overflow: hidden; }
      .yyc-typing::before { content: ""; position: absolute; left: 0; top: 0; height: 2px; width: 40%; background: linear-gradient(90deg, transparent, ${P.brand}, ${P.brandDeep}, transparent); animation: yycSweep 1.8s linear infinite; }
      @keyframes yycSweep { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
      .yyc-think-row { display: flex; align-items: center; gap: 12px; }
      .yyc-think-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 5px; }
      .yyc-think-book { flex: none; width: 52px; height: 52px; border-radius: 50%; background: ${P.brandSoft}; color: ${P.brand}; display: grid; place-items: center; font-size: 19px; }
      @keyframes yycFire { 0%, 100% { opacity: .35; } 35% { opacity: 1; } }
      .yyc-think-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 11.5px; }
      .yyc-think-bar { display: inline-flex; gap: 4px; }
      .yyc-think-bar i { width: 28px; height: 4px; border-radius: 4px; background: ${P.line}; }
      .yyc-think-bar i.is-done { background: ${P.brand}; }
      .yyc-think-bar i.is-now { background: ${P.brand}; animation: yycFire .9s ease-in-out infinite; }
      .yyc-think-draft { display: flex; flex-direction: column; gap: 6px; margin: 9px 0 1px 64px; }
      .yyc-think-draft b { display: block; height: 7px; border-radius: 6px; background: linear-gradient(90deg, ${P.wash} 25%, ${P.lineDark} 45%, ${P.wash} 65%); background-size: 300% 100%; transform-origin: 0 50%; animation: yycGrow .7s ease both, yycShine 1.3s linear infinite; }
      .yyc-think-draft b:nth-child(2) { width: 86%; animation-delay: .45s, 0s; }
      .yyc-think-draft b:nth-child(3) { width: 58%; animation-delay: .9s, 0s; }
      @keyframes yycGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
      @keyframes yycShine { from { background-position: 100% 0; } to { background-position: -50% 0; } }
      .yyc-chat-input-wrap { border-top: 1px solid ${P.line}; padding: 14px 16px; background: ${P.card}; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
      .yyc-chat-input-wrap > .yyc-tag-row { flex: 1 1 100%; }
      .yyc-chat-input { flex: 1 1 0; min-width: 0; }
      .yyc-send { flex: 0 0 auto; white-space: nowrap; }
      /* "Search online": the switch above the question box, the online research under an answer, and the "generated by AI" line */
      .yyc-web-row { flex: 1 1 100%; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      /* the AI model chip and panel (admins only), top right of Ask the Brain */
      .yyc-chat-head-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
      .yyc-mp { position: relative; }
      .yyc-mp-chip { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; max-width: 100%; padding: 6px 12px; border-radius: 999px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.ink}; font-family: inherit; font-size: 13px; font-weight: 650; cursor: pointer; }
      .yyc-mp-chip:hover { border-color: ${P.brandText}; }
      .yyc-mp-chip-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .yyc-mp-chip-k { color: ${P.sub}; font-weight: 600; }
      .yyc-mp-panel { position: absolute; right: 0; top: calc(100% + 8px); z-index: 45; width: 380px; max-width: calc(100vw - 24px); box-sizing: border-box; padding: 18px 18px 16px; border-radius: 14px; background: ${P.card}; border: 1px solid ${P.lineDark}; box-shadow: ${P.s3}; text-align: left; }
      .yyc-mp-title { font-size: 15px; font-weight: 800; color: ${P.title}; }
      .yyc-mp-note { margin: 6px 0 12px; font-size: 12.5px; line-height: 1.5; color: ${P.sub}; }
      .yyc-mp-label { display: block; margin: 12px 0 5px; font-size: 12.5px; font-weight: 700; color: ${P.ink}; }
      .yyc-mp-opt { margin: -2px 0 6px; font-size: 12px; line-height: 1.45; color: ${P.sub}; }
      .yyc-mp .yyc-input { width: 100%; min-height: 40px; }
      .yyc-mp-line { min-height: 22px; margin-top: 6px; font-size: 12.5px; }
      .yyc-mp-res { display: inline-flex; align-items: center; gap: 6px; font-weight: 650; }
      .yyc-mp-res.is-ok { color: ${P.greenText}; }
      .yyc-mp-res.is-bad { color: ${P.redText}; }
      .yyc-mp-problem { margin-top: 10px; font-size: 12.5px; font-weight: 650; color: ${P.redText}; line-height: 1.45; }
      .yyc-mp-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 14px; }
      @media (max-width: 400px) { .yyc-mp-actions { flex-direction: column-reverse; } .yyc-mp-actions > button { width: 100%; justify-content: center; } }
      .yyc-mp-confirm { margin-top: 12px; padding: 12px 14px; border-radius: 10px; background: ${P.wash}; border: 1px solid ${P.line}; }
      .yyc-mp-ask { font-size: 13px; line-height: 1.5; color: ${P.ink}; }
      @media (max-width: 899px) { .yyc-chat-head-tools { width: 100%; justify-content: flex-start; } .yyc-mp-panel { left: 0; right: auto; } .yyc-mp-chip { min-height: 44px; } .yyc-mp .yyc-input { min-height: 44px; } }
      .yyc-web-switch { position: relative; display: inline-flex; align-items: center; gap: 9px; min-height: 36px; padding: 0 2px; cursor: pointer; font-size: 13px; font-weight: 650; color: ${P.ink}; user-select: none; }
      .yyc-web-switch input[type="checkbox"] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; } /* covers the whole switch, so the tap area is the full height (the phone rule that sizes checkboxes is outranked) */
      .yyc-web-track { position: relative; flex-shrink: 0; width: 40px; height: 22px; border-radius: 999px; background: ${P.faint}; transition: background .2s; }
      .yyc-web-track::before { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.35); transition: transform .2s; }
      .yyc-web-switch input:checked ~ .yyc-web-track { background: ${P.brand}; }
      .yyc-web-switch input:checked ~ .yyc-web-track::before { transform: translateX(18px); }
      .yyc-web-switch input:focus-visible ~ .yyc-web-track { box-shadow: ${P.focus}; }
      .yyc-web-switch.is-disabled, .yyc-web-switch.is-disabled input { cursor: not-allowed; }
      .yyc-web-switch.is-disabled .yyc-web-track { opacity: .5; }
      .yyc-web-switch.is-disabled .yyc-web-text { color: ${P.sub}; }
      .yyc-web-hint { font-size: 12px; color: ${P.sub}; line-height: 1.4; }
      .yyc-typing-note { color: ${P.sub}; }
      .yyc-think-live { min-width: 0; font-size: 13.5px; font-weight: 650; line-height: 1.4; color: ${P.ink}; }
      .yyc-think-line { display: inline-block; animation: yycThink .3s ease both; }
      @keyframes yycThink { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      @media (prefers-reduced-motion: reduce) { .yyc-think-line, .yyc-typing::before, .yyc-think-bar i, .yyc-think-draft b { animation: none !important; } }
      .yyc-think { margin-top: 8px; font-size: 12.5px; color: ${P.sub}; }
      .yyc-think > summary { display: inline-flex; align-items: center; gap: 8px; min-height: 32px; padding: 0 12px; border: 1px solid ${P.line}; border-radius: 999px; background: ${P.card}; cursor: pointer; font-weight: 600; list-style: none; }
      .yyc-think > summary::-webkit-details-marker { display: none; }
      .yyc-think > summary::after { content: "▸"; font-size: 11px; transition: transform .15s; }
      .yyc-think[open] > summary::after { transform: rotate(90deg); }
      .yyc-think ol { margin: 8px 0 0; padding: 10px 14px; list-style: none; border: 1px solid ${P.line}; border-radius: 12px; background: ${P.card}; display: flex; flex-direction: column; gap: 10px; }
      .yyc-think-head { display: flex; justify-content: space-between; gap: 12px; color: ${P.ink}; }
      .yyc-think-time { font-variant-numeric: tabular-nums; font-weight: 500; color: ${P.faint}; }
      .yyc-think-model { margin-top: 8px; padding-top: 8px; border-top: 1px solid ${P.line}; font-size: 12px; color: ${P.sub}; line-height: 1.5; }
      .yyc-think-detail { margin-top: 2px; line-height: 1.5; overflow-wrap: anywhere; }
      .yyc-turn-btn { margin-top: 4px; min-height: 28px; padding: 2px 8px; border: 0; border-radius: 8px; background: none; color: ${P.sub}; font-family: inherit; font-size: 12px; font-weight: 600; text-decoration: underline; cursor: pointer; }
      .yyc-turn-btn:hover { color: ${P.brandText}; }
      .yyc-turn-side, .yyc-turn-under { align-items: center; justify-content: center; width: 34px; height: 34px; padding: 0; border-radius: 50%; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; cursor: pointer; flex-shrink: 0; }
      .yyc-turn-side { display: inline-flex; align-self: center; }
      .yyc-turn-under { display: none; margin-top: 4px; }
      .yyc-turn-side:hover, .yyc-turn-under:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      @media (max-width: 899px) { .yyc-turn-btn { min-height: 44px; min-width: 44px; } .yyc-turn-side { display: none; } .yyc-turn-under { display: inline-flex; width: 44px; height: 44px; } }
      /* case study window: each lever tag on its own line, then the text, at every width */
      .yyc-rec-stack { flex-wrap: wrap; row-gap: 8px; }
      .yyc-rec-stack .yyc-rec-pill { order: 1; max-width: 100%; white-space: normal !important; }
      .yyc-rec-stack .yyc-rec-actions { order: 2; margin-left: auto; }
      .yyc-rec-stack .yyc-rec-main { order: 3; flex: 1 1 100% !important; }
      .yyc-msg-sep { width: 1px; height: 20px; background: ${P.lineDark}; margin: 0 4px; }
      .yyc-regen { border-color: transparent; background: transparent; }
      .yyc-regen:hover { background: ${P.wash}; border-color: transparent; }
      @media (max-width: 640px) { .yyc-msg-sep, .yyc-regen-label { display: none; } .yyc-msg-actions .yyc-chip-btn.yyc-regen { width: 44px; height: 44px; min-width: 44px; padding: 0; border-radius: 50%; border-color: ${P.lineDark}; background: ${P.card}; } }
      .yyc-stop-icon { width: 14px; height: 14px; border-radius: 3px; background: currentColor; }
      .yyc-draft-row { scroll-margin-bottom: calc(140px + env(safe-area-inset-bottom)); } /* clear of the phone menu and "Stop" when the page follows the words */
      /* on a phone the page scrolls as the answer grows, so "Stop" floats above the bottom menu to stay within reach */
      @media (max-width: 899px) { .yyc-btn-primary.yyc-send.yyc-stop { position: fixed; right: 14px; bottom: calc(78px + env(safe-area-inset-bottom)); z-index: 40; box-shadow: ${P.s2}; } }
      .yyc-draft-note { margin-top: 7px; font-size: 11.5px; line-height: 1.45; color: ${P.sub}; }
      .yyc-followups { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
      .yyc-followups-label { width: 100%; font-size: 11px; font-weight: 700; color: ${P.sub}; text-transform: uppercase; letter-spacing: .06em; }
      .yyc-followup { min-height: 36px; padding: 7px 14px; border: 1px solid ${P.lineDark}; border-radius: 999px; background: ${P.card}; color: ${P.ink}; font-family: inherit; font-size: 12.5px; font-weight: 550; line-height: 1.4; text-align: left; cursor: pointer; transition: border-color .15s, color .15s, background .15s; }
      .yyc-followup:hover { border-color: ${P.brandText}; color: ${P.brandText}; background: ${P.brandSoft}; }
      @media (max-width: 640px) { .yyc-followup { width: 100%; min-height: 44px; border-radius: 12px; } }
      .yyc-ai-note { margin-top: 8px; font-size: 11.5px; font-style: italic; line-height: 1.45; color: ${P.sub}; }
      .yyc-web { margin-top: 10px; padding: 12px 14px; border: 1px solid ${P.line}; border-left: 3px solid ${P.brand}; border-radius: 12px; background: ${P.paper}; font-size: 13.5px; line-height: 1.55; }
      .yyc-web-head { display: flex; align-items: center; gap: 8px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: ${P.sub}; }
      .yyc-web-badge { margin-left: auto; padding: 2px 8px; border-radius: 999px; background: ${P.brandSoft}; color: ${P.brandText}; font-size: 11px; font-weight: 650; letter-spacing: 0; text-transform: none; }
      .yyc-web-notes { margin-top: 8px; padding: 8px 10px; border: 1px solid ${P.gold}; border-radius: 8px; background: ${P.goldSoft}; color: ${P.ink}; font-size: 12.5px; line-height: 1.5; }
      .yyc-web-who { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; font-size: 13px; }
      .yyc-web-conf { margin-left: 8px; padding: 1px 7px; border-radius: 999px; background: ${P.wash}; color: ${P.sub}; font-size: 11px; font-weight: 700; }
      .yyc-web-conf.is-medium { background: ${P.goldSoft}; color: ${P.goldText}; }
      .yyc-web-conf.is-low { background: ${P.redSoft}; color: ${P.redText}; }
      .yyc-web-form { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
      .yyc-web-form .yyc-input { flex: 1 1 200px; min-width: 0; }
      .yyc-web-block { margin-top: 10px; }
      .yyc-cause-hint { margin-bottom: 4px; font-size: 12.5px; color: ${P.sub}; }
      .yyc-cause { display: flex; align-items: center; gap: 8px; }
      .yyc-cause label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; min-height: 32px; cursor: pointer; overflow-wrap: anywhere; }
      .yyc-cause input[type="checkbox"] { flex-shrink: 0; width: 18px; height: 18px; accent-color: ${P.brand}; cursor: pointer; }
      .yyc-cause em { margin-left: 4px; font-style: normal; font-size: 11px; font-weight: 700; color: ${P.sub}; }
      .yyc-cause a { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; min-height: 28px; font-size: 11.5px; font-weight: 700; color: ${P.brandText}; }
      .yyc-cause-go { margin-top: 10px; min-height: 40px; }
      @media (max-width: 899px) { .yyc-cause label, .yyc-cause a, .yyc-cause-go { min-height: 44px; } .yyc-cause a { min-width: 44px; } }
      .yyc-web-sub { margin-bottom: 4px; font-size: 11.5px; font-weight: 750; letter-spacing: .04em; text-transform: uppercase; color: ${P.sub}; }
      .yyc-web-n { font-weight: 700; font-variant-numeric: tabular-nums; }
      .yyc-web-domain { color: ${P.sub}; }
      .yyc-wtag { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; margin-left: 3px; padding: 0 4px; border-radius: 6px; background: ${P.brandSoft}; color: ${P.brandText}; font-size: 10.5px; font-weight: 700; line-height: 1; text-decoration: none; vertical-align: 1px; }
      .yyc-stag { position: relative; border: none; font-family: inherit; cursor: pointer; }
      .yyc-stag::after { content: ""; position: absolute; inset: -7px -3px; } /* easier to tap */
      .yyc-cite-n { font-size: 10.5px; font-weight: 800; color: ${P.brandText}; }
      /* preview card of a reference: above the page, header, bottom menu and Stop (40); below pop-ups (55) and messages (70) */
      .yyc-peek { position: fixed; left: 0; top: 0; visibility: hidden; z-index: 50; box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain; padding: 11px 13px; background: ${P.card}; color: ${P.ink}; border: 1px solid ${P.lineDark}; border-radius: 12px; box-shadow: ${P.s3}; text-align: left; overflow-wrap: anywhere; }
      .yyc-peek-title { font-size: 12.5px; font-weight: 750; color: ${P.brandDeepText}; line-height: 1.4; }
      .yyc-peek-section { font-size: 11.5px; color: ${P.sub}; margin-top: 1px; }
      .yyc-peek-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: ${P.sub}; margin-top: 8px; }
      .yyc-peek-text { font-size: 12.5px; line-height: 1.55; margin-top: 3px; }
      .yyc-peek-open { margin-top: 9px; min-height: 32px; padding: 5px 12px; font-family: inherit; font-size: 12px; font-weight: 700; color: ${P.brandDeepText}; background: ${P.brandSoft}; border: 1px solid ${P.lineDark}; border-radius: 8px; cursor: pointer; }
      @media (pointer: coarse) { .yyc-peek-open { min-height: 44px; width: 100%; } }
      .yyc-send .yyc-send-icon { display: none; }
      .yyc-chat-input { flex: 1; border: 1px solid ${P.lineDark}; background: ${P.paper}; padding: 12px 16px; border-radius: 12px; font-size: 13.5px; font-family: inherit; color: ${P.ink}; outline: none; }
      .yyc-chat-input:focus { border-color: ${P.brandText}; background: ${P.card}; box-shadow: ${P.focus}; }
      .yyc-modal-backdrop { position: fixed; inset: 0; background: var(--backdrop); backdrop-filter: blur(4px); z-index: 55; display: flex; align-items: center; justify-content: center; padding: 16px; }
      .yyc-modal {
        background: ${P.paper};
        border-radius: 16px;
        box-shadow: ${P.s3};
        max-width: 100%;
        max-height: 92vh;
        display: flex;
        flex-direction: column;
        overflow: auto;
        animation: yycPopIn .2s ease-out;
      }
      .yyc-modal::-webkit-scrollbar { display: none; }
      .yyc-modal { scrollbar-width: none; -ms-overflow-style: none; }
      .yyc-modal-head { padding: 20px 26px; border-bottom: 2px solid ${P.brand}; background: ${P.card}; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
      /* the main action of a screen, floating at the bottom right: above the page, under pop-ups (55) and messages (70). The space keeps the last row clear of it. */
      .yyc-fab-space { padding-bottom: 72px; }
      .yyc-btn-primary.yyc-fab { position: fixed; right: 24px; bottom: 24px; z-index: 40; min-height: 48px; padding: 12px 20px; box-shadow: ${P.s3}; }
      @media (max-width: 899px) { .yyc-btn-primary.yyc-fab { right: 14px; bottom: calc(78px + env(safe-area-inset-bottom)); } }
      /* Users > People: number tiles, a search with role chips, then one row per person. The Role, Status and Last active cells have FIXED widths, so every
         tag is the same size and the columns line up; only the Person cell gives way (a long email wraps inside it). The list is a size container, so the
         row turns into a card by the room it really has, not by the screen width. */
      .yyc-ppl { container-type: inline-size; }
      .yyc-ppl-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
      .yyc-ppl-tile { text-align: left; font: inherit; cursor: pointer; background: ${P.card}; color: ${P.ink}; border: 1px solid ${P.line}; border-radius: 14px; padding: 12px 16px; box-shadow: ${P.s1}; }
      .yyc-ppl-tile b { display: block; font-size: 1.55rem; line-height: 1.15; color: ${P.title}; font-variant-numeric: tabular-nums; }
      .yyc-ppl-tile span { font-size: 12.5px; color: ${P.sub}; font-weight: 600; }
      .yyc-ppl-tile:hover { border-color: ${P.lineDark}; }
      .yyc-ppl-tile[aria-pressed="true"] { border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-ppl-tile.is-attn { background: ${P.goldSoft}; border-color: ${P.gold}; }
      .yyc-ppl-tile.is-attn b, .yyc-ppl-tile.is-attn span { color: ${P.goldText}; }
      .yyc-ppl-toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
      .yyc-ppl-search { position: relative; flex: 1 1 240px; min-width: 0; }
      .yyc-ppl-search svg { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: ${P.faint}; pointer-events: none; }
      .yyc-ppl-search input { width: 100%; height: 38px; border: 1px solid ${P.lineDark}; border-radius: 999px; background: ${P.card}; padding: 0 14px 0 36px; font: inherit; font-size: 13.5px; color: ${P.ink}; }
      .yyc-ppl-search input:focus { outline: none; border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-ppl-seg { display: inline-flex; border: 1px solid ${P.lineDark}; border-radius: 999px; padding: 3px; gap: 2px; background: ${P.card}; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
      .yyc-ppl-seg button { height: 30px; padding: 0 13px; border: 0; background: none; border-radius: 999px; font: inherit; font-size: 12.5px; font-weight: 700; color: ${P.sub}; cursor: pointer; white-space: nowrap; }
      .yyc-ppl-seg button[aria-pressed="true"] { background: ${P.ink}; color: ${P.card}; }
      .yyc-ppl-seg button i { font-style: normal; opacity: .7; margin-left: 5px; font-weight: 600; }
      .yyc-ppl-row { display: grid; grid-template-columns: minmax(0, 1fr) 136px 200px 104px 40px; align-items: center; gap: 12px; padding: 10px 18px; min-height: 58px; border-top: 1px solid ${P.line}; }
      .yyc-ppl-head { min-height: 40px; border-top: 0; background: ${P.wash}; border-radius: 14px 14px 0 0; padding-top: 0; padding-bottom: 0; font-size: 11.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: ${P.faint}; }
      .yyc-ppl-th { display: flex; align-items: center; gap: 6px; padding: 0; height: 40px; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer; text-align: left; }
      .yyc-ppl-th:hover { color: ${P.ink}; } .yyc-ppl-th:focus-visible { outline: none; box-shadow: ${P.focus}; border-radius: 6px; }
      .yyc-ppl-arrow { font-size: 10px; opacity: .6; }
      .yyc-ppl-th.is-sorted { color: ${P.brandText}; } .yyc-ppl-th.is-sorted .yyc-ppl-arrow { opacity: 1; }
      .yyc-ppl-foot { padding: 10px 18px; border-top: 1px solid ${P.line}; color: ${P.sub}; font-size: 12.5px; }
      .yyc-ppl-who { display: flex; align-items: center; gap: 12px; min-width: 0; }
      .yyc-ppl-email { display: block; margin-top: 1px; font-size: 12.5px; font-weight: 500; color: ${P.sub}; overflow-wrap: anywhere; }
      /* a person's avatar (src/ui/Avatar.jsx): two initials, Inter 600 at 40% of the circle, on one of six colours picked from the email */
      .yyc-av { width: var(--s, 30px); height: var(--s, 30px); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; color: #fff; font-family: inherit; font-weight: 600; letter-spacing: .02em; line-height: 1; font-size: calc(var(--s, 30px) * .4); user-select: none; }
      .yyc-av.is-cjk { font-family: Inter, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif; letter-spacing: 0; font-size: calc(var(--s, 30px) * .46); }
      .yyc-av.is-cjk2 { font-size: calc(var(--s, 30px) * .34); }
      ${AVATAR_TONES.map((c, i) => `.yyc-tone-${i} { background: ${c}; }`).join(" ")}
      .yyc-ppl-seen { font-size: 12.5px; color: ${P.sub}; } .yyc-ppl-seen.is-never { color: ${P.faint}; font-style: italic; }
      .yyc-ppl-c-role, .yyc-ppl-c-status { display: flex; }
      /* Status: a read-only tag. It fills its fixed cell; a long text wraps onto a second line INSIDE it (the tag grows taller, never wider) */
      .yyc-ppl-badge { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 32px; padding: 6px 11px; border: 1px solid ${P.lineDark}; border-radius: 8px; background: ${P.card}; color: ${P.ink}; font-size: 13px; font-weight: 650; line-height: 1.25; }
      .yyc-ppl-badge svg { align-self: flex-start; margin-top: 1px; }
      .yyc-ppl-badge.is-ok svg { color: ${P.green}; } .yyc-ppl-badge.is-warn svg { color: ${P.gold}; } .yyc-ppl-badge.is-off svg { color: ${P.red}; }
      /* Role: a dropdown that looks like a control (chevron); the icon says which role */
      .yyc-ppl-role { position: relative; display: flex; align-items: center; width: 100%; min-height: 32px; border: 1px solid ${P.lineDark}; border-radius: 8px; background: ${P.card}; color: ${P.ink}; font-size: 13px; font-weight: 650; }
      .yyc-ppl-role .yyc-ppl-lead { position: absolute; left: 10px; pointer-events: none; }
      .yyc-ppl-role.is-admin .yyc-ppl-lead { color: ${P.brandText}; } .yyc-ppl-role.is-editor .yyc-ppl-lead { color: ${P.green}; } .yyc-ppl-role.is-viewer .yyc-ppl-lead { color: ${P.faint}; }
      .yyc-ppl-role select { appearance: none; -webkit-appearance: none; border: 0; background: transparent; color: inherit; font: inherit; width: 100%; height: 30px; min-height: 0; padding: 0 28px 0 32px; border-radius: 8px; cursor: pointer; }
      .yyc-ppl-role:focus-within { border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-ppl-role select:focus-visible { outline: none; }
      .yyc-ppl-role.is-fixed { background: ${P.wash}; padding: 0 12px 0 32px; line-height: 1.25; }
      .yyc-ppl-role.is-fixed .yyc-ppl-padlock { margin-left: auto; color: ${P.faint}; }
      .yyc-ppl-role.is-busy { opacity: .6; } /* the change is being written: locked until it is saved */
      .yyc-ppl-role select:disabled { cursor: progress; }
      .yyc-ppl-role .yyc-ppl-caret { position: absolute; right: 9px; pointer-events: none; opacity: .7; }
      .yyc-ppl-menuwrap { position: relative; justify-self: end; }
      .yyc-ppl-more { width: 34px; height: 34px; border-radius: 50%; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; display: grid; place-items: center; cursor: pointer; padding: 0; }
      .yyc-ppl-more:hover, .yyc-ppl-more[aria-expanded="true"] { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-ppl-menu { position: absolute; right: 0; top: 40px; z-index: 20; width: max-content; min-width: 230px; max-width: 92vw; background: ${P.card}; border: 1px solid ${P.line}; border-radius: 12px; box-shadow: ${P.s3}; padding: 6px; }
      .yyc-ppl-menu.is-up { top: auto; bottom: 40px; }
      .yyc-ppl-menu button { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 600; color: ${P.ink}; padding: 0 10px; height: 40px; border-radius: 8px; cursor: pointer; text-align: left; }
      .yyc-ppl-menu button:hover, .yyc-ppl-menu button:focus-visible { background: ${P.wash}; }
      .yyc-ppl-menu button.is-danger { color: ${P.redText}; }
      .yyc-ppl-menu button.is-danger:hover, .yyc-ppl-menu button.is-danger:focus-visible { background: ${P.redSoft}; }
      .yyc-ppl-menu hr { border: 0; border-top: 1px solid ${P.line}; margin: 5px 4px; }
      /* the buttons of this screen: the same height and shape as the role dropdown and the status label beside them */
      .yyc-ppl-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 32px; padding: 0 14px; border-radius: 999px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer; white-space: nowrap; }
      .yyc-ppl-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-ppl-btn.is-primary { background: ${P.brandFill}; border-color: ${P.brandFill}; color: var(--on-brand); }
      .yyc-ppl-btn.is-primary:hover { background: ${P.brandFillHover}; border-color: ${P.brandFillHover}; color: var(--on-brand); }
      .yyc-ppl-btn.is-reject { border-color: ${P.red}; color: ${P.redText}; }
      .yyc-ppl-btn.is-reject:hover { background: ${P.redSoft}; border-color: ${P.red}; color: ${P.redText}; }
      /* Users > Requests: who asked | the role to give | Approve, Reject and (with email invites) the other way to approve */
      .yyc-req-row { display: grid; grid-template-columns: minmax(0, 1fr) 136px auto; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid ${P.line}; }
      .yyc-req-act { display: flex; align-items: center; gap: 8px; justify-content: flex-end; }
      @media (max-width: 899px) { .yyc-ppl-btn { height: 42px; } }
      @container (max-width: 640px) {
        .yyc-req-row { grid-template-columns: 1fr; gap: 10px; }
        .yyc-req-role { justify-self: start; }
        .yyc-req-act { justify-content: stretch; }
        .yyc-req-act .yyc-ppl-btn { flex: 1; height: 42px; }
        .yyc-req-act .yyc-ppl-menuwrap { flex: none; }
      }
      /* narrower than 760px of room for the table: each person becomes a card; Role and Status share the width equally and stay the same height */
      @container (max-width: 760px) {
        .yyc-ppl-tiles { grid-template-columns: 1fr 1fr; gap: 8px; }
        .yyc-ppl-head { display: none; }
        .yyc-ppl-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px; grid-template-areas: "who who act" "role status ." "seen seen seen"; gap: 10px 8px; padding: 12px 14px; }
        .yyc-ppl-who { grid-area: who; } .yyc-ppl-c-role { grid-area: role; } .yyc-ppl-c-status { grid-area: status; } .yyc-ppl-c-seen { grid-area: seen; } .yyc-ppl-menuwrap { grid-area: act; }
        .yyc-ppl-c-role, .yyc-ppl-c-status { align-self: stretch; }
        .yyc-ppl-c-role .yyc-ppl-role, .yyc-ppl-c-status .yyc-ppl-badge { min-height: 36px; }
        .yyc-ppl-c-seen .yyc-ppl-seen::before { content: "Last active "; color: ${P.faint}; font-style: normal; }
      }
      /* Activity and People in a narrow room: the header band is hidden and a Sort drop-down takes its place. An Activity row becomes a card: person and time on top, the action, then the details. */
      @container (max-width: 760px) {
        .yyc-pillsel.is-sort { display: inline-flex; }
        .yyc-audit-wrap { max-height: none; overflow: visible; }
        .yyc-audit, .yyc-audit tbody { display: block; }
        .yyc-audit colgroup, .yyc-audit thead { display: none; }
        .yyc-audit tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "who when" "action action" "detail detail"; gap: 8px 10px; padding: 12px 14px; border-top: 1px solid ${P.line}; }
        .yyc-audit td, .yyc-audit td:first-child, .yyc-audit td:last-child { display: block; height: auto; padding: 0; border: 0; }
        .yyc-audit-c-who { grid-area: who; } .yyc-audit-c-action { grid-area: action; } .yyc-audit-c-detail { grid-area: detail; } .yyc-audit-c-when { grid-area: when; text-align: right; }
        .yyc-audit-badge { display: inline-flex; width: auto; max-width: 100%; }
        .yyc-audit-pager { width: 100%; justify-content: space-between; }
      }
      @media (max-width: 899px) { .yyc-ppl-more { width: 44px; height: 44px; } .yyc-ppl-menu button { height: 46px; } .yyc-ppl-search input { height: 44px; font-size: 16px; } .yyc-ppl-seg button { height: 36px; } .yyc-pillsel select { height: 44px; font-size: 16px; } .yyc-audit-clear { height: 44px; } .yyc-audit-pager .yyc-btn-secondary { height: 40px; } }
      /* the link from a strategy to its section, as a button */
      .yyc-section-btn { max-width: 100%; text-align: left; }
      .yyc-toasts { position: fixed; bottom: 26px; left: 50%; transform: translateX(-50%); z-index: 70; display: flex; flex-direction: column; align-items: center; gap: 8px; width: max-content; max-width: calc(100vw - 32px); pointer-events: none; }
      .yyc-toast { pointer-events: auto; background: var(--toast-bg); color: var(--toast-ink); padding: 12px 22px; font-size: 13px; font-weight: 600; border-radius: 11px; box-shadow: ${P.s3}; display: inline-flex; align-items: center; gap: 10px; animation: yycToastIn .26s cubic-bezier(.2,.8,.3,1.1) both; font-family: inherit; }
      .yyc-toast.is-leaving { animation: yycToastOut .22s ease-in forwards; pointer-events: none; }
      .yyc-toast { max-width: min(560px, calc(100vw - 32px)); }
      .yyc-toast-msg { min-width: 0; overflow-wrap: anywhere; line-height: 1.45; }
      .yyc-toast.is-error { background: var(--card); color: var(--ink); border: 1px solid rgba(var(--danger-rgb), 0.55); border-left: 5px solid var(--red); align-items: flex-start; padding: 11px 6px 11px 14px; }
      .yyc-toast-ico { width: 24px; height: 24px; flex-shrink: 0; display: grid; place-items: center; border-radius: 50%; background: var(--red); color: var(--on-fill); margin-top: -1px; }
      .yyc-toast-x { flex-shrink: 0; width: 44px; height: 44px; margin: -12px 0 -12px 0; display: inline-flex; align-items: center; justify-content: center; background: transparent; color: inherit; border: 0; border-radius: 10px; cursor: pointer; }
      .yyc-toast-x:hover { background: rgba(128,128,128,0.16); }
      .yyc-toast-dot { width: 6px; height: 6px; border-radius: 50%; background: ${P.green}; box-shadow: 0 0 0 3px rgba(14,124,74,0.25); }
      .yyc-btn-primary { ${Object.entries(btnP(false)).map(([k, v]) => `${k.replace(/([A-Z])/g, "-$1").toLowerCase()}: ${v};`).join(" ")} ; border-radius: 20px; }
      .yyc-btn-primary, .yyc-btn-secondary { gap: 8px; white-space: nowrap; }
      /* a button whose word changes while it works (Yes, change it / Saving…): both words are laid on top of each other, so the button keeps the width of the longer one and never grows or wraps */
      .yyc-stable { display: inline-grid; justify-items: center; }
      .yyc-stable > span { grid-area: 1 / 1; }
      .yyc-stable > .is-off { visibility: hidden; }
      .yyc-stable-busy { display: inline-flex; align-items: center; gap: 8px; }
      .yyc-head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
      .yyc-draft-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; padding: 14px 16px; margin-bottom: 18px; background: ${P.brandSoft}; border: 1px solid ${P.brand}; border-radius: 14px; }
      .yyc-draft-ico { width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center; border-radius: 10px; background: ${P.card}; color: ${P.brandText}; }
      .yyc-btn-danger { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 42px; padding: 10px 20px; border-radius: 20px; border: 1px solid transparent; background: var(--red); color: var(--on-fill); font-family: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; box-shadow: 0 1px 3px rgba(var(--danger-rgb), 0.3); }
      .yyc-btn-danger:hover:not(:disabled) { filter: brightness(0.9); box-shadow: 0 3px 10px rgba(var(--danger-rgb), 0.3); }
      .yyc-btn-danger:disabled { opacity: 0.6; cursor: default; }
      .yyc-btn-logout { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 42px; padding: 10px 20px; border-radius: 20px; border: 1px solid var(--logout-line); background: var(--logout-bg); color: var(--logout-ink); font-family: inherit; font-size: 14px; font-weight: 700; cursor: pointer; transition: background .15s; }
      .yyc-btn-logout:hover:not(:disabled) { background: var(--logout-bg-hover); }
      .yyc-btn-logout:disabled { opacity: 0.6; cursor: default; }
      .yyc-btn-primary:hover:not(:disabled) { background: ${P.brandFillHover} !important; box-shadow: 0 3px 10px rgba(var(--brand-rgb), 0.3) !important; }
      .yyc-btn-primary:active:not(:disabled) { transform: translateY(1px); }
      .yyc-btn-primary:disabled { cursor: default; }
      .yyc-btn-secondary { ${Object.entries(btnG).map(([k, v]) => `${k.replace(/([A-Z])/g, "-$1").toLowerCase()}: ${v};`).join(" ")} ; border-radius: 20px; }
      .yyc-btn-secondary:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-input { ${Object.entries(S.input).map(([k, v]) => `${k.replace(/([A-Z])/g, "-$1").toLowerCase()}: ${v};`).join(" ")} ; border-radius: 10px ;}
      .yyc-input:focus { border-color: ${P.brandText}; box-shadow: ${P.focus}; }
      .yyc-edit-record-modal { max-height: calc(100vh - 32px); overflow-y: auto; }
      /* A LARGE pop-up (reading a material, reviewing an import, editing a strategy, the lever categories) has ONE height, so it never grows or shrinks when a tab, the text or a loading state changes
         (and so does not jump up and down on the screen). Its header and buttons stay where they are: only the middle (.yyc-modal-scroll, or the preview body) scrolls. Small pop-ups (confirm, rename...) stay as tall as their text. */
      .yyc-modal.yyc-modal-fixed { height: min(88vh, 860px); height: min(88dvh, 860px); max-height: 92vh; max-height: 92dvh; overflow: hidden; }
      .yyc-modal-fixed > .yyc-modal-scroll, .yyc-modal-fixed > .yyc-preview-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
      .yyc-modal-fixed > .yyc-modal-scroll { padding: 6px 2px 4px 0; }
      .yyc-modal-fixed > :not(.yyc-modal-scroll):not(.yyc-preview-body) { flex: none; }
      .yyc-modal-fixed > .yyc-modal-list { flex: 1 1 auto; min-height: 0; }
      .yyc-modal { overscroll-behavior: contain; }
      .yyc-mgr-foot { position: sticky; bottom: -4px; z-index: 1; display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding: 12px 0 4px; background: ${P.paper}; border-top: 1px solid ${P.line}; }
      .yyc-edit-record-field { margin-top: 16px; }
      .yyc-edit-record-textarea { resize: none; min-height: 108px; line-height: 1.55; }
      .yyc-chat-scroll::-webkit-scrollbar, .yyc-content::-webkit-scrollbar, .yyc-sidebar::-webkit-scrollbar { width: 10px; }
      .yyc-chat-scroll::-webkit-scrollbar-thumb, .yyc-content::-webkit-scrollbar-thumb, .yyc-sidebar::-webkit-scrollbar-thumb { background: ${P.lineDark}; border-radius: 999px; border: 3px solid ${P.paper}; }
      .yyc-chat-scroll::-webkit-scrollbar-thumb:hover { background: ${P.faint}; }
      .yyc-spin { animation: yycSpin .8s linear infinite; }
      .yyc-skel { display: block; background: ${P.line}; } /* still grey shapes, deliberately not animated: a moving placeholder slowed typing on slow phones in the measurements */
      .yyc-doc { content-visibility: auto; contain-intrinsic-size: auto 200px; } /* cards that are off screen are not drawn until they are scrolled to */

      /* ── every screen size (UI-04) ── */
      .yyc-root { min-height: 100dvh; }
      .yyc-content { overflow-wrap: anywhere; }
      .yyc-btn-primary, .yyc-btn-secondary { min-height: 40px; }
      .yyc-btn-primary:disabled { opacity: .7; }
      .yyc-card-rise { transition: transform .15s var(--ease), box-shadow .15s; }
      @media (hover: hover) { .yyc-btn-secondary:hover { transform: translateY(-1px); } }

      /* phones and small tablets: bigger targets, 16px inputs (no zoom-on-focus), filter chips in one swipeable row, pop-ups as bottom sheets */
      /* The case study window: title and close button on one line, a full-width switcher under them (phones), side by side on wide screens */
      .yyc-preview-head { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: "title tabs close"; align-items: start; gap: 12px 14px; padding: 18px 24px; flex-wrap: nowrap; }
      .yyc-preview-title { grid-area: title; min-width: 0; }
      .yyc-preview-h { font-weight: 800; font-size: 17px; letter-spacing: -0.01em; line-height: 1.3; overflow-wrap: anywhere; }
      .yyc-preview-meta { font-size: 12.5px; color: ${P.sub}; margin-top: 5px; line-height: 1.5; overflow-wrap: anywhere; }
      .yyc-preview-tools { grid-area: close; display: flex; gap: 6px; align-items: flex-start; }
      .yyc-preview-tools .yyc-icon-btn { width: 36px; height: 36px; }
      .yyc-seg { grid-area: tabs; display: flex; border: 1px solid ${P.lineDark}; border-radius: 10px; overflow: hidden; background: ${P.card}; }
      .yyc-seg-btn { flex: 1 1 0; min-width: 0; padding: 8px 14px; font-size: 12.5px; font-weight: 650; font-family: inherit; line-height: 1.2; text-align: center; background: transparent; color: ${P.sub}; border: 0; cursor: pointer; }
      .yyc-seg-btn + .yyc-seg-btn { border-left: 1px solid ${P.line}; }
      .yyc-seg-btn.is-active { background: ${P.ink}; color: ${P.paper}; }
      .yyc-docload-slow { margin-top: 18px; padding: 14px 16px; border-radius: 12px; background: ${P.goldSoft}; border: 1px solid ${P.gold}; font-size: 13.5px; }
      .yyc-trash-h { font-size: 15px; font-weight: 800; margin: 0 0 10px; color: ${P.title}; }
      .yyc-trash-h span { color: ${P.faint}; font-weight: 700; }
      .yyc-trash-list { display: grid; gap: 8px; }
      .yyc-trash-row { display: flex; align-items: center; gap: 12px 16px; flex-wrap: wrap; padding: 12px 14px; background: ${P.card}; border: 1px solid ${P.line}; border-radius: 14px; }
      .yyc-trash-main { flex: 1 1 260px; min-width: 0; }
      .yyc-trash-title { font-weight: 700; font-size: 14px; line-height: 1.4; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      .yyc-trash-meta { font-size: 12.5px; color: ${P.sub}; margin-top: 3px; line-height: 1.5; overflow-wrap: anywhere; }
      .yyc-trash-note { font-size: 12.5px; color: ${P.goldText}; margin-top: 4px; font-weight: 650; }
      .yyc-trash-btn { padding: 8px 16px; font-size: 13px; }
      .yyc-results-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; margin: 2px 0 16px; }
      .yyc-results-count { font-size: 12.5px; font-weight: 700; color: ${P.sub}; margin-right: 4px; }
      .yyc-filter-tag { display: inline-flex; align-items: center; gap: 7px; min-height: 32px; padding: 4px 11px; border-radius: 999px; border: 1px solid ${P.brandText}; background: ${P.brandSoft}; color: ${P.brandText}; font-family: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer; max-width: 100%; }
      .yyc-filter-tag:hover { background: ${P.card}; }
      .yyc-linkbtn-soft { background: none; border: 0; padding: 6px 4px; min-height: 32px; font-family: inherit; font-size: 12.5px; font-weight: 700; color: ${P.brandText}; text-decoration: underline; cursor: pointer; }
      .yyc-copy-btn.is-done { color: ${P.greenText}; border-color: ${P.green}; }
      /* the one toolbar under an answer: Copy, the two rating icons, and the Sources button on the right */
      .yyc-msg-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .yyc-tb-btn { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; padding: 0; border-radius: 50%; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; cursor: pointer; }
      .yyc-tb-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-tb-btn.is-on { background: ${P.greenSoft}; border-color: ${P.greenText}; color: ${P.greenText}; }
      .yyc-tb-btn.is-on.is-down { background: ${P.redSoft}; border-color: ${P.redText}; color: ${P.redText}; }
      .yyc-src-btn { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 6px 12px; border-radius: 999px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font-family: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
      .yyc-src-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-src-counts { font-weight: 500; }
      .yyc-src-total { display: none; font-weight: 700; font-variant-numeric: tabular-nums; }
      .yyc-cite-text { max-width: min(260px, 70vw); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } /* long titles are cut by the browser, so the spoken name and the visible text are the same */
      .yyc-src-panel .yyc-cite-btn { max-width: 100%; }
      .yyc-src-panel .yyc-cite-text { min-width: 0; }
      .yyc-src-chev { display: inline-flex; transition: transform .15s; }
      .yyc-src-btn[aria-expanded="true"] .yyc-src-chev { transform: rotate(180deg); }
      .yyc-src-group + .yyc-src-group { margin-top: 12px; padding-top: 10px; border-top: 1px dashed ${P.lineDark}; }
      .yyc-src-list { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
      .yyc-src-list li { font-size: 12.5px; overflow-wrap: anywhere; }
      .yyc-src-list a { color: ${P.brandText}; text-decoration: underline; }
      .yyc-web-queries { margin-top: 8px; font-size: 11.5px; color: ${P.sub}; overflow-wrap: anywhere; }
      @media (max-width: 899px) { .yyc-tb-btn { width: 44px; height: 44px; } .yyc-src-btn { min-height: 44px; } .yyc-msg-actions .yyc-chip-btn { min-width: 44px; justify-content: center; } }
      @media (max-width: 640px) { .yyc-msg-actions { margin-left: -42px; } /* five buttons: the toolbar uses the full width, under the avatar too */
      .yyc-msg-actions .yyc-copy-label { display: none; } .yyc-msg-actions .yyc-chip-btn { padding: 6px 12px; } .yyc-src-counts { display: none; } .yyc-src-total { display: inline; } .yyc-msg-actions { gap: 4px; } .yyc-msg-actions .yyc-src-btn { gap: 4px; padding: 6px 8px; } }
      .yyc-chip-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 6px 13px; border-radius: 999px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font-family: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer; }
      .yyc-chip-btn:hover { background: ${P.wash}; border-color: ${P.ink}; color: ${P.ink}; }
      .yyc-chip-btn.is-done { color: ${P.greenText}; border-color: ${P.green}; }
      .yyc-rec-top { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .yyc-rec-label { font-size: 11.5px; font-weight: 700; color: ${P.sub}; text-transform: uppercase; letter-spacing: .05em; margin: 4px 0 -2px; }

      /* Phones (iPhone SE is 375 wide): buttons that have an icon show only the icon, the bottom bar shows only icons, and nothing breaks mid-word.
         The text stays in the page for screen readers (visually hidden, not removed). */
      @media (max-width: 599px) {
        .yyc-iconify .yyc-btn-label, .yyc-botnav-item .yyc-botnav-label { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
        .yyc-iconify { position: relative; width: 48px; min-width: 48px; height: 44px; padding: 0 !important; justify-content: center; flex: 0 0 auto !important; }
        .yyc-head-actions { width: 100%; justify-content: flex-start; flex-wrap: nowrap; }
        .yyc-section-head > .yyc-iconify { flex: 0 0 auto; }
        .yyc-botnav { padding: 4px 6px calc(6px + env(safe-area-inset-bottom)); }
        .yyc-botnav-item { min-height: 52px; gap: 0; }
        .yyc-botnav-item svg { width: 24px; height: 24px; }
        .yyc-botnav-item .yyc-nav-badge { top: 4px; right: calc(50% - 24px); }
        /* Ask the Brain: the box takes the width, the Ask button becomes a round send arrow beside it */
        .yyc-chat-input-wrap { padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); gap: 8px; }
        .yyc-send { width: 48px; min-width: 48px; height: 48px; border-radius: 50% !important; }
        .yyc-send .yyc-send-icon { display: block; }
        .yyc-stats > .yyc-stat:last-child:nth-child(odd) { grid-column: 1 / -1; }
        .yyc-filter-select { flex: 1 1 100%; }
        .yyc-modal { max-height: 90dvh; }
        /* the case study window fills the screen: no floating card with a sliver of page around it */
        .yyc-backdrop-full { padding: 0; align-items: stretch; }
        .yyc-backdrop-full .yyc-modal-sheet { width: 100% !important; height: 100vh !important; height: 100dvh !important; max-height: none !important; border-radius: 0; }
        .yyc-preview-head { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title close" "tabs tabs"; padding: 12px 14px; gap: 10px 10px; }
        .yyc-preview-h { font-size: 16px; }
        .yyc-preview-meta { font-size: 12px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .yyc-preview-tools { margin: -4px -4px 0 0; }
        .yyc-preview-tools .yyc-icon-btn { width: 44px; height: 44px; }
        .yyc-seg-btn { min-height: 44px; padding: 8px 6px; }
        .yyc-preview-body { padding: 12px !important; }
        .yyc-paper { padding: 18px 16px !important; }
        .yyc-formcard { padding: 14px !important; }
        input[type="checkbox"], input[type="radio"] { width: 22px; height: 22px; flex-shrink: 0; }
        /* a lever record: the label on its own line, then the text, then the actual impact */
        .yyc-rec-row { flex-wrap: wrap; row-gap: 8px; }
        .yyc-rec-pill { order: 1; max-width: 100%; white-space: normal !important; }
        .yyc-rec-actions { order: 2; margin-left: auto; flex-direction: row !important; align-items: center !important; }
        .yyc-rec-main { order: 3; flex: 1 1 100% !important; }
        .yyc-rec-select { width: 100% !important; }
        .yyc-rec-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
        .yyc-rec-top .yyc-rec-select { grid-column: 1; }
        .yyc-rec-top .yyc-icon-btn { grid-column: 2; grid-row: 1; }
        .yyc-rec-top .yyc-rec-section { grid-column: 1 / -1; min-width: 0 !important; }
      }
      @media (max-width: 899px) { .yyc-filter-tag, .yyc-linkbtn-soft { min-height: 44px; } .yyc-chip-btn { min-height: 44px; } .yyc-linkbtn { min-height: 44px; display: inline-flex; align-items: center; } }
      @media (max-width: 899px) {
        .yyc-topbar { padding: 10px 14px; }
        .yyc-topbar .yyc-brand-mark { width: 38px; height: 38px; border-radius: 11px; }
        .yyc-topbar .yyc-brand-sub { display: none; }
        .yyc-section-head { margin-bottom: 12px; padding-bottom: 10px; }
        .yyc-section-head > .yyc-btn-primary, .yyc-section-head > .yyc-btn-secondary { flex: 1 1 auto; }
        .yyc-btn-primary, .yyc-btn-secondary { min-height: 44px; }
        .yyc-input, .yyc-filter-select, .yyc-chat-input { min-height: 46px; font-size: 16px; }
        .yyc-filter-select { flex: 1 1 150px; min-width: 0; }
        .yyc-search { max-width: none; }
        .yyc-icon-btn { width: 44px; height: 44px; border-radius: 10px; }
        .yyc-admin-btn { min-height: 44px; min-width: 44px; }
        .yyc-profile-compact { min-height: 44px; min-width: 44px; justify-content: center; }
        .yyc-chip-row { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; margin: 0 -12px; padding: 2px 12px 6px; }
        .yyc-chip-row::-webkit-scrollbar { display: none; }
        .yyc-chip-row > * { flex-shrink: 0; }
        /* a soft fade on the side where more chips are hidden (src/ui/useChipRow.js sets has-more / has-less), so people know the row scrolls */
        .yyc-chip-row.has-more { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent); }
        .yyc-chip-row.has-less { -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(to left, #000 calc(100% - 36px), transparent); }
        .yyc-chip-row.has-more.has-less { -webkit-mask-image: linear-gradient(to right, transparent, #000 36px, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(to right, transparent, #000 36px, #000 calc(100% - 36px), transparent); }
        .yyc-lever-chip { min-height: 44px; padding: 8px 14px; font-size: 13.5px; }
        .yyc-grid { grid-template-columns: 1fr; }
        .yyc-stats { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
        .yyc-stat { padding: 14px; }
        .yyc-stat-hint-text { display: none; }
        .yyc-stat-num { font-size: clamp(20px, 6.2vw, 24px); }
        /* the Lever records figure (e.g. 378/379) shrinks to the room beside the icon, so a wider font (Android, Linux) cannot push it past the card; browsers without container units keep the line above */
        .yyc-stat-col { flex: 1 1 0; min-width: 0; container-type: inline-size; }
        .yyc-stat-col .yyc-stat-num { font-size: clamp(15px, 21cqw, 24px); }
        .yyc-stat-label { white-space: normal; line-height: 1.25; }
        .yyc-modal-backdrop { padding: 0; align-items: flex-end; }
        .yyc-modal { width: 100% !important; max-width: 100% !important; max-height: 92dvh; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); }
        .yyc-modal-head { padding: 16px 18px; }
        .yyc-chat-wrap { min-height: calc(100dvh - 220px); } /* ends just above the bottom bar (the page keeps 90px free for it), so an empty chat fills the screen and the page does not scroll */
        .yyc-chat-scroll { padding: 16px 14px; }
        .yyc-toasts { bottom: calc(84px + env(safe-area-inset-bottom)); }
      }
      /* a phone held sideways: the bars must not eat the short screen */
      @media (max-width: 899px) and (max-height: 480px) {
        .yyc-topbar { position: static; }
        .yyc-botnav-item { min-height: 44px; flex-direction: row; gap: 6px; }
      }
      /* very wide screens: the content keeps a comfortable width instead of stretching */
      @media (min-width: 1700px) { .yyc-content { max-width: 1400px; } }
    `}</style>
  );
}