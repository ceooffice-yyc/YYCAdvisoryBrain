// The source tags in an AI answer: [C2] (a passage) and [R3] (a lever record). PURE JavaScript (server and browser).
//
// The AI is told to write them with ordinary square brackets, and mostly does. Now and then it writes them in another style: 【C2】 (the full-width
// brackets some models like for citations), ［C2］, 〔C2〕, or several in one pair, [C2, R3] or 【C2】【C3】. Those were not recognised, so they stayed in the text as plain
// characters instead of becoming numbered links. normalizeTags() rewrites every one of these into the plain form, one tag per bracket, before the tags are read.

export const SOURCE_TAG = /\[([CR])(\d{1,2})\]/gi;

const OPEN = '\\[【［〔';
const CLOSE = '\\]】］〕';
// a bracket pair holding one or more tags, separated by commas, semicolons or spaces: [C2], 【C2, R3】, [C2 R3]
const GROUP = new RegExp(`[${OPEN}]\\s*((?:[CR]\\d{1,2}[\\s,;，、]*)+)[${CLOSE}]`, 'gi');
// the end of a half-written reply: an opened bracket with a tag (or part of one) in it
export const HALF_TAG = new RegExp(`[${OPEN}](?:[CR]\\d{0,2}(?:[\\s,;，、]+(?:[CR]\\d{0,2})?)*)?$`, 'i');

// A tag written right after a word ("prices【R1】.") gets the space the plain form has ("prices [R1]."), so both look alike on the screen; the space before a full stop is removed later.
export function normalizeTags(text) {
  return String(text ?? '').replace(GROUP, (_, body, at, whole) => {
    const tags = [...body.matchAll(/([CR])(\d{1,2})/gi)].map((m) => `[${m[1].toUpperCase()}${m[2]}]`).join('');
    return at > 0 && !/[\s[\]【】［］〔〕]/.test(whole[at - 1]) ? ` ${tags}` : tags;
  });
}
