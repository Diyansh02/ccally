// CCAlly's small local server: hands out the page, and fetches SEC and Finnhub data so that no key ever reaches the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fromFacts, filingUrl, latest } from './server/edgar.mjs';
import { htmlText, nameIndex, namedCompetitors, zipEntry, unpack, industries, closest } from './server/peers.mjs';
import { statementPages, readStatement } from './server/statements.mjs';

const root = import.meta.dirname, cacheDir = path.join(root, '.cache');
try { for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line); if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch {}
process.env.FINNHUB_KEY ||= process.env.FINNHUB_API_KEY || ''; // either name works
const env = k => (process.env[k] || '').trim(), PORT = Number(env('PORT')) || 8010;
const contact = () => /\S+@\S+\.\S+/.test(env('SEC_CONTACT')) ? env('SEC_CONTACT') : '';

class Oops extends Error { constructor(code, message, status = 502) { super(message); this.code = code; this.status = status; } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
// One line per source, so we never go faster than it allows: SEC 10 a second (we use 8), Finnhub 60 a minute.
const lane = gap => { let next = 0; return async () => { const now = Date.now(), at = Math.max(now, next); next = at + gap; if (at > now) await sleep(at - now); }; };
const secLane = lane(125), finLane = lane(300);
let finRest = 0;

async function call(url, headers, who, as = 'json') {
  let r; try { r = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) }); } catch { throw new Oops('offline', `I couldn’t reach ${who}.`); }
  if (r.status === 429) throw new Oops('busy', `${who} says we asked too often. Wait a minute, then try again.`, 429);
  if (r.status === 404) throw new Oops('not-found', `${who} has nothing for that.`, 404);
  if (r.status === 401 || r.status === 403) throw new Oops('refused', who === 'SEC EDGAR' ? 'SEC EDGAR refused the request. Check SEC_CONTACT in .env.' : `${who} refused the request. Check the key, or this may not be part of the free plan.`);
  if (!r.ok) throw new Oops('offline', `${who} had a problem (${r.status}).`);
  try { return as === 'bytes' ? { b: Buffer.from(await r.arrayBuffer()), size: Number(/\/(\d+)$/.exec(r.headers.get('content-range') || '')?.[1]) || 0, part: r.status === 206 } : await r[as](); } catch { throw new Oops('offline', `${who} sent something I couldn’t read.`); }
}
async function sec(url, as, more = {}) { if (!contact()) throw new Oops('no-contact', 'SEC lookups are off until SEC_CONTACT is set in .env.', 503); await secLane(); return call(url, { 'User-Agent': `CCAlly ${contact()}`, ...more }, 'SEC EDGAR', as); }
async function fin(route, q) {
  if (!env('FINNHUB_KEY')) throw new Oops('no-key', 'Live prices are off until FINNHUB_KEY is set in .env.', 503);
  if (Date.now() < finRest) throw new Oops('busy', 'Finnhub needs a minute’s rest. Try again shortly.', 429);
  await finLane();
  try { return await call(`https://finnhub.io/api/v1/${route}?${new URLSearchParams(q)}`, { 'X-Finnhub-Token': env('FINNHUB_KEY') }, 'Finnhub'); } catch (e) { if (e.code === 'busy') finRest = Date.now() + 60000; throw e; }
}

