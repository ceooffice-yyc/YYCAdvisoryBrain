// The light / dark controls: a quick toggle (sidebar row on desktop, round icon in the top bar on phones) and the Auto / Light / Dark choice in the profile pop-up.
import { setPref } from "../lib/theme.js";
import { useTheme } from "../lib/useTheme.js";
import { Icon } from "./Icon.jsx";

/* The icon shows where the button takes you: a moon in the light theme, a sun in the dark one. The two turn into each other. */
export function ThemeToggle({ variant = "row" }) {
  const { pref, theme } = useTheme();
  const dark = theme === "dark";
  const next = dark ? "light" : "dark";
  return (
    <button
      type="button"
      className={`yyc-theme-btn is-${variant}${dark ? " is-dark" : ""}`}
      aria-label={variant === "icon" ? `Switch to ${next} theme` : undefined} /* the row is named by its visible words, as accessibility rules ask */
      title={`Switch to ${next} theme${pref === "auto" ? " (now following the device)" : ""}`}
      onClick={(e) => setPref(next, e.currentTarget)}
    >
      <span className="yyc-theme-ico" aria-hidden="true"><Icon name="sun" size={18} className="yyc-sun" /><Icon name="moon" size={18} className="yyc-moon" /></span>
      {variant === "row" && <><span>{dark ? "Light theme" : "Dark theme"}</span><small>{pref === "auto" ? "Auto" : "Manual"}</small></>}
    </button>
  );
}

const CHOICES = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]];

export function ThemeChoice() {
  const { pref } = useTheme();
  const move = (e, i) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const [v] = CHOICES[(i + d + CHOICES.length) % CHOICES.length];
    const group = e.currentTarget.parentElement;
    setPref(v, e.currentTarget);
    setTimeout(() => group.querySelector('[aria-checked="true"]')?.focus(), 0);
  };
  return (
    <div className="yyc-theme-seg" role="radiogroup" aria-label="Appearance">
      {CHOICES.map(([v, label], i) => (
        <button key={v} type="button" role="radio" aria-checked={pref === v} tabIndex={pref === v ? 0 : -1} onKeyDown={(e) => move(e, i)} onClick={(e) => setPref(v, e.currentTarget)}>{label}</button>
      ))}
    </div>
  );
}
