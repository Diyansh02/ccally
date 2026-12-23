// The public data set: right shape, SEC only, and searchable.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { search } from '../lookup.js';
const dir = path.resolve(import.meta.dirname, '../data'), I = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), KEYS = ['shares', 'netDebt', 'sales', 'ebitda', 'ebit', 'earn'];
let full = 0;
for (const { t, cik } of I.list) {
  const raw = fs.readFileSync(path.join(dir, 'c', `${t}.json`), 'utf8'), c = JSON.parse(raw); assert.equal(c.t, t); assert.equal(c.cik, cik);
  assert.ok(!/finnhub/i.test(raw), `${t}: Finnhub data must not be published`); assert.ok(!('price' in c.v), `${t}: no prices`); assert.ok(!/\S+@\S+\.\S+/.test(raw), `${t}: looks like an email`);
  for (const k of KEYS) { assert.ok(c.src[k], `${t}: ${k} has no source`); if (c.v[k] == null) assert.equal(c.src[k].flag, 'missing'); else { assert.ok(Number.isFinite(c.v[k])); assert.match(c.src[k].url, /^https:\/\/www\.sec\.gov\//); } }
  if (KEYS.every(k => c.v[k] != null)) full++;
}
assert.equal(fs.readdirSync(path.join(dir, 'c')).length, I.list.length);
assert.equal(search(I.list, 'aapl')[0].t, 'AAPL'); assert.ok(search(I.list, 'AAPL')[0].exact); assert.equal(search(I.list, 'credo')[0].t, 'CRDO'); assert.deepEqual(search(I.list, '  '), []);
console.log(`Public data: PASS (${I.list.length} companies, ${full} with all six figures, collected ${I.made})`);
