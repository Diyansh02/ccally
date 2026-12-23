// Build a CCA: the comps table, opened one sheet at a time, with a picture that moves as you type.
import { INPUTS, MULTS, LABEL, MAX_ROWS, NM, has, solveTable, show, sampleTable, parseNum, fileBase } from './cca.js';
import { esc, big, draw } from './viz.js';
import { lookup } from './lookup.js';
import { exportXlsx, COL, HEADS, NOTES, STATE, sourceRows } from './xlsx.js';
import { exportTemplatePdf } from './pdf-export.js';

const TOP = 6, x1 = v => v === NM ? 'NM' : has(v) ? v.toFixed(1) + 'x' : '?', short = n => String(n).replace(/[,.]?\s+(inc|corp|corporation|company|co|ltd|limited|plc|holdings?|group|technologies|technology|holding)\b\.?/gi, '').trim() || n;
const WORDS = { mcap: 'Price × diluted shares.', ev: 'Market cap + net debt.', evSales: 'EV ÷ sales.', evEbitda: 'EV ÷ EBITDA.', evEbit: 'EV ÷ EBIT.', pe: 'Market cap ÷ earnings.' };
const HINT = { price: 'What one share costs today.', shares: 'In millions, counting the shares that options and convertibles could add.', netDebt: 'Debt minus cash and short-term investments. Below zero means more cash than debt.', sales: 'Last twelve months, in $ millions.', ebitda: 'Operating profit with depreciation and amortization added back.', ebit: 'Operating profit, before interest and tax.', earn: 'Net income: what is left for the owners.' };
const FROM = { mcap: ['price', 'shares'], ev: ['mcap', 'netDebt'], evSales: ['ev', 'sales'], evEbitda: ['ev', 'ebitda'], evEbit: ['ev', 'ebit'], pe: ['mcap', 'earn'] };
const money = v => has(v) ? big(v) : '?';
const today = () => new Date().toISOString().slice(0, 10);

const SHEETS = [
  { id: 'company', name: 'Company' }, { id: 'peers', name: 'Peers' },
  { id: 'size', name: 'Size', cols: ['price', 'shares', 'mcap'], start: 'price',
    head: (c, r) => has(r.mcap) ? `${short(c.name)} is worth ${big(r.mcap)} on the stock market.` : 'Price times shares gives the size of the owners’ part.',
    pic: (cos, t) => ({ type: 'columns', label: 'Market cap. Very different sizes, which is why we compare multiples and not dollars.', items: cos.map((c, i) => ({ label: short(c.name), v: t.rows[i].mcap ?? 0, text: money(t.rows[i].mcap), tone: i ? 'soft' : '' })) }),
    walk: [['price', 'What does one share cost? Blue numbers are yours to change.'], ['shares', 'Diluted means we count shares that could appear later, too.'], ['mcap', 'Black numbers work themselves out. This one is price times shares.']] },
  { id: 'debt', name: 'Debt', cols: ['mcap', 'netDebt', 'ev'], start: 'netDebt',
    head: (c, r) => has(r.ev) ? `The whole of ${short(c.name)}, debt and all, comes to ${big(r.ev)}.` : 'Add net debt to get the price of the whole business.',
    pic: (cos, t, i, k) => { const c = cos[i], r = t.rows[i], b = k === 'netDebt' && c.src.netDebt?.bridge; return b && b.length > 1 ? { type: 'steps', label: `How ${short(c.name)}’s net debt is built`, items: [...b.filter(x => x[1]).map(([n, v]) => ({ label: n, v, text: money(v) })), { label: 'Net debt', v: c.v.netDebt ?? 0, text: money(c.v.netDebt), total: 1, tone: 'good' }] } : { type: 'steps', label: `From ${short(c.name)}’s market cap to its enterprise value`, items: [{ label: 'Market cap', v: r.mcap ?? 0, text: money(r.mcap), total: 1 }, { label: 'Net debt', v: c.v.netDebt ?? 0, text: money(c.v.netDebt) }, { label: 'EV', v: r.ev ?? 0, text: money(r.ev), total: 1, tone: 'good' }] }; },
    walk: [['netDebt', 'If you bought the whole company you’d take on its debt and get its cash. Net debt is one minus the other.'], ['ev', 'Market cap plus net debt is enterprise value. It’s the price of everything.']] },
  { id: 'profit', name: 'Profit', cols: ['sales', 'ebitda', 'ebit', 'earn'], start: 'sales',
    head: c => has(c.v.sales) && has(c.v.ebitda) && c.v.sales > 0 ? (c.v.ebitda > 0 ? `${short(c.name)} keeps ${Math.round(c.v.ebitda / c.v.sales * 100)} cents of each sales dollar as EBITDA.` : `${short(c.name)} is losing money before depreciation.`) : 'Four lines, from the top of the report to the bottom.',
    pic: (cos, t, i, k) => { const c = cos[i], b = k === 'ebitda' && c.src.ebitda?.bridge; return b && b.length > 1 ? { type: 'steps', label: `How ${short(c.name)}’s EBITDA is built${has(c.v.ebitda) ? '' : '. A piece is missing, so there is no total'}`, items: [...b.map(([n, v], q) => ({ label: n, v, text: money(v), total: q ? 0 : 1 })), ...(has(c.v.ebitda) ? [{ label: 'EBITDA', v: c.v.ebitda, text: money(c.v.ebitda), total: 1, tone: 'good' }] : [])] } : { type: 'columns', label: `${short(c.name)}, last twelve months`, items: ['sales', 'ebitda', 'ebit', 'earn'].map(n => ({ label: LABEL[n], v: c.v[n] ?? 0, text: money(c.v[n]), tone: n === k ? '' : 'soft' })) }; },
    walk: [['sales', 'All four cover the last twelve months, so everyone is measured over the same stretch.'], ['ebitda', 'Click any EBITDA to see how it was put together.'], ['ebit', 'Take off depreciation and amortization and you get EBIT, operating profit.'], ['earn', 'Earnings come last, after interest and tax. They belong to the owners.']] },
  { id: 'multiples', name: 'Multiples', cols: MULTS, start: 'evEbitda',
    head: (c, r, t) => has(r.evEbitda) && has(t.med.evEbitda) ? `${short(c.name)} trades at ${x1(r.evEbitda)} EBITDA. The middle peer is at ${x1(t.med.evEbitda)}.` : 'Price divided by what the business makes.',
    pic: (cos, t, i, k) => { const m = MULTS.includes(k) ? k : 'evEbitda'; return { type: 'columns', label: `${LABEL[m]}. ${has(t.med[m]) ? 'The line is the peers’ median, ' + x1(t.med[m]) + '.' : 'No median yet.'}`, line: has(t.med[m]) ? t.med[m] : undefined, items: cos.map((c, n) => ({ label: short(c.name), v: has(t.rows[n][m]) ? t.rows[n][m] : 0, text: x1(t.rows[n][m]), tone: n ? 'soft' : '' })) }; },
    walk: [['evEbitda', 'Now sizes don’t matter. How many years of EBITDA does the price equal?'], ['pe', 'P/E uses market cap, because earnings belong to the owners alone.'], ['evSales', 'NM means the number underneath is zero or negative. We leave it out of the average.']] },
  { id: 'table', name: 'The table' },
];

