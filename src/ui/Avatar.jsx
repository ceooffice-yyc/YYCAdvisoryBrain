// A person's avatar: two initials (or the given name in Chinese, or a person icon) on one of six calm colours chosen from the email.
// Decorative: the name is always written next to it, so screen readers skip it.
import { Icon } from "./Icon.jsx";
import { initialsOf, avatarTone } from "../lib/initials.js";

export function Avatar({ name, email, size = 30 }) {
  const { text, icon, cjk } = initialsOf(name, email);
  return (
    <span className={`yyc-av yyc-tone-${avatarTone(name, email)}${cjk ? ` is-cjk is-cjk${cjk}` : ""}`} style={{ "--s": `${size}px` }} aria-hidden="true">
      {icon ? <Icon name="user" size={Math.round(size * 0.55)} /> : text}
    </span>
  );
}
