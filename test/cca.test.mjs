// The template's inputs must give the template's outputs. Expected values are typed from CCA_Template.pdf.
import assert from 'node:assert/strict';
import { INPUTS, average, median, sampleTable, solveTable, show, fileBase, parseNum, solveRow, NM } from '../cca.js';
const PDF = [
  ['31,476.8', '30,712.5', '19.3x', '55.4x', '60.8x', '58.5x'], ['52,561.7', '51,308.7', '42.7x', '179.8x', '187.7x', '142.3x'], ['214,402.0', '215,469.1', '22.8x', '77.2x', '162.9x', '80.3x'],
  ['1,672,966.7', '1,708,411.0', '19.2x', '33.1x', '39.9x', '43.7x'], ['7,296.3', '7,379.3', '11.2x', '194.7x', 'NM', 'NM']], AVG = ['24.0x', '121.2x', '130.2x', '88.8x'], MED = ['21.0x', '128.5x', '162.9x', '80.3x'];
const cos = sampleTable(), t = solveTable(cos), K = ['mcap', 'ev', 'evSales', 'evEbitda', 'evEbit', 'pe']; let ok = 0; const off = [];
t.rows.forEach((r, i) => K.forEach((k, j) => { const g = show(k, r[k]); g === PDF[i][j] ? ok++ : off.push(`${cos[i].name} ${k}: ${g}, PDF ${PDF[i][j]}`); }));
K.slice(2).forEach((k, j) => { [[t.avg, AVG], [t.med, MED]].forEach(([o, e], q) => { const g = show(k, o[k]); g === e[j] ? ok++ : off.push(`${q ? 'Median' : 'Average'} ${k}: ${g}, PDF ${e[j]}`); }); });
console.log(`Template: ${ok} of 38 outputs match the PDF as printed.${off.length ? '\n  ' + off.join('\n  ') : ''}`);
// The PDF prints rounded inputs. For each output, can any unrounded input behind the printed one give the PDF's figure?
const printed = sampleTable(); printed[1].v.shares = 183.3; printed[4].v.shares = 97.7;
const reach = printed.map(c => { const lo = {}, hi = {}; for (let m = 0; m < 128; m++) { const v = {}; INPUTS.forEach((k, b) => { v[k] = c.v[k] + (m >> b & 1 ? 1 : -1) * (k === 'price' ? 0.005 : 0.05); }); const r = solveRow(v); K.forEach(k => { if (r[k] === NM) lo[k] = hi[k] = NM; else { lo[k] = Math.min(lo[k] ?? Infinity, r[k]); hi[k] = Math.max(hi[k] ?? -Infinity, r[k]); } }); } return [lo, hi]; });
const num = s => parseNum(s), can = (lo, hi, s) => s === NM ? lo === NM : num(s) + 0.05 >= lo && num(s) - 0.05 <= hi, bad = [];
reach.forEach(([lo, hi], i) => K.forEach((k, j) => { if (!can(lo[k], hi[k], PDF[i][j])) bad.push(`${cos[i].name} ${k}`); }));
K.slice(2).forEach((k, j) => { const l = reach.slice(1).map(r => r[0][k]).filter(x => x !== NM), h = reach.slice(1).map(r => r[1][k]).filter(x => x !== NM); if (!can(average(l), average(h), AVG[j])) bad.push('Average ' + k); if (!can(median(l), median(h), MED[j])) bad.push('Median ' + k); });
assert.deepEqual(bad, []);
// Taken one row at a time: does the PDF's own market cap + net debt make its EV, allowing for the rounding of all three?
const torn = PDF.map((r, i) => [cos[i].name, num(r[1]) - num(r[0]) - cos[i].v.netDebt]).filter(x => Math.abs(x[1]) > 0.151);
console.log(`Each of the 38 is within the rounding of the printed inputs. PDF rows whose own figures do not add up: ${torn.map(x => `${x[0]} EV (by ${x[1].toFixed(1)})`).join(', ') || 'none'}.`);
assert.deepEqual(torn.map(x => x[0]), ['Broadcom']);
assert.equal(solveRow({ price: 10, shares: 5, netDebt: 0, sales: 0, ebitda: -1, ebit: null, earn: 5 }).evSales, NM); assert.equal(solveRow({ price: 10, shares: 5, netDebt: 0, ebit: null }).evEbit, null);
assert.deepEqual([fileBase({ t: 'crdo' }), fileBase({ name: 'Acme / Sons' }), fileBase({ t: 'BRK.B' }), fileBase({})], ['CRDO_CCAlly', 'ACME_SONS_CCAlly', 'BRK.B_CCAlly', 'COMPANY_CCAlly']);
assert.deepEqual(['1,200', '$45', '(300)', '=2*(3+4)', '-5', ''].map(parseNum).slice(0, 5), [1200, 45, -300, 14, -5]); assert.ok(Number.isNaN(parseNum('abc')) && Number.isNaN(parseNum('')));
// numbers as other sites print them, the price range, and which day a price belongs to
{
  const { parseNum, implied, median } = await import('../cca.js'), { session, isFresh } = await import('../prices.js'), as = (raw, want, scaled = true) => assert.ok(Object.is(parseNum(raw, scaled), want) || Math.abs(parseNum(raw, scaled) - want) < 1e-6, `${raw} read as ${parseNum(raw, scaled)}`);
  as('478.83B', 478830); as('4.78T', 4780000); as('900M', 900); as('14,720,306K', 14720.306); as('\u202a\u202a−220.93 B\u202c\u202c', -220930); as('(764.3M)', -764.3); as('478,834', 478834); as('=(171.49B-158.06B)/478.83B', 13.43 / 478.83); as('$341.54', 341.54, false); as('341B', NaN, false); as('12Q', NaN); as('B', NaN);
  const v = (price, shares, netDebt, sales, ebitda, ebit, earn) => ({ v: { price, shares, netDebt, sales, ebitda, ebit, earn } });
  const two = implied([v(10, 100, 200, 1000, 100, 80, 50), v(20, 100, 0, 1000, 200, 100, 100), v(40, 100, 0, 1000, 200, 100, -5)]), eb = two.find(x => x.k === 'evEbitda'), pe = two.find(x => x.k === 'pe');
  assert.deepEqual([eb.lo, eb.mid, eb.hi], [8, 13, 18]); assert.deepEqual([pe.n, pe.lo, pe.mid], [1, 10, 10]);
  const loss = implied([v(10, 100, 200, 1000, -5, 80, 50), v(20, 100, 0, 1000, 200, 100, 100)]); assert.equal(loss.find(x => x.k === 'evEbitda').mid, null); assert.equal(implied([]).every(x => x.mid === null), true);
  const at = s => session(new Date(s)); assert.equal(at('2026-12-23T02:42:00Z'), '2026-12-22'); assert.equal(at('2026-12-25T18:00:00Z'), '2026-12-24'); assert.equal(at('2026-12-28T14:00:00Z'), '2026-12-24'); assert.ok(isFresh('2026-12-24', new Date('2026-12-26T12:00:00Z'))); assert.ok(!isFresh('2026-12-22', new Date('2026-12-23T15:00:00Z')));
  console.log('Typed numbers, price range and trading days: PASS');
}
