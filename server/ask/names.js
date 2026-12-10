// "what did cobild do?": finds the materials a question names, without the person typing @. PURE JavaScript (server and browser).
//
// No material is listed here. The names are worked out from the titles in the library each time, so a material added later is
// recognised as soon as it is there. From a title such as "Acme Bakery Sdn Bhd / Jane Tan (Food, Johor)" the names are:
//   the full title, each part around the "/" before the bracket, without "Dr" or the company ending ("Acme Bakery", "Jane Tan"),
//   and the first two words of a long one. What is inside the bracket is a description (industry, country), not a name.

const MAX_NAMED = 5;

// Words that say what a question is about, not who. A name made only of these is ignored ("AR collection", "M&A").
const GENERIC = new Set(('a an the of and or to in on for with without from by at is are how why what when who your our my their his her this that ' +
  'ar ap day days collection cash flow case study studies price prices pricing volume cost costs cogs overhead overheads revenue profit margin sales ' +
  'marketing inventory stock talent people staff strategy strategies lever levers business company report guide book summary notes meeting plan m ma ' +
  'acquisition expansion valuation annual finance management growth customer customers supplier suppliers template checklist playbook introduction ' +
  'training raise increase reduce improve losing build healthcare construction retail food manufacturing services service industry legal firm vs daily flash comparison').split(' '));

const ENDING = /(?: (?:sdn bhd|bhd|berhad|inc|ltd|limited|llc|plc|corp|corporation|co|group|holdings|case study|case studies))+$/;
const CJK = /([一-鿿]+)/g;
const TITLED = /^(?:dr|prof|dato|datuk|mr|mrs|ms) /;
// "companies like X", "other than X": the person wants others, so X is not who the question is about
const NOT_ABOUT = /(?:\b(?:other than|besides|except|apart from|instead of|similar to|like|compared (?:to|with))|除了|类似)\s*(?:the )?$/;

const norm = (s) => String(s || '').normalize('NFKC').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(CJK, ' $1 ').replace(/\s+/g, ' ').trim();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const telling = (name) => name.length > 2 || /^[一-鿿]{2}$/.test(name);
const generic = (name) => name.split(' ').every((w) => GENERIC.has(w));

/* every name one title can be called by */
export function namesOf(title) {
  const text = String(title || '');
  const head = text.split(/\(|（|:|：| [-–—|] /)[0];
  const out = new Set([norm(text), norm(head)]);
  for (const part of head.split(' / ')) {
    const short = norm(part).replace(TITLED, '').replace(ENDING, '');
    out.add(short);
    const words = short.split(' ');
    if (words.length > 2 && words.slice(0, 2).every((w) => w.length > 2 && !GENERIC.has(w))) out.add(words.slice(0, 2).join(' '));
  }
  for (const name of [...out]) { // "Build-A-Bear" is also typed "buildabear"
    const joined = name.replace(/ /g, '');
    if (name.includes(' ') && joined.length >= 8) out.add(joined);
  }
  return [...out].filter((n) => telling(n) && !generic(n));
}

/* A one-word name that is also an everyday word in other materials ("Toast") counts only when written with a capital letter. */
function everyday(name, owners, records) {
  if (name.includes(' ') || !/^[a-z]+$/.test(name)) return false;
  const word = new RegExp(`(^|[^A-Za-z])${name}($|[^A-Za-z])`); // case matters: only the lower-case use counts
  return records.some((r) => !owners.has(r.doc_id) && word.test(`${r.claim_en || ''} ${r.quote || ''} ${r.impact || ''}`));
}

/* -> [{ id, title }] of the materials the question names, in the order they are named (at most 5) */
export function findNames(question, index, records = []) {
  const asked = norm(question);
  if (!asked) return [];
  const owners = new Map(); // name -> ids of the materials called that
  for (const d of index || []) {
    for (const name of namesOf(d.title)) owners.set(name, (owners.get(name) || new Set()).add(d.id));
  }
  const found = [];
  for (const [name, ids] of owners) {
    // "Gymsharks" is how "Gymshark's" reads once tidied. Chinese is written without spaces, so a Chinese name is found anywhere.
    const re = new RegExp(/\p{Script=Han}/u.test(name) ? escape(name) : `(?<=^| )${escape(name)}s?(?= |$)`, 'g');
    for (const m of asked.matchAll(re)) {
      if (NOT_ABOUT.test(asked.slice(0, m.index))) continue;
      if (everyday(name, ids, records) && !new RegExp(`(^|[^A-Za-z])${name[0].toUpperCase()}`, '').test(String(question))) continue;
      found.push({ from: m.index, to: m.index + m[0].length, ids });
    }
  }
  // the longest name wins: "Cobild Construction" means that one material, "Cobild" means every Cobild material
  const kept = [];
  for (const f of found.sort((a, b) => (b.to - b.from) - (a.to - a.from))) {
    if (!kept.some((k) => f.from < k.to && k.from < f.to && !(k.from === f.from && k.to === f.to))) kept.push(f);
  }
  const ids = [...new Set(kept.sort((a, b) => a.from - b.from).flatMap((k) => [...k.ids]))].slice(0, MAX_NAMED);
  return ids.map((id) => ({ id, title: index.find((d) => d.id === id).title }));
}
