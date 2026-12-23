// Today's share price, looked up with the reader's own free Finnhub key. Used by lookup.js, find.js and the builder. Same file in DCFella and CCAlly.
// The key stays in this browser (or in the Mac's Keychain) and goes to finnhub.io only. No price is ever saved into the site's own files.
import { native } from './native.js';
import { toFacts } from './filings.js';

const SLOT = 'finnhub.key', HOST = 'https://finnhub.io/api/v1/'; let held = '', mac = false;
const saved = () => { try { return localStorage.getItem(SLOT) || held; } catch { return held; } };
const keep = k => { held = k; try { if (k) localStorage.setItem(SLOT, k); else localStorage.removeItem(SLOT); } catch {} };

// ---------- which trading day a price belongs to ----------
// Making a formatter is slow and every price asks for its day, so each is made once.
const NY = (o, lang = 'en-CA') => new Intl.DateTimeFormat(lang, { timeZone: 'America/New_York', ...o });
const DAY = NY({ year: 'numeric', month: '2-digit', day: '2-digit' }), CLOCK = NY({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), STAMP = NY({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, 'en-US');
export const nyDay = (d = new Date()) => DAY.format(d);
const nyClock = d => CLOCK.format(d);
export const nyTime = d => STAMP.format(d) + ' New York time';
const iso = d => d.toISOString().slice(0, 10), utc = (y, m, d) => new Date(Date.UTC(y, m, d));
const nth = (y, m, wd, n) => { const d = utc(y, m, 1); d.setUTCDate(1 + (wd - d.getUTCDay() + 7) % 7 + (n - 1) * 7); return d; };
const lastMon = (y, m) => { const d = utc(y, m + 1, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d; };
const goodFriday = y => { const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, q = h + l - 7 * m + 114; return utc(y, (q / 31 | 0) - 1, q % 31 + 1 - 2); };
// The days the New York exchanges are shut, by their usual rules. A one-off closure isn't in here.
const shut = new Map();
export function holidays(y) {
  if (shut.has(y)) return shut.get(y);
  const shift = (m, d) => { const x = utc(y, m, d), w = x.getUTCDay(); if (w === 6) x.setUTCDate(d - 1); if (w === 0) x.setUTCDate(d + 1); return x; }, first = utc(y, 0, 1);
  const days = new Set([...(first.getUTCDay() === 6 ? [] : [shift(0, 1)]), nth(y, 0, 1, 3), nth(y, 1, 1, 3), goodFriday(y), lastMon(y, 4), shift(5, 19), shift(6, 4), nth(y, 8, 1, 1), nth(y, 10, 4, 4), shift(11, 25)].map(iso));
  shut.set(y, days); return days;
}
// The latest day the market has opened on, as New York sees it.
export function session(now = new Date()) {
  const d = new Date(nyDay(now) + 'T00:00:00Z'); if (nyClock(now) < '09:30') d.setUTCDate(d.getUTCDate() - 1);
  while (d.getUTCDay() % 6 === 0 || holidays(d.getUTCFullYear()).has(iso(d))) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}
export const isFresh = (day, now) => !!day && day >= session(now);

// ---------- asking ----------
async function ask(path, key) {
  let r; try { r = await fetch(`${HOST}${path}&token=${encodeURIComponent(key)}`, { cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(12000) }); } catch { throw new Error('I couldn’t reach Finnhub. Check your connection, and any ad blocker.'); }
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Finnhub didn’t accept that key.'), { key: true });
  if (r.status === 429) throw new Error('Finnhub says that’s too many lookups. Wait a minute, then try again.');
  if (!r.ok) throw new Error('Finnhub isn’t answering right now. Try again in a minute.');
  return r.json();
}
const sym = t => encodeURIComponent(t.replace(/-/g, '.')), recent = new Map();
const read = (q, t) => { if (!(q?.c > 0) || !(q.t > 0)) throw new Error(`Finnhub has no price for ${t}.`); const at = new Date(q.t * 1000); return { price: q.c, date: nyDay(at), at: at.getTime() }; };
export const prices = {
  async start() { mac = (await native.status()).finnhub; return prices.ready(); },
  ready: () => native.here ? mac : !!saved(),
  // Finds the key in whatever was pasted, tries it on Apple, and keeps it only if it works.
  async save(raw) { const k = /(?:sandbox_)?[a-z0-9]{20,64}/i.exec(String(raw))?.[0]; if (!k) throw new Error('That doesn’t look like a whole key. It’s one long run of letters and numbers.'); const q = read(await ask('quote?symbol=AAPL', k), 'Apple'); keep(k); return q; },
  forget() { keep(''); recent.clear(); },
  async quote(t, again) {
    const old = recent.get(t); if (old && !again && Date.now() - old.got < 60000) return old;
    let q; if (native.here) { const n = await native.quote(t); q = { price: n.price, date: n.date, at: n.at || null }; } else { if (!saved()) throw new Error('Add your free Finnhub key to fill this in.'); q = read(await ask(`quote?symbol=${sym(t)}`, saved()), t); }
    recent.set(t, { ...q, got: Date.now() }); return q;
  },
  // The company's own reports, asked for with the reader's key. Works for any company that files 10-Ks, in the browser only.
  filings: () => !native.here && !!saved(),
  async filed(t) { const k = saved(), s = sym(t), [q, a, p] = await Promise.all([ask(`stock/financials-reported?symbol=${s}&freq=quarterly`, k), ask(`stock/financials-reported?symbol=${s}&freq=annual`, k), ask(`stock/profile2?symbol=${s}`, k)]); const got = toFacts(q?.data, a?.data, p || {}); if (!got) throw new Error(`Finnhub has no US reports for ${t}. Type its numbers instead, and I’ll show you where to look.`); return got; },
  async find(q) { const r = await ask(`search?q=${encodeURIComponent(q)}&exchange=US`, saved()), up = q.trim().toUpperCase(); return (r?.result || []).filter(x => /^[A-Z][A-Z.]{0,6}$/.test(x.symbol || '') && /common stock|reit|adr|^$/i.test(x.type || '')).slice(0, 6).map(x => ({ t: x.symbol.replace(/\./g, '-'), name: String(x.description || x.symbol).slice(0, 80).toLowerCase().replace(/(^|[\s\-&.(])([a-z])/g, (_, a, b) => a + b.toUpperCase()), exact: x.symbol === up })); },
  // How much the share has moved with the market, as Finnhub measures it. Quietly nothing if it isn't there.
  async beta(t) { try { const b = native.here ? await native.beta(t) : (await ask(`stock/metric?symbol=${sym(t)}&metric=all`, saved())).metric?.beta; return b > 0 && b < 4 ? Math.round(b * 100) / 100 : null; } catch { return null; } },
};