// Fresh copy if we have one, else fetch, else the last saved copy marked as saved.
const running = new Map();
async function keep(key, minutes, get) {
  const file = path.join(cacheDir, key.replace(/[^\w.-]/g, '_') + '.json'); let old = null; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  if (old && Date.now() - old.at < minutes * 6e4) return { data: old.data, at: old.at, saved: false };
  if (!running.has(key)) running.set(key, get().finally(() => running.delete(key)));
  try { const data = await running.get(key), at = Date.now(); fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ at, data })); return { data, at, saved: false }; }
  catch (e) { if (old) return { data: old.data, at: old.at, saved: true, why: e.message }; throw e; }
}
const iso = t => new Date(t).toISOString().slice(0, 10);
// SEC writes many names in capitals: calm those down, but leave short ones like IBM alone
const calm = s => /[a-z]/.test(s) ? s : s.replace(/[A-Z][A-Z’']*/g, w => /^(INC|CORP|CO|LTD|AND|OF|THE|NEW|FOR)$/.test(w) || w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w).replace(/ (And|Of|The|For)(?= )/g, x => x.toLowerCase());
const tidy = s => calm(s.replace(/\s*\/[A-Z]{2,3}\/?\s*$/, '').trim());
const web = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const tickers = () => keep('tickers2', 1440, async () => Object.values(await sec('https://www.sec.gov/files/company_tickers.json')).map(c => ({ cik: c.cik_str, t: c.ticker, name: tidy(c.title) })));
const byTicker = async t => { const c = (await tickers()).data.find(x => x.t === t); if (!c) throw new Oops('not-found', `The SEC list has no company with the ticker ${t}.`, 404); return c; };
const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const pad = cik => String(cik).padStart(10, '0');

const ENOUGH = 4, base = (cik, accn) => `https://www.sec.gov/Archives/edgar/data/${cik}/${accn.replace(/-/g, '')}/`;
// the printed cash flow statement and balance sheet of the latest report, plus last year's cash flow statement
async function pages(cik, last) {
  const one = async (accn, want) => { const at = statementPages(await sec(base(cik, accn) + 'FilingSummary.xml', 'text')); return Promise.all(want.map(async k => at[k] ? { ...readStatement(await sec(base(cik, accn) + at[k], 'text')), url: base(cik, accn) + at[k] } : null)); };
  const [now, year] = await Promise.all([one(last.accn, ['cash', 'balance']).catch(() => []), last.year ? one(last.year, ['cash']).catch(() => []) : []]);
  if (now[0]) Object.assign(now[0], { form: last.form, filed: last.filed }); if (year[0]) year[0].form = '10-K'; return { cash: now[0], balance: now[1], year: year[0] };
}
async function fromReport(me, all) {
  const s = await sec(`https://data.sec.gov/submissions/CIK${pad(me.cik)}.json`), f = s.filings.recent, i = f.form.indexOf('10-K'), out = { sic: s.sic, trade: s.sicDescription, list: [], url: '', date: '' }; if (i < 0) return out;
  out.url = base(me.cik, f.accessionNumber[i]) + f.primaryDocument[i]; out.date = f.filingDate[i]; out.list = namedCompetitors(htmlText(await sec(out.url, 'text')), nameIndex(all), me.cik).slice(0, 8); return out;
}
// industry code of every company that filed last quarter, from SEC's own quarterly data set
const sicCodes = () => keep('industries', 43200, async () => {
  const d = new Date(); let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3); // last finished quarter
  for (let n = 0; n < 3; n++, q--) { if (q < 1) { q += 4; y--; }
    const u = `https://www.sec.gov/files/dera/data/financial-statement-data-sets/${y}q${q}.zip`, bytes = (a, b) => sec(u, 'bytes', { Range: `bytes=${a}-${b}` });
    try { const { size, part } = await bytes(0, 99); if (!part || !size) continue; const at = zipEntry((await bytes(size - 4096, size - 1)).b, size, 'sub.txt'); if (at) return industries(unpack((await bytes(at.at, at.at + at.packed + 600)).b, at.packed)); } catch (e) { if (e.code !== 'not-found') throw e; } }
  throw new Oops('not-found', 'SEC’s industry list was not where I expected it.', 404);
});
// Yearly reports arrive by March, so until then the last complete set of sales is from the year before.
const salesYear = (d = new Date()) => d.getUTCFullYear() - (d.getUTCMonth() < 3 ? 2 : 1);
const yearSales = () => keep('sales-' + salesYear(), 10080, async () => { const out = {}; for (const tag of ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues']) for (const d of (await sec(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/CY${salesYear()}.json`)).data) out[d.cik] = Math.max(out[d.cik] || 0, d.val); return out; });

export const API = {
  async status() { return { sec: !!contact(), finnhub: !!env('FINNHUB_KEY') }; },
  async search({ q = '' }) {
    const w = plain(q.slice(0, 60)); if (!w) return { list: [] };
    if (!contact() && env('FINNHUB_KEY')) { const r = await keep('find-' + w, 1440, () => fin('search', { q: w, exchange: 'US' })); return { list: (r.data.result || []).filter(x => /Stock|ADR/.test(x.type)).slice(0, 7).map(x => ({ t: x.symbol, name: x.description, exact: x.symbol === q.trim().toUpperCase() })) }; }
    const got = await tickers(), up = q.trim().toUpperCase();
    const score = c => { const n = plain(c.name), t = c.t; return t === up ? 0 : n === w ? 1 : n.startsWith(w + ' ') ? 2 : n.startsWith(w) ? 3 : t.startsWith(up) ? 4 : (' ' + n).includes(' ' + w) ? 5 : 9; };
    return { list: got.data.map((c, i) => [score(c), i, c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 7).map(x => ({ ...x[2], exact: x[0] < 2 })), saved: got.saved ? iso(got.at) : '' };
  },
  async company({ t = '' }) {
    const c = await byTicker(t.toUpperCase()), got = await keep('facts9-' + c.cik, 720, async () => { const f = await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(c.cik)}.json`), last = latest(f); return fromFacts(f, undefined, last ? await pages(c.cik, last) : {}); });
    if (got.saved) for (const s of Object.values(got.data.src)) { s.flag ||= 'check'; s.note = `Saved copy from ${iso(got.at)}, because the live lookup failed. ${s.note || ''}`.trim(); }
    return { ...c, ...got.data };
  },
  async quote({ t = '' }) {
    const T = t.toUpperCase(), got = await keep('quote-' + T, 5, async () => { const q = await fin('quote', { symbol: T }); if (!q.c || !q.t) throw new Oops('not-found', `Finnhub has no price for ${T}.`, 404); return { price: q.c, date: iso(q.t * 1000) }; });
    return { ...got.data, src: { kind: 'finnhub', label: 'Finnhub quote', date: got.data.date, period: '', url: '', flag: got.saved ? 'check' : '', note: got.saved ? 'This is the last saved price, because the live lookup failed.' : '' } };
  },
  // Ideas, never choices: Finnhub's list first. If that has too few US names, competitors named in the 10-K, then the same SEC industry at a similar size.
  async peers({ t = '' }) {
    const T = t.toUpperCase(), out = [], note = [], seen = new Set([T]), add = (c, from, more = {}) => { if (c && !seen.has(c.t)) { seen.add(c.t); out.push({ t: c.t, name: c.name, cik: c.cik, from, ...more }); } };
    const all = contact() ? (await tickers()).data : null, me = all?.find(c => c.t === T);
    if (env('FINNHUB_KEY')) { try { const got = await keep('peers-' + T, 10080, () => fin('stock/peers', { symbol: T })); for (const x of got.data) if (x !== T) add(all ? all.find(c => c.t === x) : { t: x, name: x }, 'finnhub'); if (got.data.some(x => /\./.test(x))) note.push('abroad'); } catch (e) { note.push('finnhub-' + e.code); } }
    if (out.length >= ENOUGH || !me) return { list: out.slice(0, 8), note };
    const named = await keep('named2-' + me.cik, 10080, () => fromReport(me, all)).catch(e => { note.push('report-' + (e.code || 'broken')); return null; });
    for (const c of named?.data.list || []) add(c, 'report', { url: named.data.url, date: named.data.date });
    if (out.length < 8) try { const [codes, sales] = await Promise.all([sicCodes(), yearSales()]), sic = codes.data[me.cik] || named?.data.sic, skip = all.filter(c => seen.has(c.t)).map(c => c.cik); for (const c of closest(me.cik, sic, { ...codes.data, [me.cik]: sic }, sales.data, all, skip, 8 - out.length)) add(c, 'size', { sales: Math.round(c.sales / 1e6), sic, trade: named?.data.trade || '' }); } catch (e) { note.push('size-' + (e.code || 'broken')); }
    return { list: out.slice(0, 8), note };
  },
  async news({ t = '' }) {
    const T = t.toUpperCase();
    if (env('FINNHUB_KEY')) { try { const got = await keep('news-' + T, 60, async () => (await fin('company-news', { symbol: T, from: iso(Date.now() - 14 * 864e5), to: iso(Date.now()) })).slice(0, 30).map(n => ({ title: String(n.headline || '').slice(0, 160), by: String(n.source || '').slice(0, 40), url: web(n.url), date: iso(n.datetime * 1000) }))); const list = got.data.filter(n => n.title && n.url && !new RegExp(`\\((?!NASDAQ|NYSE)[A-Z]+: ?${T.replace(/\W/g, '.')}\\)`).test(n.title)).slice(0, 3); if (list.length) return { kind: 'news', from: 'Finnhub', list }; } catch {} }
    const c = await byTicker(T), got = await keep('subs-' + c.cik, 360, async () => { const r = (await sec(`https://data.sec.gov/submissions/CIK${pad(c.cik)}.json`)).filings.recent; return r.form.map((f, i) => ({ f, date: r.filingDate[i], a: r.accessionNumber[i] })).filter(x => /^(10-K|10-Q|8-K|20-F|6-K|S-4|DEF 14A)$/.test(x.f)).slice(0, 3); });
    const SAY = { '10-K': 'Yearly report', '10-Q': 'Quarterly report', '8-K': 'News filing', '20-F': 'Yearly report', '6-K': 'News filing', 'S-4': 'Merger filing', 'DEF 14A': 'Shareholder meeting' };
    return { kind: 'filings', from: 'SEC EDGAR', list: got.data.map(x => ({ title: `${SAY[x.f]} (${x.f})`, by: 'SEC', url: filingUrl(c.cik, x.a), date: x.date })) };
  },
};

const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8' };
const send = (res, status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'no-cache' }); res.end(body); };
const json = (res, status, o) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(o));
export const server = http.createServer(async (req, res) => {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return json(res, 403, { error: { code: 'host', message: 'This server only answers on this computer.' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: { code: 'method', message: 'Read only.' } });
  let u, file; try { u = new URL(req.url, 'http://localhost'); file = decodeURIComponent(u.pathname); } catch { return json(res, 400, { error: { code: 'bad', message: 'Bad address.' } }); }
  const api = /^\/api\/([a-z]+)$/.exec(file);
  if (api) {
    const f = Object.hasOwn(API, api[1]) && API[api[1]]; if (!f) return json(res, 404, { error: { code: 'not-found', message: 'No such lookup.' } });
    const q = Object.fromEntries(u.searchParams); if (q.t != null && !/^[A-Za-z0-9.\-]{1,10}$/.test(q.t)) return json(res, 400, { error: { code: 'bad', message: 'That does not look like a ticker.' } });
    try { return json(res, 200, await f(q)); } catch (e) { if (!(e instanceof Oops)) console.error(api[1], e.message); return json(res, e.status || 500, { error: { code: e.code || 'broken', message: e instanceof Oops ? e.message : 'Something went wrong on my side.' } }); }
  }
  // Only the page's own files: top level, vendor/ or data/, known types, nothing hidden and nothing from the server.
  const rel = file === '/' ? 'index.html' : file.slice(1), type = TYPE[path.extname(rel)];
  if (!type || !/^(vendor\/|data\/([cw]\/)?)?[\w-][\w.-]*$/.test(rel) || (type === TYPE['.json'] && !rel.startsWith('data/'))) return send(res, 404, 'text/plain', 'Not found');
  fs.readFile(path.join(root, rel), (err, body) => err ? send(res, 404, 'text/plain', 'Not found') : send(res, 200, type, req.method === 'HEAD' ? '' : body));
});
if (process.argv[1] === import.meta.filename) server.listen(PORT, '127.0.0.1', () => console.log(`CCAlly is open at http://localhost:${PORT}\nSEC lookups: ${contact() ? 'on' : 'off (set SEC_CONTACT in .env)'}. Live prices: ${env('FINNHUB_KEY') ? 'on' : 'off (optional, set FINNHUB_KEY in .env)'}.`));
