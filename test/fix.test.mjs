// Thousands of broken tables: is each mistake visible, provable from the file, and the only thing wrong on its row?
import assert from 'node:assert/strict';
import { INPUTS, MULTS, NM, solveRow, show } from '../cca.js';
import { LEVELS, newGame, solve, repair, parseAnswer, giveUp, score, FLOWS } from '../fix-game.js';
const N = 1500, seen = {}; let games = 0;
for (let level = 1; level <= 4; level++) for (let seed = 1; seed <= N; seed++) {
  const at = `level ${level} seed ${seed}: `, g = newGame(level, seed), T = g.truth.map(c => solveRow(c.v)), S = solve(g.cos, g.flaws); games++;
  assert.equal(g.errors.length, LEVELS[level - 1].n, at); assert.equal(new Set(g.errors.map(e => e.i)).size, g.errors.length, at + 'one mistake a company'); assert.equal(new Set(g.cos.map(c => c.name)).size, g.cos.length, at + 'names');
  g.truth.forEach((c, i) => { // the file proves the truth
    const f = c.file, L = Object.fromEntries(FLOWS.map(k => [k, f.flow[k].year + f.flow[k].now - f.flow[k].then])), near = (a, b, w) => assert.ok(Math.abs(a - b) < 0.0501, at + w + ` ${a} ${b}`);
    near(c.v.sales, L.sales, 'sales'); near(c.v.ebit, L.ebit, 'ebit'); near(c.v.earn, L.earn, 'earn'); near(c.v.ebitda, f.flow.ebit.ltm + f.flow.da.ltm, 'ebitda'); near(c.v.netDebt, f.debt - f.cash, 'debt'); near(c.v.shares, f.shares, 'shares'); assert.equal(c.v.price, f.price); assert.ok(T[i].mcap > 0 && T[i].ev > 0, at + 'positive');
    const e = g.errors.find(x => x.i === i), diff = [...INPUTS, 'mcap', 'ev', ...MULTS].filter(k => show(k, INPUTS.includes(k) ? g.cos[i].v[k] : S.rows[i][k]) !== show(k, INPUTS.includes(k) ? c.v[k] : T[i][k]));
    if (!e || e.kind === 'peer') assert.deepEqual(diff, [], at + 'a clean row is clean'); else { assert.ok(diff.includes(e.k), at + e.kind + ' can be seen'); assert.ok(g.cols.includes(e.k), at + 'column shown'); }
  });
  for (const e of g.errors) { seen[e.kind] = (seen[e.kind] || 0) + 1; assert.ok(!/undefined|NaN/.test(e.why + e.hint), at + e.why); if (e.kind === 'peer') continue; if (e.right !== NM) assert.ok(!repair(g, e.i, e.k, e.right * 1.2 + 1).ok, at + 'a wrong answer is refused'); }
  g.misses = 0; g.errors.forEach(e => { e.tries = 0; });
  // the printed right answer, typed as a person would read it, is accepted
  for (const e of g.errors) { const a = e.kind === 'peer' ? 'out' : parseAnswer(show(e.k, e.right)), r = repair(g, e.i, e.k, a); assert.ok(r.ok, at + e.kind + ' ' + show(e.k, e.right) + ' ' + r.say); }
  assert.equal(score(g), 100, at); assert.deepEqual(g.flaws, {}, at);
  const after = solve(g.cos, g.flaws); g.truth.forEach((c, i) => INPUTS.forEach(k => assert.ok(Math.abs(c.v[k] - g.cos[i].v[k]) < 1e-9, at + 'repaired'))); MULTS.forEach(k => assert.ok(after.avg[k] === NM || after.avg[k] > 0, at + k));
}
const g = newGame(4, 5); g.errors.forEach(e => giveUp(g, e)); assert.equal(score(g), 0);
for (const [s, v] of [['200 + 130 - 90', 240], ['(1,234.5)', -1234.5], ['nm', NM], ['12.5x', 12.5], ['=100/8', 12.5], ['-5', -5], ['abc', null], ['1/0', null], ['2*(3+4)', 14], ['', null], ['3+', null]]) assert.equal(parseAnswer(s), v, s);
console.log(`Fix the table: PASS (${games} tables; mistakes planted: ${Object.entries(seen).map(x => x.join(' ')).join(', ')})`);
