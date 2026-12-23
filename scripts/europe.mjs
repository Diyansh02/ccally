// Listed companies in Europe and the UK that don't report to the SEC. Used by the data scripts only. Same file in DCFella and CCAlly.
// The law there makes every listed company publish its yearly report in a form a computer can read. XBRL International, a non-profit, collects them at filings.xbrl.org and lets anyone ask for them.
// europe.json says which ticker, industry and country each one has. It is matched by name against NYU Stern's list of listed companies, and holds the ones Wikidata has a size for, biggest first.
// Both steps are automatic.
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { toUsNames, plainName } from './foreign.mjs';

const SITE = 'https://filings.xbrl.org', dayMs = 864e5;
// This site is often busy: a new connection can wait a minute, then the reading is quick. So a few are kept open and used again.
const agent = new https.Agent({ keepAlive: true, maxSockets: 4 });
const once = u => new Promise((ok, no) => { const r = https.get(u, { agent, timeout: 150000, headers: { 'User-Agent': 'CCAlly and DCFella data collector (github.com/Diyansh02)' } }, s => { if (s.statusCode !== 200) { s.resume(); return no(Object.assign(new Error(`filings.xbrl.org answered ${s.statusCode}`), { final: s.statusCode === 404 })); } const b = []; s.on('data', x => b.push(x)); s.on('end', () => { try { ok(JSON.parse(Buffer.concat(b).toString('utf8'))); } catch (e) { no(e); } }); s.on('error', no); }); r.on('timeout', () => r.destroy(new Error('filings.xbrl.org took too long'))); r.on('error', no); });
async function get(u) { for (let n = 0; ; n++) try { return await once(u); } catch (e) { if (e.final || n > 2) throw e; await new Promise(r => setTimeout(r, 3000 * (n + 1))); } }

// Its dates are moments: a year ends at midnight at the start of the next day.
const eve = t => new Date(Date.parse(t.slice(0, 10) + 'T00:00:00Z') - (/T00:00:00/.test(t) ? dayMs : 0)).toISOString().slice(0, 10), start = t => t.slice(0, 10);
export function readReport(j) {
  const facts = [], eps = [];
  for (const f of Object.values(j.facts || {})) {
    const d = f.dimensions, extra = Object.keys(d).some(k => !['concept', 'entity', 'period', 'unit', 'language'].includes(k)); if (extra || !d.unit || f.value == null || !isFinite(Number(f.value))) continue;
    const [ns, tag] = d.concept.split(':'), [a, b] = d.period.split('/'), at = { tag, std: ns === 'ifrs-full' ? ns : '', val: Number(f.value), ...(b ? { start: start(a), end: eve(b) } : { end: eve(a) }) }, u = /^iso4217:([A-Z]{3})$/.exec(d.unit)?.[1] || (/^(xbrli:)?shares$/.test(d.unit) ? 'shares' : '');
    if (u) facts.push({ ...at, u }); else if (/iso4217:[A-Z]{3}\/(xbrli:)?shares/.test(d.unit)) eps.push(at);
  }
  return { facts, eps };
}
const words = t => t.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, x => x.toUpperCase());
// Only the main statements are tagged, so every tag is a line of one of them. Wear and tear can be on two of them: take the cash flow one, or else the other, never both.
export function shapeReport({ facts, eps }, doc) {
  const seen = new Set(), row = f => ({ tag: (f.std || 'own') + '_' + f.tag, label: words(f.tag) }), rows = facts.filter(f => { const k = f.tag + !!f.start; return !seen.has(k) && seen.add(k); }), flow = rows.filter(f => f.start), WEAR = /deprec|amorti[sz]/i, NO = /grant|debt|loan|financ|borrow|cost|discount|tax|contract|accumulated|deferred|before|excluding|profit|gain/i;
  const wear = flow.filter(f => WEAR.test(f.tag) && !NO.test(f.tag)), adj = wear.filter(f => /^Adjustments/.test(f.tag)), pool = adj.length ? adj : wear, whole = pool.find(f => /Depreciation\w*Amorti[sz]ation/.test(f.tag)), use = whole ? [whole] : pool.filter(f => f.std);
  const r = toUsNames({ facts, cover: [] }, { cash: [...use, ...flow.filter(f => !WEAR.test(f.tag))].map(row), balance: rows.filter(f => !f.start).map(row) }, doc); if (!r) return null;
  // Many reports give their borrowings a vague label or tag only some of them. Then the debt would look too small, so it isn't used at all.
  const owed = rows.filter(f => !f.start && f.end === r.ref).map(f => f.tag), far = ['Bond', 'Loan', 'Other'].filter(k => owed.some(t => new RegExp(`^NoncurrentPortionOf(Noncurrent${k}|${k}Noncurrent)`).test(t))).length, says = re => owed.some(t => re.test(t) && !/Derivative|Undrawn|Revaluation|Nonfinancial/.test(t));
  const long = owed.includes('LongtermBorrowings') || far > 1 || says(/^(LongTerm|NonCurrent|Noncurrent)(?!PortionOf).*(Borrowings|Debts?)/), short = says(/^(Shortterm|ShortTerm|Current|OtherCurrent).*(Borrowings|Bonds|Loans|Debts?)/); r.thinDebt = !(long && short);
  if (whole && /Impairment/.test(whole.tag)) r.hints.ebitda = 'The report gives wear and tear and write-downs as one number, so EBITDA may be a little high.';
  // Few reports tag the number of shares. All of them tag profit for each share, so the count can be worked out from that.
  const us = r.facts.facts['us-gaap'], D = 'WeightedAverageNumberOfDilutedSharesOutstanding', year = f => f.end === r.ref && f.start && (Date.parse(f.end) - Date.parse(f.start)) / dayMs > 339, take = t => eps.find(f => year(f) && f.tag === t)?.val, own = ['ProfitLossAttributableToOrdinaryEquityHoldersOfParentEntity', 'ProfitLossAttributableToOwnersOfParent', 'ProfitLoss'].map(t => facts.find(f => year(f) && f.tag === t && f.u === r.cur)).find(Boolean), each = take('DilutedEarningsLossPerShare') ?? take('BasicAndDilutedEarningsLossPerShare') ?? take('BasicEarningsLossPerShare');
  const told = us[D]?.units.shares?.at(-1), n = own && each && own.val / each > 0 ? own.val / each : null;
  const off = each ? 0.005 / Math.abs(each) : 1; // profit for each share is printed to the cent, so a tiny one gives a rough count
  if (told && n && Math.abs(told.val / n - 1) < 0.1) return r;
  if (n > 1e5 && n < 2e11 && off <= 0.03) { us[D] = { units: { shares: [{ start: own.start, end: r.ref, val: Math.round(n), ...doc }] } }; delete us.WeightedAverageNumberOfSharesOutstandingBasic; r.hints.shares = `Worked out as profit divided by profit for each share (${each}), because the count itself isn’t tagged.${off > 0.005 ? ` That is only good to about ${Math.ceil(off * 100)}%, so look up the exact count.` : ''}`; }
  else if (!told) delete us[D];
  return r;
}

