// Where the numbers come from. On the public site: SEC figures collected ahead of time in data/, so no server, key or email is involved.
// With the optional helper (npm start) and an SEC contact set: live lookups. Either way, anything missing can be typed in.
// In the Mac app: the same saved figures, plus live SEC figures. Prices come from the reader's own Finnhub key, in either place.
import { native } from './native.js';
import { prices } from './prices.js';
import { fromFacts, latest } from './server/edgar.mjs';
import { statementPages, readStatement } from './server/statements.mjs';

let mode = null, index = null, helped = false, can = { sec: false, finnhub: false };
const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error('missing'); return r.json(); };
const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const files = new Map(), company = t => { if (!files.has(t)) files.set(t, json(`data/c/${encodeURIComponent(t)}.json`).catch(e => { files.delete(t); throw e; })); return files.get(t); };

async function helper(what, q) {
  const LOST = 'CCAlly’s helper isn’t running, so I can’t look anything up.'; let r;
  try { r = await fetch(`api/${what}?${new URLSearchParams(q)}`); } catch { throw new Error(LOST); }
  const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.error?.message || LOST); return j;
}
const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
async function status() {
  await prices.start();
  if (local()) { try { const s = await helper('status', {}); if (s.sec) { mode = 'live'; helped = s.finnhub; return { ...s, finnhub: s.finnhub || prices.ready() }; } } catch {} }
  index = await json('data/index.json'); mode = 'saved'; can = await native.status(); return { sec: true, finnhub: prices.ready(), live: can.sec, saved: index.made, count: index.list.length };
}
// exact ticker, exact name, then names that start with it, tickers that start with it, names that contain it
export function search(list, q) {
  const w = plain(q), up = q.trim().toUpperCase(); if (!w) return [];
  const score = c => { const n = plain(c.name); return c.t === up ? 0 : n === w ? 1 : n.startsWith(w + ' ') ? 2 : n.startsWith(w) ? 3 : c.t.startsWith(up) ? 4 : (' ' + n).includes(' ' + w) ? 5 : 9; };
  return list.map((c, i) => [score(c), i, c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 7).map(x => ({ ...x[2], exact: x[0] < 2 }));
}
async function live(t) {
  let hit = index.list.find(c => c.t === t);
  if (!hit) { const c = Object.values(JSON.parse(await native.sec('https://www.sec.gov/files/company_tickers.json'))).find(x => x.ticker === t); if (!c) throw new Error(`The SEC list has no company with the ticker ${t}.`); hit = { t, name: c.title, cik: c.cik_str }; }
  const facts = JSON.parse(await native.sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(hit.cik).padStart(10, '0')}.json`)), l = latest(facts), base = a => `https://www.sec.gov/Archives/edgar/data/${hit.cik}/${a.replace(/-/g, '')}/`;
  const one = async (a, kinds) => { const at = statementPages(await native.sec(base(a) + 'FilingSummary.xml')); return Promise.all(kinds.map(async k => at[k] ? { ...readStatement(await native.sec(base(a) + at[k])), url: base(a) + at[k] } : null)); };
  const [now, year] = l ? await Promise.all([one(l.accn, ['cash', 'balance']).catch(() => []), l.year ? one(l.year, ['cash']).catch(() => []) : []]) : [[], []];
  if (now[0]) Object.assign(now[0], { form: l.form, filed: l.filed }); if (year[0]) year[0].form = '10-K';
  return { ...hit, ...fromFacts(facts, undefined, { cash: now[0], balance: now[1], year: year[0] }) };
}
// Peers by a wider net: the same industry in NYU Stern's grouping, closest in yearly sales, from the companies we have figures for.
let groups = null;
export function sameField(ind, list, t, n = 8) {
  const g = ind.of[t], me = list.find(c => c.t === t); if (g == null || !(me?.s > 0)) return []; const far = c => Math.abs(Math.log(c.s / me.s));
  return list.filter(c => c.t !== t && c.cik !== me.cik && c.s > 0 && ind.of[c.t] === g).sort((a, b) => far(a) - far(b)).slice(0, n).map(({ t, name, cik, s }) => ({ t, name, cik, sales: s, from: 'field', trade: ind.groups[g] }));
}
async function peers(t) {
  const base = mode === 'live' ? await helper('peers', { t }).catch(() => ({ list: [] })) : (await company(t).catch(() => ({}))).peers || { list: [] };
  try { index ??= await json('data/index.json'); groups ??= await json('data/industry.json'); const have = new Set(base.list.map(p => p.t)); return { ...base, list: [...base.list, ...sameField(groups, index.list, t).filter(p => !have.has(p.t))] }; } catch { return base; }
}
export async function lookup(what, q = {}) {
  if (what === 'status') return status();
  if (what === 'quote' && prices.ready()) { const p = await prices.quote(q.t, q.again); return { price: p.price, src: { kind: 'finnhub', label: 'Finnhub', date: p.date, at: p.at, period: '', url: '', flag: '', note: '' } }; }
  if (what === 'quote' && !helped) throw new Error('Free prices can’t be shared with everyone, so this one needs you.');
  if (what === 'peers') return peers(q.t);
  if (mode === 'live') return helper(what, q);
  if (what === 'search') return { list: search(index.list, q.q || '') };
  let why = 'This company isn’t in the free SEC set.'; if (what === 'company' && can.sec) { try { return await live(q.t); } catch (e) { why = e.message; } }
  const c = await company(q.t).catch(() => { throw new Error(why); });
  if (what === 'company' && can.sec) return { ...c, src: Object.fromEntries(Object.entries(c.src).map(([k, x]) => [k, { ...x, flag: x.flag || 'check', note: `Saved copy, because the live lookup failed: ${why.replace(/\.$/, '')}. ${x.note || ''}`.trim() }])) };
  return what === 'company' ? c : c[what];
}
