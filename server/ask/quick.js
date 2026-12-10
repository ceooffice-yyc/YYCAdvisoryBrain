// Questions about the library or about the assistant itself ("who are you", "which lever has the most records", "what was added last") are
// answered straight from the data: exact, instant, and no AI call. "Got more?" is recognised here too. PURE JavaScript (server and browser).
//
// The patterns must match the WHOLE question, so that a business question ("which pricing lever has the highest impact?") is never taken.

const tidy = (q) => String(q || '').toLowerCase().replace(/[?？!！.。,，~]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(?:(?:please|pls|hey|hello|hi|so|and|ok|okay) )+/, '').replace(/^(?:can|could) you (?:please )?(?:tell|show|give) me /, '').replace(/ (?:please|pls)$/, '');

const MORE = /^(?:(?:got|have|any|is there|are there|show|give)(?: you)?(?: me)?(?: got)?(?: any| some)? )?(?:more|others?|another one|anything else)(?: (?:examples?|ideas?|strateg(?:y|ies)|cases?|ones?))?$|^what else(?: (?:got|is there|do you have))?$|^(?:还有吗|还有没有|还有呢|有没有更多|更多)$/;
export const isMore = (question) => MORE.test(tidy(question));

const THING = '(?:doc|docs|document|documents|material|materials|file|files|case stud(?:y|ies)|records?|strateg(?:y|ies)|levers?)';
const HAVE = '(?: (?:do (?:we|you) have|are there|are in (?:the |our )?(?:library|system|knowledge base)|in (?:the |our )?(?:library|system|knowledge base)|we have|so far|now|currently))*';
const RULES = [
  ['about', /^(?:who|what) (?:are|r) (?:you|u)$|^what can you (?:do|help(?: me)?(?: with)?)$|^how (?:can|do) (?:you help(?: me)?|i use (?:you|this))$|^help(?: me)?$|^你是谁$|^你(?:能|可以)(?:做什么|帮我什么)$/],
  ['latest', new RegExp(`^(?:what(?:'s| is| are| was)? )?(?:the )?(?:latest|newest|most recent(?:ly)?)(?: (?:updated|added|uploaded))? ${THING}$|^what (?:was|has been) (?:added|uploaded) (?:recently|lately|last)$|^(?:最新|最近)(?:上传|添加|更新)?的?(?:文件|资料|案例)(?:是什么|有哪些)?$`)],
  ['levers', new RegExp(`^(?:which|what) lever (?:has|have|got) (?:the )?(?:highest|most|biggest|largest|least|fewest|lowest)(?: (?:number|amount) of)?(?: (?:records?|strateg(?:y|ies)|cases?|examples?))?$|^how many (?:records?|strateg(?:y|ies)) (?:per|in each|for each|by|under each) lever$|^哪个杠杆(?:的)?(?:记录|策略)?最(?:多|少)$`)],
  ['count', new RegExp(`^how many ${THING}${HAVE}$|^(?:有)?多少(?:份|个|条)?(?:资料|文件|案例|策略)$|^(?:资料库|系统)(?:里|中)?有多少(?:份|个|条)?(?:资料|文件|案例|策略)$`)],
];
export const quickKind = (question) => (RULES.find(([, re]) => re.test(tidy(question))) || [null])[0];

const NAMES = { cogs: 'COGS', ar_days: 'AR days', ap_days: 'AP days', acquisition_expansion_valuation: 'Acquisition, expansion and valuation' };
const leverName = (id) => NAMES[id] || String(id).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const day = (ms) => (Number(ms) ? new Date(Number(ms)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }) : '');

export const NOTHING_MORE = 'That is everything I found in the library on this. Try a different angle, for example another industry or lever.';
export const MORE_OF_WHAT = 'More of what? Tell me the topic, for example "more pricing strategies".';

/* -> the answer text (markdown), or null when this is an ordinary question for the search and the AI */
export function quickAnswer(question, { records = [], index = [] } = {}) {
  const kind = quickKind(question);
  if (!kind) return null;
  const zh = /[\u4e00-\u9fff]/.test(question);
  if (kind === 'about') {
    return zh
      ? '我是 Advisory Brain，YYC 的资料库助手。我可以根据已上传的案例回答经营问题（定价、销量、成本、现金流等），列出策略并注明来源。输入 @ 可以指定某份资料。'
      : 'I am the Advisory Brain, YYC\'s library assistant. I answer business questions (pricing, volume, cost, cash flow and more) from the uploaded case studies, and show where each point comes from. Type @ to ask about one material.';
  }
  if (!index.length) return zh ? '资料库里还没有资料。' : 'The library has no materials yet.';
  const known = new Set(index.map((d) => d.id));
  const live = records.filter((r) => known.has(r.doc_id));
  if (kind === 'latest') {
    const newest = [...index].sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0)).slice(0, 5);
    const lines = newest.map((d, i) => `${i + 1}. **${d.title}**${day(d.created) ? ` (${day(d.created)})` : ''}`).join('\n');
    return `${zh ? '最近添加的资料：' : 'Most recently added materials:'}\n${lines}`;
  }
  const per = new Map();
  live.forEach((r) => { if (r.lever && r.lever !== 'others') per.set(r.lever, (per.get(r.lever) || 0) + 1); });
  const table = [...per].sort((a, b) => b[1] - a[1]);
  if (kind === 'count') return zh
    ? `资料库现有 **${index.length}** 份资料、**${live.length}** 条策略记录，涵盖 ${per.size} 个杠杆。`
    : `The library has **${index.length}** materials and **${live.length}** strategy records across ${per.size} levers.`;
  if (!table.length) return zh ? '还没有任何策略记录。' : 'There are no strategy records yet.';
  const least = /least|fewest|lowest|最少/.test(tidy(question));
  const [id, n] = least ? table[table.length - 1] : table[0];
  const head = zh ? `记录${least ? '最少' : '最多'}的杠杆是 **${leverName(id)}**（${n} 条）。` : `**${leverName(id)}** has the ${least ? 'fewest' : 'most'} records (${n}).`;
  return `${head}\n\n${table.map(([lever, count]) => `- ${leverName(lever)}: ${count}`).join('\n')}`;
}
