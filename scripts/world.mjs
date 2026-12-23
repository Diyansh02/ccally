// Collects the largest companies from outside the US that report to the SEC. Run after `npm run data`: SEC_CONTACT=you@example.com npm run world -- 720
import path from 'node:path';
import { fromFacts } from '../server/edgar.mjs';
import { makeWorld } from './foreign.mjs';

function turn(c) {
  const { v, src } = fromFacts(c.facts, undefined, c.pages); if (Object.values(src).some(s => /That is old/.test(s.note || ''))) return null;
  for (const [k, say] of Object.entries(c.hints)) if (v[k] != null) Object.assign(src[k], { flag: 'check', note: `${say}${src[k].note ? ' ' + src[k].note : ''}` });
  const lines = src.netDebt?.bridge || []; if (v.netDebt != null && (c.thinDebt || (lines.length === 1 && v.sales > 2000 && v.netDebt < 0))) { v.netDebt = null; src.netDebt = { kind: 'sec', label: 'SEC EDGAR', date: '', url: c.url, flag: 'missing', note: 'The report doesn’t label all of its borrowings clearly, so I left this blank instead of guessing. Take total debt minus cash.' }; }
  if (c.depositary && !c.ratio) { v.shares = null; src.shares = { kind: 'sec', label: 'SEC EDGAR', date: '', flag: 'missing', note: 'I couldn’t confirm from its report how many US shares this company has. Type its diluted shares as US shares: market cap divided by the US price.' }; }
  else if (c.ratio !== 1 && v.shares != null) { const n = c.ratio, most = v.shares, s = src.shares; v.shares /= n; src.shares = { ...s, parts: s.parts.map(p => ({ ...p, v: p.v / n })), note: `${s.note ? s.note + ' ' : ''}${n > 1 ? `One US share stands for ${n} ordinary shares` : `It takes ${Number((1 / n).toFixed(2))} US shares to make one ordinary share`}, so its ${most.toLocaleString('en-US', { maximumFractionDigits: 0 })} million ordinary shares count as this many US ones.` }; }
  if (c.europe) for (const s of Object.values(src)) if (s.kind === 'sec') { s.label = s.label.replace(/^SEC .*/, 'Yearly report'); s.parts?.forEach(p => { p.form = 'report'; p.url = c.url; }); }
  for (const s of Object.values(src)) if (s.kind === 'sec' && s.url) s.url = c.url; // straight to the report
  if (Object.values(v).filter(x => x != null).length < 4) return null;
  return { cur: c.cur, where: c.where, ratio: c.ratio ?? undefined, sic: c.sic, end: c.ref, form: c.form, v, src, peers: { list: [] }, news: { list: [] } };
}
await makeWorld({ app: 'CCAlly', root: path.resolve(import.meta.dirname, '..'), turn, want: Number(process.argv[2]) || 720 }); process.exit(0);
