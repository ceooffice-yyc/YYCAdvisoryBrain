// The "Ask next" buttons under an answer. The AI suggests them in the same call as the answer; they are checked here. When it suggests
// nothing usable, plain ones are built from what the search found, at no extra cost. PURE JavaScript (server and browser).
import { normalizeTags } from './tags.js';

const MAX = 3;
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function cleanFollowups(raw, question) {
  const seen = new Set([norm(question)]);
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'string') continue;
    const text = normalizeTags(item).replace(/\s*\[[CR]\d{1,2}\]/gi, '').replace(/\s+/g, ' ').trim();
    // too short or long to be a question, or carrying a figure nobody has checked
    if (text.length < 6 || text.length > 100 || /\d/.test(text) || seen.has(norm(text))) continue;
    seen.add(norm(text));
    out.push(text);
  }
  return out.slice(0, MAX);
}

const LEVERS = {
  en: { price: 'pricing', cogs: 'COGS', ar_days: 'AR days', ap_days: 'AP days', inventory_days: 'inventory', talent_strategy: 'talent', acquisition_expansion_valuation: 'acquisition' },
  zh: { price: '定价', volume: '销量', cogs: '销货成本', overheads: '间接费用', ar_days: '应收账款', ap_days: '应付账款', inventory_days: '库存', talent_strategy: '人才', product_differentiation: '产品差异化', acquisition_expansion_valuation: '收购扩张' },
};
const SAY = {
  en: { company: (name) => `What did ${name} do about this?`, lever: (label) => `Any ${label} ideas for this?` },
  zh: { company: (name) => `${name} 在这方面是怎么做的？`, lever: (label) => `这方面有什么${label}策略？` },
};

/* titles: materials the search found, best first. used: those the answer already draws on. levers: of the matching records. */
export function fallbackFollowups({ question, titles = [], used = [], levers = [], asked = null }) {
  const lang = /[\u4e00-\u9fff]/.test(question) ? 'zh' : 'en';
  const already = new Set(used);
  const names = titles.filter((t) => !already.has(t))
    .map((t) => String(t).split(/\(|（|:| [-–—|/] /)[0].trim())
    .filter((name) => name.length > 2 && name.length <= 40 && !/case stud|comparison| vs\.? /i.test(name));
  const companies = [...new Set(names)].slice(0, 2).map((name) => SAY[lang].company(name));
  const ideas = [...new Set(levers)].filter((l) => l && l !== 'others' && l !== asked)
    .map((l) => SAY[lang].lever(LEVERS[lang][l] || String(l).replace(/_/g, ' ')));
  return [...companies, ...ideas].slice(0, MAX);
}
