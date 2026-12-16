// "2 hours ago", "Yesterday", "Never": a short way to say when someone last signed in. PURE (the clock is passed in so it can be tested).
// The exact date and time stay in the tooltip; this is for scanning a column.

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"} ago`;

export function timeAgo(iso, now = Date.now()) {
  if (!iso) return "Never";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "Never";
  const diff = now - t;
  if (diff < MIN) return "Just now"; // also a clock that is a little ahead
  if (diff < HOUR) return plural(Math.floor(diff / MIN), "minute");
  if (diff < DAY) return plural(Math.floor(diff / HOUR), "hour");
  const days = Math.floor(diff / DAY);
  if (days === 1) return "Yesterday";
  if (days < 14) return plural(days, "day");
  if (days < 60) return plural(Math.floor(days / 7), "week");
  return new Date(t).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
}
