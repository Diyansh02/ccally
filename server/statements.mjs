// Reads one printed statement of a filing (the R pages SEC makes for every report): which lines it has, and the amounts in its newest columns.
// All in one pass, so that text such as &amp;lt; is not decoded twice. A code that is no real character becomes a space.
const char = n => n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ', NAMED = { __proto__: null, amp: '&' };
export const decode = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (_, hex, num, name) => name ? NAMED[name] || ' ' : char(hex ? parseInt(hex, 16) : Number(num)));
const bare = s => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const date = s => { const t = Date.parse(s.replace('.', '') + ' UTC'); return isNaN(t) ? '' : new Date(t).toISOString().slice(0, 10); };

export function statementPages(xml) {
  const R = [...xml.matchAll(/<Report [\s\S]*?<\/Report>/g)].map(m => ({ n: /<ShortName>([\s\S]*?)</.exec(m[0])?.[1] || '', l: /<LongName>([\s\S]*?)</.exec(m[0])?.[1] || '', h: /<HtmlFileName>(.*?)</.exec(m[0])?.[1] })).filter(r => /^R\d+\.htm$/.test(r.h || '') && /- Statement -/i.test(r.l) && !/parenthetical/i.test(r.n));
  return { cash: R.find(r => /cash flow/i.test(r.n))?.h, balance: R.find(r => /balance sheet|financial (position|condition)/i.test(r.n))?.h };
}
// {months, ends, rows: [{tag, label, vals}]}, amounts in $ millions. vals line up with ends. A printed dash comes back as null.
export function readStatement(html) {
  const th = [...html.matchAll(/<th[^>]*>[\s\S]*?<\/th>/g)].map(m => ({ s: bare(m[0]), span: Number(/colspan="(\d+)"/.exec(m[0])?.[1] || 1) })), title = th[0]?.s || '', div = /in Thousands/i.test(title) ? 1e3 : /in Millions/i.test(title) ? 1 : /in Billions/i.test(title) ? 1e-3 : 1e6;
  const groups = th.slice(1).filter(x => /Months? Ended/i.test(x.s)).map(x => ({ months: Number(/\d+/.exec(x.s)?.[0]), span: x.span })), dates = th.slice(1).map(x => date(x.s)).filter(Boolean);
  let from = 0, months = 0, n = dates.length; if (groups.length) { const best = groups.reduce((a, g) => g.months > a.months ? g : a); for (const g of groups) { if (g === best) break; from += g.span; } months = best.months; n = best.span; }
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => { const cells = [...m[1].matchAll(/<td class="(nump?|text)"[^>]*>([\s\S]*?)<\/td>/g)].map(c => { const t = bare(c[2]).replace(/[$,\s]/g, ''), x = /^\(?-?[\d.]+\)?$/.test(t) ? parseFloat(t.replace(/[()]/g, '')) * (/^\(/.test(t) ? -1 : 1) / div : null; return x; }); return { tag: /defref_([\w-]+)/.exec(m[1])?.[1]?.replace(/^us-gaap_/, ''), label: bare(/<td class="pl[^>]*>([\s\S]*?)<\/td>/.exec(m[1])?.[1] || ''), vals: cells.slice(from, from + n) }; }).filter(r => r.tag && r.label);
  return { months, ends: dates.slice(from, from + n), rows };
}