export async function collectEurope({ keep, have = new Map(), taken = new Set(), log = console.log, limit = Infinity }) {
  const who = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'europe.json'), 'utf8')), from = new Date(Date.now() - 480 * dayMs).toISOString().slice(0, 10), all = new Map(), stop = Date.now() + (Number(process.env.EUROPE_MINUTES) || 20) * 6e4; fs.mkdirSync(keep, { recursive: true }); // the site is slow, so stop after a while: the next run carries on from there
  const listing = async (filter, want) => { const page = async p => { const d = await get(`${SITE}/api/filings?page%5Bsize%5D=200&page%5Bnumber%5D=${p}&sort=fxo_id&filter=${encodeURIComponent(JSON.stringify(filter))}`); for (const x of d.data) { const a = x.attributes; if (a.json_url) want(a.fxo_id.slice(0, 20), a); } return d.meta.count; }, count = await page(1); await Promise.all(Array.from({ length: Math.ceil(count / 200) - 1 }, (_, i) => page(i + 2))); };
  await listing([{ name: 'period_end', op: 'ge', val: from }], (lei, a) => { const o = all.get(lei) || {}, was = o[a.period_end]; if (!was || (a.error_count ?? 99) < (was.error_count ?? 99) || (a.error_count === was.error_count && /-en\b/.test(a.json_url) && !/-en\b/.test(was.json_url))) all.set(lei, { ...o, [a.period_end]: a }); });
  const list = Object.keys(who).filter(lei => all.has(lei) && !taken.has(plainName(who[lei][3]))).map(lei => [lei, all.get(lei)]).slice(0, limit), out = [], why = {}; log(`${all.size} European reports, ${list.length} from listed companies we can place.`); let n = 0;
  // Some companies also send in half-year and nine-month reports. Step back to the newest one that covers a full year.
  const fullYear = raw => raw.facts.some(f => f.start && /^(Revenue|ProfitLoss)/.test(f.tag) && (Date.parse(f.end) - Date.parse(f.start)) / dayMs > 339 && (Date.parse(f.end) - Date.parse(f.start)) / dayMs < 386);
  const one = async ([lei, o], rank) => {
    const [t, g, where, name] = who[lei]; let last = 'only part-year reports';
    for (const a of Object.values(o).sort((a, b) => a.period_end < b.period_end ? 1 : -1).slice(0, 4)) {
      const id = a.sha256.slice(0, 20), q = { t, name, cik: lei, accn: id, where, field: g, form: 'yearly report', filed: String(a.published || a.date_added).slice(0, 10), rank }, file = path.join(keep, id + '.json'); let raw = null;
      try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
      if (!raw && have.get(t) === id) { out.push({ ...q, same: 1 }); return; }
      if (!raw && Date.now() > stop) { late.push(t); return; }
      try { if (!raw) { raw = readReport(await get(SITE + encodeURI(a.json_url))); fs.writeFileSync(file, JSON.stringify(raw)); if (++n % 50 === 0) log(`${n} European reports fetched`); } } catch (e) { last = e.message; continue; }
      if (!fullYear(raw)) continue;
      const url = SITE + encodeURI(a.viewer_url || a.report_url || ''), doc = { form: '20-F', filed: q.filed, accn: id, fp: 'FY', cik: lei, url }, r = shapeReport(raw, doc); if (!r) { last = 'no balance sheet'; continue; }
      const { titles, symbols, country, ...rest } = r; out.push({ ...q, ...rest, url, ratio: 1, depositary: false, europe: true }); return;
    }
    why[last] = (why[last] || 0) + 1;
  };
  const late = []; let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < list.length) { const k = i++; await one(list[k], k); } })); out.sort((a, b) => a.rank - b.rank);
  if (late.length) log(`${late.length} European companies left for the next run.`); out.late = late; log(`${out.length} European companies. Left out: ${JSON.stringify(why)}`); return out;
}
