// Where the numbers come from. On the public site: SEC figures collected ahead of time in data/, so no server, key or email is involved.
// With the optional helper (npm start) and an SEC contact set: live lookups. Either way, anything missing can be typed in.
// In the Mac app: the same saved figures, plus live SEC figures. Prices come from the reader's own Finnhub key, in either place.
import { native } from './native.js';
import { prices } from './prices.js';
import { SAY } from './filings.js';
import { setRates, inDollars, homeOf } from './world.js';
import { fromFacts, latest } from './server/edgar.mjs';
import { statementPages, readStatement } from './server/statements.mjs';

let mode = null, index = null, world = null, helped = false, can = { sec: false, finnhub: false };
const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error('missing'); return r.json(); };
const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const files = new Map(), abroad = t => !!index?.list.find(c => c.t === t)?.w, company = t => { if (index && !index.list.some(c => c.t === t && !c.mine)) return Promise.reject(new Error('missing')); if (!files.has(t)) files.set(t, json(`data/${abroad(t) ? 'w' : 'c'}/${encodeURIComponent(t)}.json`).then(inDollars).catch(e => { files.delete(t); throw e; })); return files.get(t); };

async function helper(what, q) {
  const LOST = 'CCAlly’s helper isn’t running, so I can’t look anything up.'; let r;
  try { r = await fetch(`api/${what}?${new URLSearchParams(q)}`); } catch { throw new Error(LOST); }
  const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.error?.message || LOST); return j;
}
const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// US companies, then the ones from the rest of the world, which come with the exchange rates
async function start() {
  const [us, rest] = await Promise.all([json('data/index.json'), json('data/world.json').catch(() => null)]); setRates(rest?.fx); const have = new Set(us.list.flatMap(c => [c.t, c.cik])); world = (rest?.list || []).filter(c => !have.has(c.t) && !have.has(c.cik));
  index = { ...us, list: [...us.list, ...world] };
}
async function status() {
  await prices.start();
  if (local()) { try { const s = await helper('status', {}); if (s.sec) { await start().catch(() => {}); mode = 'live'; helped = s.finnhub; return { ...s, finnhub: s.finnhub || prices.ready() }; } } catch {} }
  await start(); mode = 'saved'; can = await native.status(); return { sec: true, finnhub: prices.ready(), live: can.sec, saved: index.made, count: index.list.length - world.length, away: world.length, lands: new Set(world.map(c => c.w)).size };
}
// exact ticker, exact name, then names that start with it, tickers that start with it, names that contain it
export function search(list, q) {
  const w = plain(q), up = q.trim().toUpperCase(); if (!w) return [];
  const score = c => { const n = plain(c.name); return c.t === up ? 0 : n === w ? 1 : n.startsWith(w + ' ') ? 2 : n.startsWith(w) ? 3 : c.t.startsWith(up) ? 4 : (' ' + n).includes(' ' + w) ? 5 : 9; };
  return list.map((c, i) => [score(c), i, c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || (b[2].s || 0) - (a[2].s || 0) || a[1] - b[1]).slice(0, 7).map(x => ({ ...x[2], exact: x[0] < 2 }));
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
// The reader's own key can fetch any US company's reports. The saved copy wins unless the key has a newer report.
const ageOf = d => d ? (Date.now() - Date.parse(d)) / 864e5 : Infinity;
async function keyed(t) {
  const x = await prices.filed(t), g = fromFacts(x.facts, undefined, x.pages), have = index?.list.find(c => c.t === t); if (ageOf(g.ref) > 200) throw new Error(`Finnhub’s newest report for ${t} is too old to use. Type its numbers instead.`);
  const doubt = (k, note) => { if (g.v[k] != null) { g.src[k].flag = 'check'; g.src[k].note = `${note} ${g.src[k].note || ''}`.trim(); } };
  if (x.oddDebt) { g.v.netDebt = null; g.src.netDebt = { ...g.src.netDebt, flag: 'missing', note: SAY.debt, bridge: undefined, parts: undefined }; }
  if (x.sold) ['sales', 'ebitda', 'ebit'].forEach(k => doubt(k, SAY.sold));
  if (g.v.shares != null && (x.rough || g.src.shares.tag === 'EntityCommonStockSharesOutstanding')) { g.src.shares.flag = 'check'; g.src.shares.note = SAY.shares(x.rough); if (x.rough) g.src.shares.period = 'latest count'; g.src.shares.parts?.forEach(p => { if (/cover/.test(p.label) || x.rough) p.label = 'Latest share count, from Finnhub'; }); }
  if (!have && index) index.list.push({ t, name: x.name || t, cik: x.cik, s: g.v.sales || 0, mine: 1 }); return { t, name: have?.name || x.name || t, cik: x.cik, ...g };
}
// Peers by a wider net: the same industry in NYU Stern's grouping, closest in yearly sales, from the companies we have figures for.
let groups = null;
export function sameField(ind, list, t, n = 8) {
  const at = c => ind.of[c.t] ?? c.g, me = list.find(c => c.t === t), g = me && at(me); if (g == null || !(me?.s > 0)) return []; const far = c => Math.abs(Math.log(c.s / me.s));
  return list.filter(c => c.t !== t && c.cik !== me.cik && c.s > 0 && at(c) === g).sort((a, b) => far(a) - far(b)).slice(0, n).map(({ t, name, cik, s, w }) => ({ t, name, cik, sales: s, w, from: 'field', trade: ind.groups[g] }));
}
async function peers(t) {
  const base = mode === 'live' && !abroad(t) ? await helper('peers', { t }).catch(() => ({ list: [] })) : (await company(t).catch(() => ({}))).peers || { list: [] };
  try { if (!index) await start(); groups ??= await json('data/industry.json'); const have = new Set(base.list.map(p => p.t)); return { ...base, list: [...base.list, ...sameField(groups, index.list, t).filter(p => !have.has(p.t))] }; } catch { return base; }
}
export async function lookup(what, q = {}) {
  if (what === 'status') return status();
  if (what === 'quote' && homeOf(q.t)) throw new Error(`It trades in ${homeOf(q.t).city}, which the free price service doesn’t cover.`);
  if (what === 'quote' && prices.ready()) { const p = await prices.quote(q.t, q.again); return { price: p.price, src: { kind: 'finnhub', label: 'Finnhub', date: p.date, at: p.at, period: '', url: '', flag: '', note: '' } }; }
  if (what === 'quote' && !helped) throw new Error('Free prices can’t be shared with everyone, so this one needs you.');
  if (what === 'peers') return peers(q.t);
  if (what === 'company' && abroad(q.t)) return company(q.t); // the live lookup can't read these yearly reports
  if (mode === 'live' && !abroad(q.t)) return helper(what, q);
  if (what === 'search') { const near = search(index.list, q.q || ''); if (near.length > 2 || !prices.filings() || plain(q.q || '').length < 2) return { list: near }; const more = await prices.find(q.q).catch(() => []), has = new Set(near.map(c => c.t)); return { list: [...near, ...more.filter(c => !has.has(c.t))].slice(0, 7) }; }
  if (what === 'company' && prices.filings()) { const kept = index.list.some(c => c.t === q.t && !c.mine) ? await company(q.t).catch(() => null) : null; if (!kept || ageOf(kept.ref) > 100) { try { const got = await keyed(q.t); if (!kept || got.ref > kept.ref) return got; } catch (e) { if (!kept) throw e; } } if (kept) return kept; }
  let why = native.here ? 'This company isn’t in the built-in set.' : 'This company isn’t in the built-in set. Your own free key can fetch it.'; if (what === 'company' && can.sec) { try { return await live(q.t); } catch (e) { why = e.message; } }
  const c = await company(q.t).catch(() => { throw new Error(why); });
  if (what === 'company' && can.sec) return { ...c, src: Object.fromEntries(Object.entries(c.src).map(([k, x]) => [k, { ...x, flag: x.flag || 'check', note: `Saved copy, because the live lookup failed: ${why.replace(/\.$/, '')}. ${x.note || ''}`.trim() }])) };
  return what === 'company' ? c : c[what];
}