let sheet = 0;
export function renderBuild(view, ctx) {
  ctx.cleanup();
  const { guide, store, toast } = ctx;
  let cos = store.get('cca', []), sel = null, editing = false, walk = 0, api = null, found = [], typed = '', news = null, ideas = null, none = false, gone = false, openParts = false, asked = 0, choosing = false;
  const undo = [], busy = new Set(), sh = () => SHEETS[sheet];
  view.innerHTML = `<div class="make" data-guide-frame>
    <header class="top"><h1 class="title" tabindex="-1">Build a CCA</h1><p class="reads" id="reads" role="status"></p>
      <div class="takes"><button type="button" class="btn" data-out="pdf">Export PDF</button><button type="button" class="btn quiet" data-out="xlsx">Export Excel</button></div></header>
    <div class="bench">
      <section class="book" aria-label="Comps table"><div class="fx"><output id="ref"></output><div id="fx"></div></div><div class="gridwrap" id="grid"></div><div id="parts" hidden></div>
        <div class="sheets" role="tablist" aria-label="Steps">${SHEETS.map((s, i) => `<button type="button" role="tab" data-s="${i}">${s.name}</button>`).join('')}</div></section>
      <figure class="pic" data-guide-side><div id="pic"></div><figcaption id="cap"></figcaption></figure>
    </div></div>`;
  const $ = id => view.querySelector('#' + id), grid = $('grid'), bench = view.querySelector('.bench');
  ctx.onLeave(() => { if (editing) finish(true); gone = true; });

  const save = () => store.set('cca', cos), snap = () => { undo.push(JSON.stringify(cos)); if (undo.length > 60) undo.shift(); };
  const get = lookup;
  const canFind = () => api && (api.sec || api.finnhub);

  // ---------- adding companies ----------
  const missing = (k, note) => ({ kind: '', label: '', date: '', flag: 'missing', note: note || 'Not filled in yet.' });
  function add(hit) {
    if (cos.some(c => hit.t ? c.t === hit.t : c.name.toLowerCase() === hit.name.toLowerCase())) { toast(`${hit.name} is already in the table.`); return; }
    if (sheet && cos.length >= MAX_ROWS) { toast(`The template has room for ${MAX_ROWS - 1} peers.`); return; }
    snap(); const c = { id: 'c' + Date.now() + Math.random().toString(36).slice(2, 6), name: hit.name, t: hit.t || '', cik: hit.cik || '', v: Object.fromEntries(INPUTS.map(k => [k, null])), src: Object.fromEntries(INPUTS.map(k => [k, missing(k)])) };
    if (sheet === 0) { cos[0] = c; news = ideas = null; none = false; } else cos.push(c);
    typed = ''; found = []; save(); build(); if (c.t && canFind()) fill(c); if (sheet === 0) { side(); after(c); } else guide.react('happy');
  }
  const put = (c, k, v, s) => { if (c.src[k]?.kind === 'you') return; c.v[k] = has(v) ? v : null; c.src[k] = s; };
  async function fill(c) {
    busy.add(c.id); refresh();
    const live = () => cos.find(x => x.id === c.id), one = async (what, ok, keys) => { try { const r = await get(what, { t: c.t }), n = live(); if (n) ok(n, r); } catch (e) { const n = live(); if (n) keys.forEach(k => { if (!has(n.v[k]) && n.src[k]?.kind !== 'you') n.src[k] = missing(k, `${e.message} Type it in and I’ll carry on.`); }); } save(); if (!gone) refresh(); };
    await Promise.all([
      one('company', (n, r) => { INPUTS.slice(1).forEach(k => put(n, k, r.v[k], r.src[k])); n.cik = r.cik; }, INPUTS.slice(1)),
      one('quote', (n, r) => put(n, 'price', r.price, r.src), ['price']),
    ]);
    busy.delete(c.id); if (gone) return; refresh();
    const n = live(); if (!n) return; const m = INPUTS.filter(k => !has(n.v[k])).length;
    if (sheet === 0 && n === cos[0]) after(n); else if (sheet === 1) guide.say(m ? `${short(n.name)} is in. ${m === 1 ? 'One number still needs' : m + ' numbers still need'} you.` : `${short(n.name)} is in, with all its numbers.`, { at: 'right', mood: m ? 'think' : 'happy', actions: [{ label: 'Go to Size', fn: () => open(2) }] });
  }
  async function side() { // peer ideas and news, only for a company we can look up
    const c = cos[0]; if (!c?.t || !canFind()) return; const id = c.id;
    const mine = () => !gone && cos[0]?.id === id;
    get('news', { t: c.t }).then(r => { if (mine()) { news = r; refresh(); } }).catch(() => {});
    get('peers', { t: c.t }).then(r => { if (mine()) { ideas = r.list; none = !r.list.length; if (sheet === 1) build(); } }).catch(() => { if (mine()) { ideas = []; none = true; if (sheet === 1) build(); } });
  }
  function after(c) {
    if (busy.has(c.id)) return guide.say(`Got it. Looking up ${short(c.name)} now.`, { at: 'right', mood: 'think' });
    const n = INPUTS.filter(k => has(c.v[k])).length;
    guide.say(n === INPUTS.length ? `I have all seven numbers for ${short(c.name)}. Now, who are its neighbours?` : n ? `I found ${n} of the 7 numbers for ${short(c.name)}. We’ll fill the rest as we go.` : `${short(c.name)} it is. Next, find companies like it.`, { at: 'right', mood: 'happy', actions: [{ label: 'Choose peers', fn: () => open(1) }] });
  }
  function sample() { snap(); cos = sampleTable(); news = ideas = null; none = false; save(); build(); guide.say('This is a sample table: Credo and four chip companies. Have a look around.', { at: 'right', mood: 'happy', actions: [{ label: 'Meet the peers', fn: () => open(1) }] }); }

  // ---------- sheets ----------
  function build() {
    const s = sh(), wide = s.id === 'table'; sel = null; editing = false;
    view.querySelectorAll('.sheets button').forEach((b, i) => { b.setAttribute('aria-selected', i === sheet); b.tabIndex = i === sheet ? 0 : -1; b.disabled = i > 0 && !cos.length; });
    const row = view.querySelector('.sheets'), on = row.children[sheet]; row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    bench.classList.toggle('wide', wide); view.querySelector('.fx').hidden = !s.cols; $('parts').hidden = true; document.body.dataset.guide = wide ? 'lane' : 'side';
    if (s.id === 'company' || s.id === 'peers') return finder();
    if (wide) { grid.innerHTML = full(); refresh(); return; }
    const M = s.id === 'multiples';
    grid.innerHTML = `<table class="xl co n${s.cols.length}" role="grid" aria-label="${s.name}"><thead><tr><th></th><th scope="col">A</th>${s.cols.map(k => `<th scope="col">${COL[k]}</th>`).join('')}</tr></thead><tbody>
      <tr class="yr"><th scope="row">4</th><td class="lb">Company</td>${s.cols.map(k => `<td>${LABEL[k]}</td>`).join('')}</tr>
      ${cos.map((c, i) => `<tr data-row="${i}" class="${i ? '' : 'me'}"><th scope="row">${TOP + i}</th><td class="lb">${esc(short(c.name))}</td>${s.cols.map(k => `<td role="gridcell" tabindex="-1" data-k="${k}" data-i="${i}" class="${INPUTS.includes(k) ? 'in' : 'out'}"></td>`).join('')}</tr>`).join('')}
      ${M ? ['Average', 'Median'].map((n, q) => `<tr class="sum"><th scope="row">${TOP + MAX_ROWS + q}</th><td class="lb">${n}</td>${s.cols.map(k => `<td data-sum="${q ? 'med' : 'avg'}" data-m="${k}"></td>`).join('')}</tr>`).join('') : ''}</tbody></table>`;
    select(grid.querySelector(`td[data-k="${s.start}"]`), false);
  }

  function finder() {
    const first = sheet === 0, c = cos[0];
    const off = api === false ? 'Lookups are off, because this page was opened as a file. Type any name and fill in the numbers yourself.' : api?.live ? `Company figures come live from the SEC. ${api.finnhub ? 'Prices come from your Finnhub key.' : 'You type the share price, or add a key in Data Settings.'}` : api?.saved ? `${api.count.toLocaleString('en-US')} US companies fill in from their SEC reports, collected ${api.saved}. You type the share price. For any other company, type its numbers.` : api && !api.finnhub ? 'Company figures fill in from the SEC. You type the share price.' : '';
    grid.innerHTML = `<div class="finder">
      ${first ? (c ? `<div class="pick"><p class="big">${esc(c.name)}${c.t ? ` <span>${esc(c.t)}</span>` : ''}</p><p id="tally"></p></div>` : '<p class="big">Which company do you want to value?</p>') : `<ul class="crew">${cos.slice(1).map((p, i) => `<li data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.t)}</span><i data-got="${i + 1}"></i><button type="button" data-drop="${i + 1}" aria-label="Remove ${esc(p.name)}">Remove</button></li>`).join('') || '<li class="none">No peers yet. Four or five good ones are plenty.</li>'}</ul>`}
      <label class="find"><span>${first ? (c ? 'Change the company' : 'Name or ticker') : 'Add a peer'}</span><input id="q" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="${first ? 'Credo or CRDO' : 'Name or ticker'}" aria-describedby="off"></label>
      <ul class="hits" id="hits" aria-label="Matches"></ul>
      ${first ? '' : hints()}
      <p class="off" id="off">${off}</p>${first ? `<p class="or"><button type="button" class="btn quiet" id="sample">${c ? 'Load the sample table instead' : 'Or open the sample table'}</button></p>` : ''}</div>`;
    const q = $('q'); q.value = typed; hits(); let t = 0;
    q.oninput = () => { if (choosing) { choosing = false; guide.say('Pick one from the list, or type the numbers yourself.', { at: 'right' }); } typed = q.value; clearTimeout(t); found = []; hits(); t = setTimeout(look, 260); };
    q.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); clearTimeout(t); choose(); };
    if ($('sample')) $('sample').onclick = sample; refresh();
  }
  function hints() { // ideas in groups, each saying where it came from; nothing joins the table until you press it
    if (none) return '<p class="off">I couldn’t find any likely peers for this one. Name some yourself, and check its yearly report for who it competes with.</p>'; if (!ideas) return cos[0]?.t && canFind() ? '<p class="off" role="status">Looking for likely peers…</p>' : '';
    const r = ideas.find(p => p.from === 'report'), z = ideas.find(p => p.from === 'size'), G = [['finnhub', 'Listed as similar by Finnhub'], ['report', r && `Named as competitors in <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(short(cos[0].name))}’s yearly report</a>, filed ${esc(r.date)}`], ['size', z && `Same SEC industry${z.trade ? ` (${esc(z.trade.toLowerCase())})` : ''}, closest in yearly sales`]];
    const left = ideas.filter(p => !cos.some(x => x.t === p.t)); if (!left.length) return '';
    return `<div class="ideas"><p><b>Ideas to check.</b> Press one to add it, if you’d defend the choice.</p>${G.map(([k, say]) => { const l = left.filter(p => p.from === k); return l.length ? `<p>${say}</p><div>${l.map(p => `<button type="button" data-idea="${esc(p.t)}">${esc(short(p.name))}</button>`).join('')}</div>` : ''; }).join('')}</div>`;
  }
  async function look() {
    const w = typed.trim(), n = ++asked; if (!w || !canFind()) return found;
    try { const r = await get('search', { q: w }); if (n === asked && !gone) { found = r.list; hits(); } } catch (e) { if (n === asked && !gone && $('off')) $('off').textContent = `${e.message} You can still type the numbers yourself.`; } return found;
  }
  async function choose() { // Enter: take the only match, otherwise ask
    const w = typed.trim(); if (!w) return; if (canFind()) await look(); if (gone) return;
    const exact = found.filter(h => h.exact); if (exact.length === 1) return add(exact[0]); if (found.length === 1) return add(found[0]);
    if (found.length) { choosing = true; guide.say(`I found ${found.length} that fit “${w}”. Which one do you mean?`, { at: 'right', mood: 'think' }); $('hits').querySelector('button')?.focus(); } else add({ name: w });
  }
  function hits() {
    const w = typed.trim(), el = $('hits'); if (!el) return;
    el.innerHTML = found.map((h, i) => `<li><button type="button" data-hit="${i}"><b>${esc(h.name)}</b><span>${esc(h.t)}</span></button></li>`).join('') + (w ? `<li><button type="button" data-own><b>Use “${esc(w)}”</b><span>type the numbers myself</span></button></li>` : '');
  }

  const KEYS = Object.keys(COL);
  const full = () => `<div class="tplwrap" tabindex="0" role="region" aria-label="The whole table"><table class="tpl"><caption>Comparable Company Analysis</caption><thead><tr class="g"><td></td><th colspan="5" scope="colgroup">Market Data</th><th colspan="4" scope="colgroup">Financial Data</th><th colspan="4" scope="colgroup">Valuation</th></tr><tr>${KEYS.map(k => `<th scope="col">${HEADS[k].filter(Boolean).join('<br>')}</th>`).join('')}</tr></thead><tbody><tr class="sp"><td colspan="14"></td></tr>${cos.map((c, i) => `<tr class="${i ? '' : 'me'}"><th scope="row">${esc(c.name)}</th>${KEYS.slice(1).map(k => `<td class="${INPUTS.includes(k) ? 'in' : ''}" data-k="${k}" data-i="${i}"></td>`).join('')}</tr>`).join('')}<tr class="sp"><td colspan="14"></td></tr>${['Average', 'Median'].map((n, q) => `<tr class="sum"><th scope="row">${n}</th><td colspan="9"></td>${MULTS.map(k => `<td data-sum="${q ? 'med' : 'avg'}" data-m="${k}"></td>`).join('')}</tr>`).join('')}</tbody></table><div class="notes"><b>Notes:</b>${NOTES.map(([n, i]) => `<p>• ${i ? `<em>${n}</em>` : n}</p>`).join('')}</div></div>`;

  // ---------- keeping the screen true ----------
  const write = (td, t) => { if (td.textContent !== t) { if (td.textContent && !td.querySelector('input')) { td.classList.remove('hot'); void td.offsetWidth; td.classList.add('hot'); } td.textContent = t; } };
  function refresh() {
    if (gone) return; const t = solveTable(cos), s = sh(), i = sel ? Number(sel.dataset.i) : 0, k = sel?.dataset.k;
    grid.querySelectorAll('td[data-k]').forEach(td => {
      const c = cos[td.dataset.i], n = td.dataset.k; if (!c || (editing && td === sel)) return; const mine = INPUTS.includes(n), v = mine ? c.v[n] : t.rows[td.dataset.i][n], wait = v == null && busy.has(c.id) && mine;
      write(td, v == null ? (wait ? '…' : s.id === 'table' ? '' : mine ? 'Add' : '?') : show(n, v)); td.classList.toggle('gap', v == null && !wait); td.classList.toggle('neg', has(v) && v < 0 && mine); td.classList.toggle('look', mine && has(v) && c.src[n]?.flag === 'check');
    });
    grid.querySelectorAll('[data-sum]').forEach(td => write(td, show(td.dataset.m, t[td.dataset.sum][td.dataset.m]) || (s.id === 'table' ? '' : '?')));
    grid.querySelectorAll('[data-got]').forEach(e => { const c = cos[e.dataset.got]; if (c) e.textContent = busy.has(c.id) ? 'Looking…' : `${INPUTS.filter(n => has(c.v[n])).length} of 7 numbers`; });
    const todo = cos.flatMap(c => INPUTS.map(n => has(c.v[n]) ? c.src[n]?.flag === 'check' ? 'check' : '' : 'gap')), gaps = todo.filter(x => x === 'gap').length, checks = todo.filter(x => x === 'check').length;
    if ($('tally')) $('tally').textContent = busy.has(cos[0].id) ? 'Looking up its numbers…' : `${INPUTS.filter(n => has(cos[0].v[n])).length} of 7 numbers filled in.`;
    const left = [gaps && `${gaps} ${gaps === 1 ? 'number is' : 'numbers are'} missing`, checks && `${checks} ${checks === 1 ? 'needs' : 'need'} a second look`].filter(Boolean).join(', ');
    $('reads').textContent = s.id === 'company' ? (cos[0] ? `We’re valuing ${short(cos[0].name)}.` : 'Start with one company you’re curious about.') : s.id === 'peers' ? (cos.length > 1 ? `${cos.length - 1} ${cos.length === 2 ? 'peer' : 'peers'} so far.` : 'Pick companies that do the same thing.') : s.id === 'table' ? (left ? left + '.' : 'Every number is in. This is what your files will look like.') : s.head(cos[i], t.rows[i], t);
    view.querySelectorAll('[data-out]').forEach(b => { b.disabled = !cos.length; });
    picture(t, i, k); bar();
  }
  function picture(t, i, k) {
    const s = sh(), pic = $('pic'), cap = $('cap'); if (s.id === 'table') return;
    if (s.pic) { if (pic.dataset.t === 'text') { delete pic.dataset.t; pic.innerHTML = ''; } const p = s.pic(cos, t, i, k); draw(pic, p); cap.textContent = p.label; return; }
    pic.dataset.t = 'text'; pic.className = 'side'; pic.removeAttribute('role'); pic.removeAttribute('aria-label'); cap.textContent = '';
    if (s.id === 'peers') { pic.innerHTML = '<h2>A good peer</h2><ol class="rubric"><li><b>Sells the same kind of thing</b> to the same kind of customer.</li><li><b>Is a similar size.</b> A corner shop and a supermarket chain live by different rules.</li><li><b>Grows at a similar speed</b> and keeps a similar slice as profit.</li><li><b>Is listed too,</b> so it has a price to compare.</li></ol>'; return; }
    pic.innerHTML = news?.list?.length ? `<h2>${news.kind === 'news' ? 'In the news' : 'Latest filings'}</h2><ul class="news">${news.list.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><span>${esc(n.by)}, ${esc(n.date)}</span></li>`).join('')}</ul><p class="via">From ${esc(news.from)}</p>` : '<h2>How this goes</h2><ol class="rubric"><li><b>Pick a company</b> you want to put a value on.</li><li><b>Pick its peers,</b> four or five businesses like it.</li><li><b>Fill in seven numbers</b> for each. I look up what I can and tell you where it came from.</li><li><b>Compare the multiples</b> and save the table.</li></ol>';
  }
  function bar() {
    if (!sel) return; const c = cos[sel.dataset.i], k = sel.dataset.k, fx = $('fx'), mine = INPUTS.includes(k), s = c.src[k] || {}, t = solveTable(cos), v = mine ? c.v[k] : t.rows[sel.dataset.i][k]; $('ref').textContent = COL[k] + (TOP + Number(sel.dataset.i));
    if (!mine) { const need = v == null && FROM[k].find(n => (INPUTS.includes(n) ? c.v[n] : t.rows[sel.dataset.i][n]) == null); fx.innerHTML = `<p><b>${LABEL[k]}</b> ${v === NM ? `NM, not meaningful: ${LABEL[FROM[k][1]]} is ${c.v[FROM[k][1]] < 0 ? 'below zero' : 'zero'}.` : need ? `Waiting for ${LABEL[need]}.` : WORDS[k]}</p>`; $('parts').hidden = true; return; }
    const where = [s.label, s.period, s.date && (s.kind === 'sec' ? 'filed ' : '') + s.date].filter(Boolean).join(', ');
    fx.innerHTML = `<p><b>${LABEL[k]}</b> ${where && has(v) ? (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(where)}</a>` : esc(where)) + '. ' : has(v) ? '' : HINT[k] + ' '}${s.note ? `<span class="${s.flag || ''}">${esc(s.note)}</span>` : has(v) && !where ? HINT[k] : ''}</p>${has(v) && s.flag === 'check' ? '<button type="button" class="okay" id="okay">Looks right</button>' : ''}`;
    if ($('okay')) $('okay').onclick = () => { snap(); s.flag = ''; s.note = `You checked this on ${today()}. ${s.note}`; save(); refresh(); sel.focus({ preventScroll: true }); };
    const P = $('parts'), list = s.parts || []; P.hidden = list.length < 2; if (P.hidden) return; const id = c.id + k; if (P.dataset.id === id + v) return; P.dataset.id = id + v;
    P.innerHTML = `<details${openParts ? ' open' : ''}><summary>How this number was built</summary><table>${list.map(p => `<tr><td>${esc((p.of ? p.of + ': ' : '') + p.label)}</td><td>${p.start ? esc(p.start) + ' to ' : ''}${esc(p.end)}</td><td><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.form)}</a></td><td>${show(k, p.v)}</td></tr>`).join('')}</table></details>`; P.firstChild.ontoggle = e => { openParts = e.target.open; };
  }

  // ---------- cells ----------
  function select(td, focus = true) {
    if (!td) return; if (editing) finish(true); grid.querySelectorAll('.sel,.src').forEach(x => x.classList.remove('sel', 'src')); sel = td; td.classList.add('sel');
    grid.querySelectorAll('td[tabindex]').forEach(x => { x.tabIndex = x === td ? 0 : -1; });
    (FROM[td.dataset.k] || []).forEach(k => grid.querySelector(`td[data-k="${k}"][data-i="${td.dataset.i}"]`)?.classList.add('src')); if (focus) td.focus(); refresh();
  }
  const lo = { price: 0, shares: 0, sales: 0 };
  const read = (k, raw) => { const v = parseNum(raw); return isFinite(v) && Math.abs(v) < 1e9 && (lo[k] == null || v >= 0) && !(v === 0 && (k === 'price' || k === 'shares')) ? v : undefined; };
  function edit(start) {
    if (editing || !sel?.classList.contains('in')) return; const c = cos[sel.dataset.i], k = sel.dataset.k; editing = true; snap(); const before = JSON.stringify([c.v[k], c.src[k]]);
    sel.innerHTML = '<input autocomplete="off" spellcheck="false" inputmode="text">'; const inp = sel.firstChild; inp.setAttribute('aria-label', `${LABEL[k]}, ${c.name}`); inp.value = start ?? (has(c.v[k]) ? String(+c.v[k].toFixed(4)) : ''); inp.before_ = before; inp.start = start == null ? inp.value : null; inp.focus(); if (start == null) inp.select();
    inp.oninput = () => { const v = read(k, inp.value); inp.classList.toggle('no', v === undefined && !!inp.value.trim()); if (v !== undefined) { c.v[k] = v; c.src[k] = { kind: 'you', label: 'Typed by you', date: today(), flag: '', note: '' }; save(); refresh(); } };
    inp.onblur = () => editing && finish(true); if (start != null) inp.oninput();
  }
  function finish(keep) {
    if (!editing) return; const inp = sel.querySelector('input'), c = cos[sel.dataset.i], k = sel.dataset.k, raw = inp.value.trim(), bad = raw && read(k, raw) === undefined; editing = false;
    if (!keep || bad || (raw === inp.start && raw)) { [c.v[k], c.src[k]] = JSON.parse(inp.before_); } else if (!raw && has(JSON.parse(inp.before_)[0])) { c.v[k] = null; c.src[k] = missing(k, 'You cleared this one.'); }
    if (JSON.stringify([c.v[k], c.src[k]]) === inp.before_) undo.pop();
    if (keep && bad) toast(lo[k] === 0 ? `${LABEL[k]} has to be a number above zero.` : `${LABEL[k]} needs a number. Use a minus sign or brackets for a loss.`); save(); sel.textContent = ''; refresh();
  }
  const step = d => { const all = [...grid.querySelectorAll('td.in')], w = grid.querySelectorAll('tbody tr[data-row="0"] td.in').length, by = all.map((_, n) => all[(n % cos.length) * w + Math.floor(n / cos.length)]), n = by.indexOf(sel) + d; if (by[n]) { select(by[n]); return true; } return false; };
  grid.addEventListener('pointerdown', e => { const td = e.target.closest('.xl td[data-k]'); if (!td || e.target.closest('input')) return; e.preventDefault(); const again = td === sel; select(td); if (again || e.pointerType === 'touch') edit(); });
  grid.addEventListener('focusin', e => { const td = e.target.closest('.xl td[data-k]'); if (td && td !== sel) select(td, false); });
  grid.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.hit) add(found[b.dataset.hit]); else if ('own' in b.dataset) add({ name: typed.trim() }); else if (b.dataset.idea) add(ideas.find(p => p.t === b.dataset.idea)); else if (b.dataset.drop) { snap(); const [c] = cos.splice(Number(b.dataset.drop), 1); save(); build(); toast(`${c.name} is out. Press ⌘Z to bring it back.`); $('q')?.focus(); } });
  grid.addEventListener('keydown', e => {
    if (!sel || !e.target.closest('.xl')) return;
    if (editing) { if (e.key === 'Enter') { e.preventDefault(); finish(true); step(e.shiftKey ? -1 : 1) || sel.focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); sel.focus(); } else if (e.key === 'Tab') { finish(true); if (step(e.shiftKey ? -1 : 1)) e.preventDefault(); } return; }
    const A = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (A) { e.preventDefault(); const ks = sh().cols, k = ks[ks.indexOf(sel.dataset.k) + A[1]], i = Number(sel.dataset.i) + A[0]; select(grid.querySelector(`td[data-k="${k}"][data-i="${i}"]`)); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); edit(); } else if ((e.key === 'Backspace' || e.key === 'Delete') && sel.classList.contains('in')) { e.preventDefault(); edit(''); } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1 && /[\d$.(=\-]/.test(e.key) && sel.classList.contains('in')) { e.preventDefault(); edit(e.key); }
  });
  const keys = e => { if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !editing && undo.length && !e.target.matches?.('input')) { e.preventDefault(); cos = JSON.parse(undo.pop()); save(); if (!cos.length) sheet = 0; build(); refresh(); } };
  addEventListener('keydown', keys); ctx.onLeave(() => removeEventListener('keydown', keys));
  const tabs = view.querySelector('.sheets'); tabs.onclick = e => { const b = e.target.closest('[data-s]'); if (b) open(Number(b.dataset.s)); };
  tabs.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && SHEETS[sheet + d] && cos.length) { open(sheet + d); tabs.children[sheet].focus(); } };

  // ---------- saving and the tour ----------
  function exportNow(kind) {
    if (!cos.length) return; const gaps = cos.reduce((n, c) => n + INPUTS.filter(k => !has(c.v[k]) || c.src[k]?.flag === 'check').length, 0);
    try {
      const f = kind === 'xlsx' ? exportXlsx(cos) : exportTemplatePdf(cos, HEADS, NOTES, sourceRows(cos)), other = kind === 'xlsx' ? ['Export PDF', 'pdf'] : ['Export Excel', 'xlsx'];
      guide.say(`Saved as ${f}. ${gaps ? `${gaps === 1 ? 'One number is' : gaps + ' numbers are'} still marked missing or worth checking.` : kind === 'xlsx' ? 'Change a blue number and it recalculates.' : 'The pages after the table list every source.'}`, { at: 'bottom', mood: gaps ? 'think' : 'excited', actions: [{ label: other[0], fn: () => exportNow(other[1]) }, { label: 'Fix a broken one', fn: () => ctx.go('#fix') }] });
    } catch (err) { guide.react('worried'); toast(err.message || 'The file did not save. Try again.'); }
  }
  view.querySelector('.takes').onclick = e => { const b = e.target.closest('[data-out]'); if (b) { if (editing) finish(true); exportNow(b.dataset.out); } };
  const over = { label: 'Start over', fn: () => { snap(); cos = []; news = ideas = null; none = false; typed = ''; save(); open(0); toast('Cleared. Press ⌘Z to bring it back.'); } };
  const again = { label: 'Look it all up again', fn: () => cos.filter(c => c.t).forEach(fill) };
  function tour() {
    const s = sh(), menu = canFind() && cos.length ? [again, over] : [over];
    if (s.id === 'company') return cos.length ? guide.say(`We’re on ${short(cos[0].name)}. Carry on, or pick someone new?`, { at: 'right', mood: 'happy', menu, actions: [{ label: cos.length > 1 ? 'Carry on' : 'Choose peers', fn: () => open(cos.length > 1 ? 2 : 1) }] }) : guide.say('Hi, I’m Ally. Tell me a company and we’ll find out what its neighbours say it’s worth.', { at: 'right', mood: 'happy' });
    if (s.id === 'peers') return guide.say(cos.length > 1 ? 'Look them over. Would you put these companies side by side?' : 'Name a few companies that do what this one does.', { at: 'right', mood: 'think', menu, actions: cos.length > 1 ? [{ label: 'Go to Size', fn: () => open(2) }] : [] });
    if (s.id === 'table') return guide.say('There it is, the whole thing. Take it with you?', { at: 'bottom', mood: 'proud', menu, actions: [{ label: 'Export PDF', fn: () => exportNow('pdf') }, { label: 'Export Excel', fn: () => exportNow('xlsx') }] });
    const w = s.walk[walk], last = walk === s.walk.length - 1; select(grid.querySelector(`td[data-k="${w[0]}"]`), false);
    guide.say(w[1], { at: 'right', mood: walk ? '' : { size: 'happy', debt: 'think', profit: 'think', multiples: 'wow' }[s.id], menu, actions: [{ label: last ? `Go to ${SHEETS[sheet + 1].name}` : 'Next', fn: () => { if (last) open(sheet + 1); else { walk++; tour(); } } }] });
  }
  function open(n) { if (editing) finish(true); if (n && !cos.length) n = 0; sheet = n; walk = 0; typed = ''; found = []; const p = $('pic'); p.innerHTML = ''; p.className = ''; delete p.dataset.t; $('cap').textContent = ''; build(); refresh(); tour(); }
  if (sheet && !cos.length) sheet = 0; open(sheet);
  (location.protocol !== 'file:' ? get('status') : Promise.reject()).then(r => { api = r; }).catch(() => { api = false; }).then(() => { if (gone) return; if (sheet < 2) build(); side(); });
}
