// The practice game: builds a correct table of made-up companies, breaks it in known places, and marks the repairs.
// Rules that keep it fair: every mistake has one right answer that the company's file proves, and no company has more than one mistake.
import { INPUTS, MULTS, NM, has, solveRow, average, median, show } from './cca.js';

export const LEVELS = [
  { name: 'Warm-up', n: 1, peers: 3, kinds: ['debt', 'nm', 'units', 'peer'], cols: ['price', 'shares', 'mcap', 'netDebt', 'ev', 'ebitda', 'earn', 'evEbitda', 'pe'] },
  { name: 'Easy', n: 2, peers: 4, kinds: ['debt', 'nm', 'units', 'peer', 'cash', 'basic'], cols: ['price', 'shares', 'mcap', 'netDebt', 'ev', 'sales', 'ebitda', 'earn', 'evSales', 'evEbitda', 'pe'] },
  { name: 'Tricky', n: 3, peers: 5, kinds: ['debt', 'nm', 'units', 'peer', 'cash', 'basic', 'period', 'mixed', 'da'], cols: ['price', 'shares', 'mcap', 'netDebt', 'ev', 'sales', 'ebitda', 'ebit', 'earn', 'evSales', 'evEbitda', 'evEbit', 'pe'] },
  { name: 'Hard', n: 4, peers: 6, hidden: true, build: true, kinds: ['debt', 'nm', 'units', 'peer', 'cash', 'basic', 'period', 'mixed', 'da'], cols: ['price', 'shares', 'mcap', 'netDebt', 'ev', 'sales', 'ebitda', 'ebit', 'earn', 'evSales', 'evEbitda', 'evEbit', 'pe'] },
];
const TRADES = [
  ['coffee shops', ['Bean and Bramble', 'Mugwort Coffee', 'Slow Spoon', 'Owl and Oat', 'Kettlemoth', 'Tin Robin Cafés', 'Half Past Latte', 'Crumb Harbour'], 'Runs coffee shops.'],
  ['gyms', ['Burpee Barn', 'Iron Pudding', 'Sweat Sparrow', 'Plank Parade', 'Wobble Works', 'Two Left Feet Fitness', 'Kettlebelle', 'Rowdy Otter Gyms'], 'Runs a chain of gyms.'],
  ['toy makers', ['Wooden Whale', 'Pocket Giraffe', 'Marble Mischief', 'Tumblebug Toys', 'Kite and Kaboodle', 'Button Badger', 'Paper Pirate', 'Wind-up Walrus'], 'Designs and sells toys.'],
  ['bicycle makers', ['Pedal Pigeon', 'Spokes and Daughters', 'Gravel Goose', 'Velvet Saddle', 'Tandem Turtle', 'Chainlink Charlie', 'Downhill Duck', 'Bell and Basket'], 'Makes bicycles.'],
  ['pet food makers', ['Biscuit and Bark', 'Whisker Pantry', 'Good Boy Grains', 'Purrfect Plate', 'Tail Wag Foods', 'The Hungry Hamster', 'Kibble Kingdom', 'Nibble Nook'], 'Makes food for pets.'],
];
const STRANGERS = [['Deep Rust Drilling', 'Rents out oil rigs at sea.'], ['Quantum Noodle Chips', 'Designs computer chips.'], ['Moonlit Molecules', 'Tests new medicines. None are on sale yet.'], ['Granite Umbrella', 'Sells home insurance.'], ['Longhaul Lemur', 'Flies cargo planes.']];

// small seeded generator, so a table can be made again from its number
const dice = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
export const FLOWS = ['sales', 'ebit', 'da', 'earn'];

