// Reports fetched with the reader's own key, turned into the shape the calculator reads.
import assert from 'node:assert/strict';
import { toFacts } from '../filings.js';
import { fromFacts } from '../server/edgar.mjs';
const row = (concept, value, unit = 'usd', label = concept) => ({ concept: 'us-gaap_' + concept, value, unit, label }), rep = (form, year, quarter, startDate, endDate, k, more = {}) => ({ accessNumber: form + endDate, cik: '7', form, year, quarter, startDate: startDate + ' 00:00:00', endDate: endDate + ' 00:00:00', filedDate: endDate + ' 00:00:00', report: {
  ic: [row('Revenues', 100e6 * k, 'u_usd'), row('OperatingIncomeLoss', 20e6 * k), row('NetIncomeLoss', 10e6 * k), row('WeightedAverageNumberOfDilutedSharesOutstanding', 50e6, 'u_shares'), row('WeightedAverageNumberOfSharesOutstandingBasic', 50e6, 'shares'), row('EarningsPerShareDiluted', 0.2, 'usd/share')],
  cf: [row('NetIncomeLoss', (more.profit ?? 10) * 1e6 * k), row('DepreciationDepletionAndAmortization', 5e6 * k, 'unit_standard_usd_4ggb', 'Depreciation and amortization')],
  bs: [row('CashAndCashEquivalentsAtCarryingValue', 30e6), row('ShortTermInvestments', 10e6, 'usd', 'Short-term investments'), row('CashCashEquivalentsAndShortTermInvestments', 40e6, 'usd', 'Cash, cash equivalents and short-term investments'), row('AssetsCurrent', 90e6), row('Assets', 200e6), row('LiabilitiesCurrent', 20e6), row('LongTermDebtNoncurrent', more.debt || 60e6, 'usd', 'Long-term debt'), row('Liabilities', 90e6), row('StockholdersEquity', 110e6)] } });
const A = [rep('10-K', 2025, 0, '2025-01-01', '2025-12-31', 4)], Q = (m = {}) => [rep('10-Q', 2026, 3, '2026-01-01', '2026-09-30', 3.6, m), rep('10-Q', 2025, 3, '2025-01-01', '2025-09-30', 3)], calc = x => fromFacts(x.facts, '2026-12-23', x.pages).v, near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a}, not ${b}`);
const x = toFacts(Q(), A, { shareOutstanding: 49 }), v = calc(x); near(v.sales, 460, 'last twelve months'); near(v.ebit, 92, 'EBIT'); near(v.ebitda, 115, 'EBITDA'); near(v.earn, 46, 'earnings'); near(v.netDebt, 20, 'the cash subtotal is not counted twice'); near(v.shares, 49, 'newest count'); assert.ok(!x.oddDebt && !x.rough);
assert.equal(calc(toFacts(Q({ profit: 30 }), A, {})).sales, null, 'an income statement for one quarter is not read as the year so far');
assert.ok(toFacts(Q({ debt: 160e6 }), A, {}).oddDebt, 'a debt bigger than everything owed is caught'); assert.equal(toFacts([], [], {}), null);
console.log('Own-key reports: PASS');
