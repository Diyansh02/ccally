// The whole of the maths: one row per company, the target first, peers after it. Figures in $ millions except price.
export const INPUTS = ['price', 'shares', 'netDebt', 'sales', 'ebitda', 'ebit', 'earn'];
export const MULTS = ['evSales', 'evEbitda', 'evEbit', 'pe'];
export const LABEL = { price: 'Price', shares: 'Diluted shares', mcap: 'Market cap', netDebt: 'Net debt', ev: 'EV', sales: 'Sales', ebitda: 'EBITDA', ebit: 'EBIT', earn: 'Earnings', evSales: 'EV/Sales', evEbitda: 'EV/EBITDA', evEbit: 'EV/EBIT', pe: 'P/E' };
export const MAX_ROWS = 11;
export const NM = 'NM';
export const has = v => typeof v === 'number' && isFinite(v);

// null means a number is still missing. 'NM' means the sum can be done but would mean nothing.
const over = (top, under) => !has(top) || !has(under) ? null : under > 0 ? top / under : NM;
export function solveRow(v) {
  const mcap = has(v.price) && has(v.shares) ? v.price * v.shares : null, ev = has(mcap) && has(v.netDebt) ? mcap + v.netDebt : null;
  return { mcap, ev, evSales: over(ev, v.sales), evEbitda: over(ev, v.ebitda), evEbit: over(ev, v.ebit), pe: over(mcap, v.earn) };
}
export const average = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
export function median(a) { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }

// Average and Median read the peers only. The target is what we are trying to judge, so it stays out.
export function solveTable(cos) {
  const rows = cos.map(c => solveRow(c.v)), avg = {}, med = {};
  for (const k of MULTS) {
    const all = rows.slice(1).map(r => r[k]), n = all.filter(has);
    avg[k] = n.length ? average(n) : all.includes(NM) ? NM : null; med[k] = n.length ? median(n) : avg[k];
  }
  return { rows, avg, med };
}

// What one share of the target would sell for if the market priced it like its peers. With four peers or more the ends are the middle half, so one wild peer can't stretch them.
export const UNDER = { evSales: 'sales', evEbitda: 'ebitda', evEbit: 'ebit', pe: 'earn' };
const cut = (s, q) => { const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (p - i) * ((s[i + 1] ?? s[i]) - s[i]); };
export function implied(cos) {
  const v = cos[0]?.v || {}, rows = cos.slice(1).map(c => solveRow(c.v));
  return MULTS.map(k => {
    const m = rows.map(r => r[k]).filter(has).sort((a, b) => a - b), base = v[UNDER[k]], ok = m.length && has(base) && base > 0 && v.shares > 0 && (k === 'pe' || has(v.netDebt));
    const per = x => (x * base - (k === 'pe' ? 0 : v.netDebt)) / v.shares, half = m.length > 3;
    return { k, n: m.length, lo: ok ? per(half ? cut(m, 0.25) : m[0]) : null, mid: ok ? per(median(m)) : null, hi: ok ? per(half ? cut(m, 0.75) : m.at(-1)) : null };
  });
}

// Making a formatter is slow and every cell needs one, so each is made once.
const formats = {}, format = d => formats[d] ||= new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
// Rounds the way a spreadsheet does: halves go up, and 2154690.4999999997 is a half.
export function fixed(v, d) { const p = 10 ** d, n = Math.round(Number((Math.abs(v) * p).toPrecision(14))) / p; return format(d).format(n); }
const paren = (v, d) => { const t = fixed(v, d); return v < 0 && /[1-9]/.test(t) ? `(${t})` : t; };
export const show = (k, v) => v == null ? '' : v === NM ? NM : MULTS.includes(k) ? (v < 0 ? '-' : '') + fixed(v, 1) + 'x' : paren(v, k === 'price' ? 2 : 1);

// CCA_Template.pdf, as printed. Two share counts are printed rounded, so they are worked back from the PDF's own market cap.
const T = (name, t, v, note = {}) => ({ id: 's-' + t, name, t, v: Object.fromEntries(INPUTS.map((k, i) => [k, v[i]])), src: Object.fromEntries(INPUTS.map(k => [k, { kind: 'sample', label: 'Sample table', date: '', note: note[k] || 'An example figure with no date. Not current, so don’t rely on it.' }])) });
const back = (shown, full) => ({ shares: `The sample prints ${shown}. ${full} is worked back from the market cap it shows.` });
export const sampleTable = () => [
  T('CREDO TECH', 'CRDO', [167.43, 188.0, -764.3, 1591.0, 554.7, 505.0, 538.3]),
  T('Astera Labs', 'ALAB', [286.69, 183.3398, -1253.0, 1201.9, 285.4, 273.4, 369.5], back('183.3', '183.3398')),
  T('Marvell Technology', 'MRVL', [244.5, 876.9, 1067.0, 9450.0, 2790.0, 1322.9, 2670.1]),
  T('Broadcom', 'AVGO', [342.33, 4887.0, 35444.0, 89104.0, 51578.0, 42814.0, 38265.0]),
  T('MaxLinear', 'MXL', [74.67, 97.7139, 83.0, 660.5, 37.9, -6.1, -29.4], back('97.7', '97.7139')),
];

// "BRK.B" stays BRK.B, a company with no ticker uses its name.
export function fileBase(co) {
  const n = String(co?.t || co?.name || '').toUpperCase().replace(/[^A-Z0-9.\-]+/g, '_').replace(/^[._-]+|[._-]+$/g, '');
  return `${n || 'COMPANY'}_CCAlly`;
}

// Accepts 1,200  $45  (300)  and small sums such as =17000*1.08. With scaled on, also 478.83B, 900M, 4.78T and 1,200K, turned into millions.
const SCALE = { k: 1e-3, m: 1, b: 1e3, t: 1e6 };
export function parseNum(raw, scaled = false) {
  let t = String(raw).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u2212\u2013]/g, '-').trim().replace(/^=/, '').replace(/[$,\s×xX]/g, m => m === '×' ? '*' : ''); if (!t) return NaN;
  const neg = /^\(([\d.]+[kmbt]?)\)$/i.exec(t); if (neg) t = '-' + neg[1];
  let i = 0;
  const expr = () => { let v = term(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + term() : v - term(); return v; };
  const term = () => { let v = unit(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * unit() : v / unit(); return v; };
  const unit = () => { if (t[i] === '-') { i++; return -unit(); } if (t[i] === '(') { i++; const v = expr(); if (t[i++] !== ')') return NaN; return v; } const m = /^\d*\.?\d+|^\d+\.?/.exec(t.slice(i)); if (!m) return NaN; i += m[0].length; const u = scaled && /^[kmbt]/i.exec(t.slice(i)); if (u) i++; return Number(m[0]) * (u ? SCALE[u[0].toLowerCase()] : 1); };
  const v = expr(); return i === t.length ? v : NaN;
}
