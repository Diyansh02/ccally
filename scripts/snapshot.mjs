// Collects SEC figures for the largest US filers into data/, so the public site can fill in numbers without a server.
// Only SEC EDGAR is used. Run: SEC_CONTACT=you@example.com npm run data -- 600
import fs from 'node:fs';
import path from 'node:path';
process.env.FINNHUB_KEY = process.env.FINNHUB_API_KEY = ''; // must stay off: its data can't be republished
const { API } = await import('../server.mjs');
if (process.env.FINNHUB_KEY || (await API.status()).finnhub) throw new Error('Finnhub must be off for a public snapshot.');
if (!(await API.status()).sec) throw new Error('Set SEC_CONTACT to your email. SEC asks every program for one.');

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'data'), want = Number(process.argv[2]) || 600, seen = new Set(), queue = [], done = [];
// SEC lists companies from the largest down; one ticker per company, plus the companies in the sample table
const all = JSON.parse(await (await fetch('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': `CCAlly ${process.env.SEC_CONTACT}` }, redirect: 'error' })).text());
for (const c of Object.values(all)) if (!seen.has(c.cik_str)) { seen.add(c.cik_str); queue.push(c.ticker); }
const first = ['CRDO', 'ALAB', 'MRVL', 'AVGO', 'MXL'], order = [...first, ...queue.filter(t => !first.includes(t))];
let next = 0, failed = 0;
async function worker() {
  while (done.length < want && next < order.length) {
    const t = order[next++];
    try {
      const c = await API.company({ t }), n = Object.values(c.v).filter(x => x != null).length;
      if (n < 4 || Object.values(c.src).some(s => /That is old/.test(s.note || ''))) continue; // foreign filers and companies that stopped reporting
      const [peers, news] = await Promise.all([API.peers({ t }), API.news({ t })]); done.push({ rank: order.indexOf(t), c: { ...c, peers, news } });
      if (done.length % 25 === 0) console.log(`${done.length} of ${want}`);
    } catch (e) { failed++; if (failed < 15) console.log(`${t}: ${e.message}`); if (failed > 150) throw new Error('Too many failures. Nothing was written.'); }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
if (done.length < want * 0.9) throw new Error(`Only ${done.length} companies. Nothing was written.`);
done.sort((a, b) => a.rank - b.rank); const have = new Set(done.map(d => d.c.t));
fs.rmSync(path.join(out, 'c'), { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'c'), { recursive: true });
for (const { c } of done) { // suggest companies we can fill in before ones the reader must type
  c.peers.list = c.peers.list.map((p, i) => [have.has(p.t) ? 0 : 1, i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  fs.writeFileSync(path.join(out, 'c', `${c.t}.json`), JSON.stringify(c));
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ made: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), from: 'SEC EDGAR', list: done.map(({ c }) => ({ t: c.t, name: c.name, cik: c.cik, s: Math.round(c.v.sales ?? 0) || null })) }));
console.log(`Wrote ${done.length} companies. ${failed} failed.`); process.exit(0);
