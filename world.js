// Money from other countries. Companies outside the US report in their own currency, and people read prices in it, so this turns both into US dollars at one dated rate.
// The rates are collected with the company figures (scripts/foreign.mjs). Same file in DCFella and CCAlly.
let fx = null;
// Dates of reports and rates are shown as a month and a year: 2026-12-18 becomes December 2026. Share prices keep their exact day, because they change every day.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const inMonths = text => String(text ?? '').replace(/\b(\d{4})-(0[1-9]|1[0-2])-\d\d\b/g, (_, y, m) => `${MONTHS[m - 1]} ${y}`);
export const setRates = r => { fx = r?.usd ? r : null; };
export const rateLine = cur => fx?.usd[cur] ? `1 ${cur} = $${Number(fx.usd[cur].toPrecision(4))}, the ${fx.also?.[cur] ? 'Federal Reserve' : 'European Central Bank'}’s rate from ${inMonths(fx.also?.[cur] || fx.on)}` : '';
export const canConvert = cur => cur === 'USD' || !!fx?.usd[cur];

// Tickers with an ending belong to a stock exchange outside the US, such as AIR.PA for Airbus in Paris.
const HOMES = { PA: ['Paris', 'EUR'], AS: ['Amsterdam', 'EUR'], BR: ['Brussels', 'EUR'], LS: ['Lisbon', 'EUR'], MC: ['Madrid', 'EUR'], MI: ['Milan', 'EUR'], DE: ['Frankfurt', 'EUR'], VI: ['Vienna', 'EUR'], AT: ['Athens', 'EUR'], HE: ['Helsinki', 'EUR'], IR: ['Dublin', 'EUR'], L: ['London', 'GBP'], ST: ['Stockholm', 'SEK'], CO: ['Copenhagen', 'DKK'], OL: ['Oslo', 'NOK'], WA: ['Warsaw', 'PLN'], BD: ['Budapest', 'HUF'] };
export const homeOf = t => { const h = HOMES[/\.([A-Z]{1,2})$/.exec(t || '')?.[1]]; return h ? { city: h[0], cur: h[1] } : null; };

const SIGNS = [['NT$', 'TWD'], ['HK$', 'HKD'], ['US$', 'USD'], ['CA$', 'CAD'], ['AU$', 'AUD'], ['NZ$', 'NZD'], ['MX$', 'MXN'], ['S$', 'SGD'], ['C$', 'CAD'], ['A$', 'AUD'], ['R$', 'BRL'], ['€', 'EUR'], ['£', 'GBP'], ['¥', 'JPY'], ['₹', 'INR'], ['₩', 'KRW'], ['₪', 'ILS'], ['฿', 'THB'], ['₱', 'PHP'], ['₺', 'TRY']];
// "€341.5", "341.5 EUR", "HK$88", "4,210p" (London prices are in pence). Returns the same text without the currency, and what one unit is worth in dollars. null = two currencies, or one there is no rate for.
export function readMoney(raw) {
  let t = String(raw), cur = 'USD', part = 1; const seen = new Set(), take = (re, c, p = 1) => { t = t.replace(re, () => { seen.add(c + p); cur = c; part = p; return ''; }); };
  take(/GBp|\bGBX\b|(?<=\d)\s*p\b/g, 'GBP', 0.01);
  for (const [s, c] of SIGNS) if (t.includes(s)) take(new RegExp(s.replace(/\$/g, '\\$&'), 'g'), c);
  for (const c of ['USD', ...Object.keys(fx?.usd || {})]) take(new RegExp(`(?<![a-z])${c}(?![a-z])`, 'gi'), c);
  if (seen.size > 1 || (seen.size && t.includes('$')) || !canConvert(cur)) return null;
  return { text: t.trim(), cur, rate: cur === 'USD' ? 1 : fx.usd[cur] * part, note: cur === 'USD' ? '' : `Typed as ${String(raw).trim().replace(/^=/, '')}, turned into dollars at ${rateLine(cur)}.` };
}
// Every money figure of one saved company, in dollars. One rate for everything, so growth and margins stay exactly as the company reported them.
export function inDollars(c) {
  if (!c.cur || c.cur === 'USD') return c; const r = fx?.usd[c.cur]; if (!r) throw new Error(`I have no exchange rate for ${c.cur} right now.`);
  const x = v => typeof v === 'number' ? v * r : v, all = o => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, x(v)]));
  if (c.ltm) return { ...c, ltm: all(c.ltm), debt: x(c.debt), cash: x(c.cash), int: x(c.int), h: c.h.map(all), rate: rateLine(c.cur) };
  const say = `Reported in ${c.cur}, turned into dollars at ${rateLine(c.cur)}.`;
  return { ...c, v: Object.fromEntries(Object.entries(c.v).map(([k, v]) => [k, k === 'shares' ? v : x(v)])), src: Object.fromEntries(Object.entries(c.src).map(([k, s]) => [k, k === 'shares' || c.v[k] == null ? { ...s, bridge: s.bridge?.map(([n, v]) => [n, x(v)]) } : { ...s, note: `${s.note ? s.note + ' ' : ''}${say}`, parts: s.parts?.map(p => ({ ...p, v: x(p.v) })), bridge: s.bridge?.map(([n, v]) => [n, x(v)]) }])) };
}