function company(R, name, does, { loss, k = 1, hot = 1 }) {
  const between = (a, b) => a + R() * (b - a), sales = r1(between(400, 2400) * k), da = r1(sales * between(0.03, 0.06)), ebit = r1(sales * (loss ? -between(0.07, 0.11) : between(0.1, 0.18)));
  const debt = r1(sales * between(0.35, 0.8)), cash = r1(sales * between(0.08, 0.25)), earn = r1(loss ? ebit - debt * 0.06 : (ebit - debt * 0.05) * 0.78), basic = r1(between(40, 260)), shares = r1(basic * between(1.05, 1.12));
  const ev = (loss ? sales * between(0.7, 1.1) : (ebit + da) * between(8, 13)) * hot, price = Math.max(2, r2((ev - debt + cash) / shares)), grow = between(1.12, 1.3);
  // last full year, this half, same half last year: the twelve months must come out exactly
  const flow = {}; for (const f of FLOWS) { const t = { sales, da, ebit, earn }[f], year = r1(t / grow), then = r1(year * between(0.44, 0.52)); flow[f] = { ltm: t, year, then, now: r1(t - year + then) }; }
  return { name, does, file: { price, basic, shares, debt, cash, flow, unit: 1 }, v: { price, shares, netDebt: r1(debt - cash), sales, ebitda: r1(ebit + da), ebit, earn } };
}

export function solve(cos, flaws = {}) { // flaws: computed cells that use the wrong formula, by row
  const rows = cos.map((c, i) => {
    const o = solveRow(c.v), f = flaws[i]; if (f === 'debt') { o.ev = o.mcap; const S = { evSales: 'sales', evEbitda: 'ebitda', evEbit: 'ebit' }; for (const m in S) o[m] = c.v[S[m]] > 0 ? o.ev / c.v[S[m]] : NM; }
    if (f === 'nm') o.pe = o.mcap / c.v.earn; if (f === 'mixed') o.pe = o.ev / c.v.earn; return o;
  });
  const peers = rows.filter((_, i) => i && !cos[i].gone), sum = f => Object.fromEntries(MULTS.map(k => { const n = peers.map(r => r[k]).filter(has); return [k, n.length ? f(n) : NM]; }));
  return { rows, avg: sum(average), med: sum(median) };
}

const f1 = v => show('sales', v), OWN = { sales: 'Sales', ebitda: 'EBITDA', ebit: 'EBIT', earn: 'Earnings' };
// Each kind: can it go here, how to break it, what the right answer is, two hints, and why it matters.
const KINDS = {
  debt: { ok: c => c.v.netDebt / solveRow(c.v).mcap > 0.04, plant: (c, i, g) => { g.flaws[i] = 'debt'; return { k: 'ev', right: solveRow(c.v).ev }; }, hint: 'Does every enterprise value include the debt?', why: (c, e) => `EV was just the market cap. Add net debt of $${f1(c.v.netDebt)}M and it’s $${f1(e.right)}M. Without it, a company with loans looks cheaper than it is.` },
  nm: { loss: true, ok: c => c.v.earn < 0, plant: (c, i, g) => { g.flaws[i] = 'nm'; return { k: 'pe', right: NM }; }, hint: 'Is there a multiple that can’t mean anything?', why: () => 'The company lost money, so its P/E means nothing. It should say NM, and the average should skip it.' },
  units: { ok: () => true, plant: (c, i, g, R) => { const k = R() < 0.5 && g.cols.includes('sales') ? 'sales' : 'ebitda', right = c.v[k]; c.file.unit = 1000; c.v[k] = r1(right * 1000); return { k, right }; }, hint: 'Read down each column. Is one number far too big?', why: (c, e) => `The report is in thousands, and the table is in millions. Divide by 1,000 and you get ${f1(e.right)}.` },
  peer: { peer: true, ok: () => true, plant: c => ({ k: 'name', right: 'out', name: c.name }), hint: 'Do all of these companies do the same thing?', why: c => `${c.does} That’s a different business with different growth and risks, so its multiples pull the average away.` },
  cash: { ok: c => c.file.cash / c.file.debt > 0.08, plant: (c, i) => { const right = c.v.netDebt; c.v.netDebt = r1(c.file.debt + c.file.cash); return { k: 'netDebt', right }; }, hint: 'Cash makes net debt smaller. Did it, everywhere?', why: (c, e) => `Cash was added to the debt. Take it away: ${f1(c.file.debt)} − ${f1(c.file.cash)} = ${f1(e.right)}.` },
  basic: { ok: () => true, plant: c => { const right = c.v.shares; c.v.shares = c.file.basic; return { k: 'shares', right }; }, hint: 'Which share count does the table ask for?', why: (c, e) => `That was the basic count. The column asks for diluted shares, which are ${f1(e.right)}M. Everyone has to be counted the same way.` },
  period: { ok: () => true, plant: (c, i, g, R) => { const k = R() < 0.5 ? 'sales' : 'ebit', right = c.v[k]; c.v[k] = c.file.flow[k].year; return { k, right }; }, hint: 'Is every number from the last twelve months?', why: (c, e) => { const x = c.file.flow[e.k]; return `That was last year’s number. The last twelve months are ${f1(x.year)} + ${f1(x.now)} − ${f1(x.then)} = ${f1(e.right)}. Old numbers make a growing company look dearer.`; } },
  mixed: { ok: c => c.v.earn > 0 && c.v.netDebt / solveRow(c.v).mcap > 0.05, plant: (c, i, g) => { g.flaws[i] = 'mixed'; return { k: 'pe', right: solveRow(c.v).pe }; }, hint: 'Earnings belong to the owners. Which price goes with them?', why: (c, e) => `This was EV ÷ earnings. Earnings belong to the owners, so use market cap: ${show('mcap', solveRow(c.v).mcap)} ÷ ${f1(c.v.earn)} = ${show('pe', e.right)}.` },
  da: { ok: c => c.v.ebit > 0, plant: c => { const right = c.v.ebitda; c.v.ebitda = c.v.ebit; return { k: 'ebitda', right }; }, hint: 'Compare EBITDA with EBIT, row by row.', why: (c, e) => `EBITDA was the same as EBIT. Add back depreciation and amortization: ${f1(c.v.ebit)} + ${f1(c.file.flow.da.ltm)} = ${f1(e.right)}.` },
};

