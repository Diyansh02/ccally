// The local server: hands out every file the page asks for, and nothing else.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { server } from '../server.mjs';
const root = path.resolve(import.meta.dirname, '..');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const { port } = server.address();
// a plain request, because fetch tidies up paths such as /../ before sending them
const get = (p, headers = {}, method = 'GET') => new Promise((ok, no) => { http.request({ host: '127.0.0.1', port, path: p, method, headers }, r => { let n = 0; r.on('data', b => { n += b.length; }); r.on('end', () => ok({ status: r.statusCode, n })); }).on('error', no).end(); });
const size = f => fs.statSync(path.join(root, f)).size;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), linked = [...html.matchAll(/(?:src|href)="(?!https?:|data:)([^"?]+)/g)].map(m => m[1]);
const files = ['index.html', ...linked, 'vendor/jspdf.umd.min.js', 'data/index.json', 'data/world.json', 'data/industry.json', ...['c', 'w'].flatMap(d => fs.readdirSync(path.join(root, 'data', d)).map(f => `data/${d}/${f}`))];
for (const f of files) assert.deepEqual(await get('/' + encodeURI(f)), { status: 200, n: size(f) }, f);
assert.equal((await get('/')).status, 200);
for (const p of ['/server.mjs', '/package.json', '/.env', '/.env.example', '/data/../package.json', '/data/w/../../package.json', '/data/w/%2e%2e/%2e%2e/package.json', '/data/x/AAPL.json', '/server/edgar.mjs', '/.git/config']) assert.equal((await get(p)).status, 404, p);
assert.equal((await get('/', { Host: 'example.com' })).status, 403); assert.equal((await get('/', {}, 'POST')).status, 405);
server.close(); console.log(`Local server: PASS (${files.length} files served, private ones refused)`);
