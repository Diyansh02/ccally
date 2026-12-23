// Companies from outside the US: share ratios, renamed lines, currencies, and the collected files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shareRatio, readInstance, toUsNames } from '../scripts/foreign.mjs';
import { readReport, shapeReport } from '../scripts/europe.mjs';
import { fromFacts } from '../server/edgar.mjs';
import { setRates, readMoney, inDollars, homeOf } from '../world.js';
import { search, sameField } from '../lookup.js';
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m || ''} ${a} is not ${b}`);

// what one US share stands for
for (const [s, n] of [['each representing ten shares of the registrant’s Common Stock', 10], ['American Depositary Shares each represented by one Equity Share', 1], ['each ADS represents five (5) common shares', 5], ['each representing one-half of one Ordinary Share', 0.5], ['ten ADSs representing one ordinary share', 0.1], ['Each ADS represents 1/2 of a share', 0.5], ['each representing the right to receive 2 B shares', 2], ['every three ADSs represent two Class A ordinary shares', 2 / 3], ['American Depositary Shares, each three representing one Class A common share', 1 / 3], ['each representing five-ninths of one share of Common Stock', 5 / 9], ['two American depositary shares representing three Class A ordinary share', 1.5], ['Common Shares, without par value', null]]) assert.equal(shareRatio(s), n, s);

// a small made-up report under international rules, in euros, with 5 ordinary shares to a US one
const ctx = (id, a, b, dim = '') => `<context id="${id}"><entity><identifier scheme="x">1</identifier>${dim ? `<segment><xbrldi:explicitMember dimension="a:b">${dim}</xbrldi:explicitMember></segment>` : ''}</entity><period>${b ? `<startDate>${a}</startDate><endDate>${b}</endDate>` : `<instant>${a}</instant>`}</period></context>`, f = (t, c, v, u = 'e') => `<ifrs-full:${t} contextRef="${c}" unitRef="${u}" decimals="-6">${v}</ifrs-full:${t}>`;
const xml = `<xbrl>${ctx('y', '2025-01-01', '2025-12-31')}${ctx('i', '2025-12-31')}${ctx('s', '2025-01-01', '2025-12-31', 'x:PartMember')}<unit id="e"><measure>iso4217:EUR</measure></unit><unit id="n"><measure>shares</measure></unit><unit id="d"><measure>iso4217:USD</measure></unit>
${f('Revenue', 'y', 1000e6)}${f('Revenue', 's', 700e6)}${f('Revenue', 'y', 1100e6, 'd')}${f('ProfitLossFromOperatingActivities', 'y', 200e6)}${f('ProfitLossAttributableToOwnersOfParent', 'y', 150e6)}${f('AdjustmentsForDepreciationAndAmortisationExpense', 'y', 50e6)}${f('Assets', 'i', 3000e6)}${f('CashAndCashEquivalents', 'i', 100e6)}${f('LongtermBorrowings', 'i', 400e6)}${f('AdjustedWeightedAverageShares', 'y', 500000, 'n')}
<dei:EntityCommonStockSharesOutstanding contextRef="i" unitRef="n">495000000</dei:EntityCommonStockSharesOutstanding></xbrl>`;
const faces = { cash: [{ tag: 'ifrs-full_AdjustmentsForDepreciationAndAmortisationExpense', label: 'Depreciation and amortisation' }], balance: [['Assets', 'Total assets'], ['LongtermBorrowings', 'Borrowings'], ['LeaseLiabilities', 'Lease liabilities']].map(([t, label]) => ({ tag: 'ifrs-full_' + t, label })) };
const doc = { form: '20-F', filed: '2026-03-01', accn: '0000000001-26-000001', fp: 'FY', cik: 1, url: 'https://www.sec.gov/x' }, R = toUsNames(readInstance(xml), faces, doc), got = fromFacts(R.facts, '2026-12-22', R.pages);
assert.equal(R.cur, 'EUR'); near(got.v.sales, 1000, 'whole group, own currency'); near(got.v.ebit, 200); near(got.v.ebitda, 250); near(got.v.earn, 150); near(got.v.netDebt, 300); near(got.v.shares, 500, 'thousands put right'); assert.ok(R.hints.shares);
const noted = fromFacts(toUsNames(readInstance(xml.replace('</xbrl>', f('LeaseLiabilities', 'i', 80e6) + '</xbrl>')), faces, doc).facts, '2026-12-22', toUsNames(readInstance(xml.replace('</xbrl>', f('LeaseLiabilities', 'i', 80e6) + '</xbrl>')), faces, doc).pages); near(noted.v.netDebt, 380, 'leases printed on the balance sheet count as debt');

// a cover with a typing mistake loses to two counts that agree with each other, as in Alibaba's report
const plain = xml.replace('decimals="-6">500000<', 'decimals="-6">500000000<'), shares = x => { const r = toUsNames(readInstance(x), faces, doc); return fromFacts(r.facts, '2026-12-22', r.pages).v.shares; };
near(shares(plain.replace('>495000000<', '>49500000<').replace('</xbrl>', f('NumberOfSharesOutstanding', 'i', 495e6, 'n') + '</xbrl>')), 500, 'mistyped cover');
near(shares(plain.replace('>495000000<', '>800000000<')), 800, 'many new shares by the end of the year');

// a European report: the same facts in another shape, dates that end at midnight, and no share count, only profit for each share
const eu = (extra = {}, end = '2026-01-01') => { const at = `${end}T00:00:00`, yr = `2025-01-01T00:00:00/${at}`, x = (t, v, period = yr, unit = 'iso4217:EUR', more = {}) => ({ value: String(v), dimensions: { concept: 'ifrs-full:' + t, entity: 'x', period, unit, ...more } }), v = { Revenue: 1000e6, ProfitLossFromOperatingActivities: 200e6, ProfitLossAttributableToOwnersOfParent: 150e6, AdjustmentsForDepreciationAndAmortisationExpense: 50e6, eps: 3, ...extra };
  return { facts: { a: x('Revenue', v.Revenue), part: x('Revenue', 700e6, yr, 'iso4217:EUR', { 'x:Part': 'x:A' }), b: x('ProfitLossFromOperatingActivities', v.ProfitLossFromOperatingActivities), c: x('ProfitLossAttributableToOwnersOfParent', v.ProfitLossAttributableToOwnersOfParent), d: x('AdjustmentsForDepreciationAndAmortisationExpense', 50e6), e: x('DilutedEarningsLossPerShare', v.eps, yr, 'iso4217:EUR/xbrli:shares'), f: x('Assets', 3000e6, at), g: x('CashAndCashEquivalents', 100e6, at), h: x('LongtermBorrowings', 400e6, at) } }; };
const euro = (...a) => { const r = shapeReport(readReport(eu(...a)), doc); return { r, ...fromFacts(r.facts, '2026-12-22', r.pages) }; }, E = euro();
assert.equal(E.r.cur, 'EUR'); assert.equal(E.r.ref, '2025-12-31', 'midnight belongs to the day before'); near(E.v.sales, 1000, 'not the part'); near(E.v.ebitda, 250); near(E.v.netDebt, 300); near(E.v.shares, 50, 'profit divided by profit a share'); assert.match(E.r.hints.shares, /Worked out/);
assert.equal(euro({ ProfitLossAttributableToOwnersOfParent: 5e6, eps: 0.03 }).v.shares ?? null, null, 'too rough to state');
assert.deepEqual(homeOf('AIR.PA'), { city: 'Paris', cur: 'EUR' }); assert.equal(homeOf('BRK.B'), null); assert.equal(homeOf('TM'), null);
const places = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../scripts/europe.json'), 'utf8')); assert.equal(new Set(Object.values(places).map(x => x[0])).size, Object.keys(places).length, 'one report a company'); for (const [lei, [t]] of Object.entries(places)) { assert.match(lei, /^[A-Z0-9]{20}$/); assert.ok(homeOf(t), t); }

// money typed or reported in another currency
assert.equal(readMoney('€5'), null, 'no rates yet'); setRates({ on: '2026-12-22', usd: { USD: 1, EUR: 1.1, GBP: 1.3, JPY: 0.006 } });
for (const [s, text, rate] of [['€341.5', '341.5', 1.1], ['341.5 EUR', '341.5', 1.1], ['4,210p', '4,210', 0.013], ['4210 GBp', '4210', 0.013], ['£42', '42', 1.3], ['¥2,500', '2,500', 0.006], ['=(€3B-€1B)', '=(3B-1B)', 1.1], ['$5', '$5', 1], ['478.83B', '478.83B', 1]]) { const m = readMoney(s); assert.equal(m.text, text, s); near(m.rate, rate, s); }
assert.equal(readMoney('€3+£2'), null); assert.equal(readMoney('€5+$3'), null); assert.match(readMoney('€10').note, /1 EUR = \$1\.1/);
const usd = inDollars({ cur: 'EUR', ...got }); near(usd.v.sales, 1100); near(usd.v.shares, 500); near(usd.src.ebitda.bridge[0][1], 220); near(usd.v.ebitda / usd.v.sales, got.v.ebitda / got.v.sales); assert.throws(() => inDollars({ cur: 'XXX', ...got }));

// the collected files
const dir = path.resolve(import.meta.dirname, '../data'), read = p => JSON.parse(fs.readFileSync(path.join(dir, p), 'utf8')), W = read('world.json'), US = read('index.json').list, ind = read('industry.json'), KEYS = ['shares', 'netDebt', 'sales', 'ebitda', 'ebit', 'earn']; let full = 0;
assert.match(W.fx.on, /^\d{4}-\d\d-\d\d$/); near(W.fx.usd.USD, 1); assert.ok(W.fx.usd.EUR > 0.7 && W.fx.usd.EUR < 1.7 && W.fx.usd.JPY < 0.02); assert.ok(W.list.length > 150); assert.equal(fs.readdirSync(path.join(dir, 'w')).length, W.list.length);
for (const r of W.list) {
  const raw = fs.readFileSync(path.join(dir, 'w', `${r.t}.json`), 'utf8'), c = JSON.parse(raw); assert.equal(c.t, r.t); assert.ok(W.fx.usd[c.cur], `${r.t}: no rate for ${c.cur}`); assert.ok(r.w, `${r.t}: no country`); assert.ok(!US.some(u => u.t === r.t), `${r.t}: listed twice`);
  assert.ok(!/finnhub/i.test(raw) && !('price' in c.v) && !/\S+@\S+\.\S+/.test(raw), `${r.t}: something that must not be published`);
  for (const k of KEYS) { if (c.v[k] == null) assert.equal(c.src[k].flag, 'missing', r.t + k); else { assert.ok(Number.isFinite(c.v[k])); assert.match(c.src[k].url, /^https:\/\/(www\.sec\.gov|filings\.xbrl\.org)\//); } } if (KEYS.every(k => c.v[k] != null)) full++;
}
const list = [...US, ...W.list]; assert.equal(search(list, 'toyota')[0].t, 'TM'); assert.ok(search(list, 'TM')[0].exact); assert.ok(sameField(ind, list, 'TM').some(p => !p.w) && sameField(ind, list, 'TM').length > 3, 'Toyota has US peers too'); assert.ok(US.filter(c => sameField(ind, list, c.t).some(p => p.w)).length > US.length * 0.3, 'US companies get peers from abroad');
console.log(`World companies: PASS (${W.list.length} from ${new Set(W.list.map(c => c.w)).size} places, ${full} with all six figures, rates of ${W.fx.on})`);