export function newGame(level, seed) {
  const L = LEVELS[level - 1], R = dice(seed * 97 + level), pick = a => a.splice(Math.floor(R() * a.length), 1)[0], [trade, names, does] = TRADES[Math.floor(R() * TRADES.length)], pool = [...names];
  const kinds = [], left = [...L.kinds]; while (kinds.length < L.n) kinds.push(pick(left));
  const lossRows = kinds.includes('nm') ? 1 : L.peers > 3 && R() < 0.5 ? 1 : 0; // sometimes an honest loss, correctly shown as NM
  const cos = Array.from({ length: L.peers + 1 }, (_, i) => company(R, pick(pool), does, { loss: i === L.peers && lossRows }));
  const free = cos.map((_, i) => i), g = { level, seed, trade, cols: L.cols, cos, flaws: {}, errors: [], build: !!L.build, hidden: !!L.hidden };
  // the pickiest mistakes choose their company first
  for (const kind of kinds.sort((a, b) => (KINDS[b].loss ? 2 : KINDS[b].peer ? 1 : 0) - (KINDS[a].loss ? 2 : KINDS[a].peer ? 1 : 0))) {
    const K = KINDS[kind], can = free.filter(i => (kind === 'peer' ? i && cos[i].v.earn > 0 : K.ok(cos[i])) && !(K.loss && !i)); if (!can.length) return newGame(level, seed + 7919);
    const i = can[Math.floor(R() * can.length)]; free.splice(free.indexOf(i), 1);
    if (kind === 'peer') { const [n, d] = STRANGERS[Math.floor(R() * STRANGERS.length)]; cos[i] = company(R, n, d, { k: 1.4, hot: 3.2 }); }
    const e = K.plant(cos[i], i, g, R); g.errors.push({ kind, i, ...e, hint: K.hint, why: K.why(cos[i], e), tries: 0, hints: 0, done: '' });
  }
  g.errors.sort((a, b) => a.i - b.i);
  // a table without its mistakes: what every cell should say
  g.truth = cos.map((c, i) => { const v = { ...c.v }, e = g.errors.find(x => x.i === i); if (e && INPUTS.includes(e.k)) v[e.k] = e.right; return { ...c, v }; });
  // some correct companies also report in thousands, so the label alone gives nothing away
  if (level > 2) cos.forEach((c, i) => { if (!g.errors.some(e => e.i === i) && R() < 0.4) c.file.unit = 1000; });
  return g;
}

