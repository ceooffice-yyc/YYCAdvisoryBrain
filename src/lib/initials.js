// The letters and colour of a person's avatar.
//
//   Latin names   first letter of the first word and of the last word ("Mei Ling Tan" -> MT); one word -> one letter.
//   Chinese names the given name, the last two characters ("陈美玲" -> 美玲); a one- or two-character name is shown whole.
//   Email only    the parts around "." "_" "-" or "+" ("mei.ling@..." -> ML). One part says too little, so a person icon is shown instead.
//   Nothing       the person icon.
// The colour comes from the email (or the name when there is no email), so one person always keeps one colour, even after being named.

/* Six calm colours; each carries white text at 4.5:1 or better (checked in test/initials.test.mjs). */
export const AVATAR_TONES = ['#1877B5', '#0F7C8A', '#4A5FC1', '#6B5BA8', '#3F6E8C', '#0B6B5F'];

const HAN = /\p{Script=Han}/u;
const first = (word) => { const m = String(word).match(/[\p{L}\p{N}]/u); return m ? m[0].toUpperCase() : ''; };

/* -> { text, icon, cjk } : text is '' when the icon should be shown; cjk is 0 (Latin), 1 or 2 (characters shown). */
export function initialsOf(name, email) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  if (n) {
    if (HAN.test(n)) {
      const chars = [...n.replace(/\s+/g, '')];
      const shown = chars.length <= 2 ? chars : chars.slice(-2);
      return { text: shown.join(''), icon: false, cjk: shown.length };
    }
    const words = n.split(' ').filter((w) => first(w));
    if (words.length) return { text: words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0]), icon: false, cjk: 0 };
  }
  const local = String(email || '').split('@')[0];
  const parts = local.split(/[._\-+]+/).filter((p) => first(p));
  if (parts.length > 1) return { text: first(parts[0]) + first(parts[parts.length - 1]), icon: false, cjk: 0 };
  return { text: '', icon: true, cjk: 0 };
}

/* -> 0..5, the same for the same person every time */
export function avatarTone(name, email) {
  const key = String(email || name || '').trim().toLowerCase();
  let h = 5381;
  for (const c of key) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h % AVATAR_TONES.length;
}