// what the player typed: a number, a small sum like 200 + 130 - 90, or NM
export function parseAnswer(raw) {
  const s = String(raw).trim().replace(/^=/, ''); if (/^n\.?\s*m\.?$|^not meaningful$/i.test(s)) return NM;
  const t = s.replace(/[$,\s]/g, '').replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/x$/i, '').replace(/m$/i, ''); if (!t || !/^[\d.+\-*/()]+$/.test(t)) return null;
  if (/^\([\d.]+\)$/.test(t)) return -parseFloat(t.slice(1)); // (120.5) is how a table writes a minus
  let p = 0; const atom = () => { if (t[p] === '-') { p++; return -atom(); } if (t[p] === '(') { p++; const v = sum(); if (t[p++] !== ')') throw 0; return v; } const m = /^(\d+\.?\d*|\.\d+)/.exec(t.slice(p)); if (!m) throw 0; p += m[0].length; return parseFloat(m[0]); };
  const term = () => { let v = atom(); while (t[p] === '*' || t[p] === '/') v = t[p++] === '*' ? v * atom() : v / atom(); return v; }, sum = () => { let v = term(); while (t[p] === '+' || t[p] === '-') v = t[p++] === '+' ? v + term() : v - term(); return v; };
  try { const v = sum(); return p === t.length && isFinite(v) ? v : null; } catch { return null; }
}
const close = (k, a, b) => a === NM || b === NM ? a === b : Math.abs(a - b) <= (MULTS.includes(k) ? 0.0501 : Math.max(0.0501, Math.abs(b) * 0.0005));

// one repair. answer: a number, NM, or 'out' for taking a company out of the table
export function repair(g, i, k, answer) {
  const e = g.errors.find(x => x.i === i && !x.done), now = solve(g.cos, g.flaws).rows[i], cell = q => INPUTS.includes(q) ? g.cos[i].v[q] : now[q];
  if (answer === 'out') { if (e?.kind === 'peer') { e.done = 'fixed'; g.cos[i].gone = true; return { ok: true, e }; } miss(g, e); return { say: i ? `${g.cos[i].name} does the same thing as the others, so it can stay.` : 'That’s the company we’re valuing. It has to stay.' }; }
  if (e?.kind === 'peer') { miss(g, e); return { say: 'The numbers on this row match its file. Look at what the company does.' }; }
  if (e && e.k === k) {
    if (!close(k, answer, e.right)) { miss(g, e); return { near: true, say: e.right === NM ? 'Right cell. But does a loss give you a multiple at all?' : answer === NM ? 'Right cell. There is a real number for this one.' : 'You found a broken cell. That’s not the number I get, though. Check the file again.' }; }
    e.done = 'fixed'; if (INPUTS.includes(k)) g.cos[i].v[k] = e.right; else delete g.flaws[i]; return { ok: true, e };
  }
  const t = solveRow(g.truth[i].v), right = INPUTS.includes(k) ? g.truth[i].v[k] : t[k], same = close(k, cell(k), right);
  if (e && !same) return { follows: true, say: 'Good eye, but this one only looks wrong because of another cell on its row. Fix that, and this follows.' };
  miss(g, e); return { say: close(k, answer, right) ? 'That’s what it says already, and it’s right.' : 'This one is right as it is. It matches the file.' };
}
function miss(g, e) { g.misses = (g.misses || 0) + 1; if (e) e.tries++; }
export function giveUp(g, e) { e.done = 'shown'; if (e.kind === 'peer') g.cos[e.i].gone = true; else if (INPUTS.includes(e.k)) g.cos[e.i].v[e.k] = e.right; else delete g.flaws[e.i]; }
// 100 points shared between the mistakes. A hint costs a quarter of that mistake, a wrong try 5 points.
export function score(g) { const each = 100 / g.errors.length, got = g.errors.reduce((s, e) => s + (e.done === 'fixed' ? each * (1 - 0.25 * Math.min(2, e.hints)) : 0), 0); return Math.max(0, Math.round(got - 5 * Math.min(8, g.misses || 0))); }
