// Fix the broken comps table: read a company's file, find the cell that disagrees with it, and put it right.
import { INPUTS, MULTS, LABEL, NM, show } from './cca.js';
import { LEVELS, FLOWS, newGame, solve, parseAnswer, repair, giveUp, score } from './fix-game.js';
import { COL } from './xlsx.js';
import { esc } from './viz.js';

const RULE = { mcap: 'Price × diluted shares', ev: 'Market cap + net debt', evSales: 'EV ÷ sales', evEbitda: 'EV ÷ EBITDA', evEbit: 'EV ÷ EBIT', pe: 'Market cap ÷ earnings', price: 'From the file', shares: 'Diluted shares, in millions', netDebt: 'Debt − cash', sales: 'Last twelve months', ebitda: 'EBIT + depreciation and amortization', ebit: 'Last twelve months', earn: 'Last twelve months' };
const FLOW = { sales: 'Sales', ebit: 'EBIT', da: 'D&amp;A', earn: 'Earnings' }, TOP = 6;
export function fixLine(store) { const b = store.get('fix', {}), n = Object.keys(b).length; return n ? `Fix the broken table: ${n} of ${LEVELS.length} levels solved` : 'Fix the broken comps table'; }

export function renderFix(view, ctx, level) {
  ctx.cleanup(); document.body.dataset.guide = 'side';
  const { guide, store } = ctx, best = store.get('fix', {}), lv = level >= 1 && level <= LEVELS.length ? level : (LEVELS.findIndex((_, i) => !best[i + 1]) + 1 || LEVELS.length), L = LEVELS[lv - 1];
  let g = newGame(lv, 1 + Math.floor(Math.random() * 1e6)), at = [0, L.cols[0]], over = false;
  const f1 = v => show('sales', v), left = () => g.errors.filter(e => !e.done);
  view.innerHTML = `<div class="make fixer" data-guide-frame>
    <header class="top"><h1 class="title" tabindex="-1">Fix the table</h1><p class="reads" id="reads" role="status"></p>
      <div class="takes"><button type="button" class="btn quiet" id="hint">Hint</button><button type="button" class="btn" id="done">${L.hidden ? 'That’s all of them' : 'Show me'}</button></div></header>
    <div class="bench">
      <section class="book" aria-label="A comps table with mistakes in it"><div class="fx"><output id="ref"></output><form id="fix" autocomplete="off"></form></div>
        <div class="gridwrap" id="grid" tabindex="-1"></div><ol class="log" id="log" aria-label="What you’ve fixed"></ol>
        <div class="sheets" role="tablist" aria-label="Levels">${LEVELS.map((x, i) => `<button type="button" role="tab" aria-selected="${i + 1 === lv}" tabindex="${i + 1 === lv ? 0 : -1}" data-l="${i + 1}">${x.name}${best[i + 1] != null ? ` <small>${best[i + 1]}</small>` : ''}</button>`).join('')}</div></section>
      <aside class="pic file" data-guide-side aria-label="Company file"><div id="file"></div><button type="button" class="jump" data-to="fix">Back to the table</button></aside>
    </div></div>`;
  const $ = id => view.querySelector('#' + id), grid = $('grid');

  function table() {
    const small = { name: 'Company', price: 'Price', shares: 'Diluted shares', mcap: 'Market cap', netDebt: 'Net debt', evSales: 'EV/ Sales', evEbitda: 'EV/ EBITDA', evEbit: 'EV/ EBIT' }, head = k => small[k] || LABEL[k];
    grid.innerHTML = `<table class="xl fixt w${g.cols.length}" role="grid" aria-label="Comps for ${esc(g.trade)}"><thead><tr><th></th><th scope="col">A</th>${g.cols.map(k => `<th scope="col">${COL[k]}</th>`).join('')}</tr></thead><tbody><tr class="yr"><th scope="row">4</th><td class="lb">Company</td>${g.cols.map(k => `<td>${head(k)}</td>`).join('')}</tr>
      ${g.cos.map((c, i) => `<tr data-row="${i}" class="${i ? '' : 'me'}"><th scope="row">${TOP + i}</th><td class="lb" role="gridcell" tabindex="-1" data-i="${i}" data-k="name">${esc(c.name)}</td>${g.cols.map(k => `<td role="gridcell" tabindex="-1" data-i="${i}" data-k="${k}" class="${INPUTS.includes(k) ? 'in' : 'out'}"></td>`).join('')}</tr>`).join('')}
      ${['Average', 'Median'].map((n, q) => `<tr class="sum"><th scope="row">${17 + q}</th><td class="lb">${n}</td>${g.cols.map(k => MULTS.includes(k) ? `<td data-sum="${q ? 'med' : 'avg'}" data-m="${k}"></td>` : '<td></td>').join('')}</tr>`).join('')}</tbody></table>`;
  }
  function paint() {
    const S = solve(g.cos, g.flaws);
    grid.querySelectorAll('td[data-k]').forEach(td => {
      const i = Number(td.dataset.i), k = td.dataset.k, on = at[0] === i && at[1] === k; td.classList.toggle('sel', on); td.tabIndex = on ? 0 : -1; td.parentNode.classList.toggle('gone', !!g.cos[i].gone);
      const e = g.errors.find(x => x.i === i && x.k === k && x.done); td.classList.toggle('fixed', e?.done === 'fixed'); td.classList.toggle('shown', e?.done === 'shown'); if (k === 'name') return;
      const v = INPUTS.includes(k) ? g.cos[i].v[k] : S.rows[i][k], t = show(k, v); if (td.textContent && td.textContent !== t) { td.classList.remove('hot'); void td.offsetWidth; td.classList.add('hot'); } td.textContent = t; td.classList.toggle('long', t.length > 7 && g.cols.length > 11 || t.length > 9); td.classList.toggle('neg', typeof v === 'number' && v < 0);
    });
    grid.querySelectorAll('[data-sum]').forEach(td => { const t = show(td.dataset.m, S[td.dataset.sum][td.dataset.m]); if (td.textContent && td.textContent !== t) { td.classList.remove('hot'); void td.offsetWidth; td.classList.add('hot'); } td.textContent = t; });
    const n = left().length, all = g.errors.length;
    $('reads').textContent = over ? `Score: ${score(g)} out of 100.` : g.hidden ? (all - n ? `${all - n} fixed. Are there more?` : 'I won’t say how many mistakes there are.') : all - n ? `${all - n} of ${all} fixed.` : `${all === 1 ? 'One thing is' : all + ' things are'} wrong. Check the numbers against each company’s file.`;
    $('log').innerHTML = g.errors.filter(e => e.done).map(e => `<li data-r="${e.done}"><b>${esc(e.kind === 'peer' ? e.name : g.cos[e.i].name + ', ' + LABEL[e.k])}</b> ${esc(e.why)}</li>`).join('');
    $('hint').disabled = over; $('done').textContent = over ? 'New table' : L.hidden ? 'That’s all of them' : 'Show me'; file(); bar();
  }
  function file() {
    const c = g.cos[at[0]], f = c.file, u = f.unit, n = v => u === 1 ? f1(v) : (v < 0 ? '(' : '') + Math.round(Math.abs(v) * u).toLocaleString('en-US') + (v < 0 ? ')' : ''), shares = v => v.toFixed(1) + 'M';
    const rows = g.build ? `<table><thead><tr><td></td><th scope="col">Last full year</th><th scope="col">This half</th><th scope="col">Same half, last year</th></tr></thead><tbody>${FLOWS.map(k => `<tr><th scope="row"${k === 'da' ? ' title="Depreciation and amortization"' : ''}>${FLOW[k]}</th><td>${n(f.flow[k].year)}</td><td>${n(f.flow[k].now)}</td><td>${n(f.flow[k].then)}</td></tr>`).join('')}</tbody></table>`
      : `<table>${lv > 2 ? '<thead><tr><td></td><th scope="col">Last full year</th><th scope="col">Last 12 months</th></tr></thead>' : ''}<tbody>${FLOWS.map(k => `<tr><th scope="row"${k === 'da' ? ' title="Depreciation and amortization"' : ''}>${FLOW[k]}</th>${lv > 2 ? `<td>${n(f.flow[k].year)}</td>` : ''}<td>${n(f.flow[k].ltm)}</td></tr>`).join('')}</tbody></table>`;
    $('file').innerHTML = `<h2>${esc(c.name)}</h2><p>${esc(c.does)} <span class="via">(Made up.)</span></p><table><tbody><tr><th scope="row">Share price</th><td>${show('price', f.price)}</td></tr><tr><th scope="row">Basic shares</th><td>${shares(f.basic)}</td></tr><tr><th scope="row">Diluted shares</th><td>${shares(f.shares)}</td></tr></tbody></table>
      <p class="unit">The figures below are in <b>$ ${u === 1 ? 'millions' : 'thousands'}</b>.</p><table><tbody><tr><th scope="row">Debt</th><td>${n(f.debt)}</td></tr><tr><th scope="row">Cash</th><td>${n(f.cash)}</td></tr></tbody></table>${rows}`;
  }
  function bar() {
    const [i, k] = at, box = $('fix'), c = g.cos[i]; $('ref').textContent = (k === 'name' ? 'A' : COL[k]) + (TOP + i);
    if (over) { box.innerHTML = '<p>All done. Read what happened below, or take a new table.</p>'; return; }
    if (k === 'name') { box.innerHTML = c.gone ? '<p>Taken out of the table.</p>' : `<p><b>${esc(c.name)}</b> ${esc(c.does)}</p>${i ? '<button type="button" class="okay" id="out">Take it out</button>' : ''}`; if ($('out')) $('out').onclick = () => tryFix('out'); return; }
    if (c.gone || g.errors.some(e => e.i === i && e.k === k && e.done)) { box.innerHTML = '<p>This one is sorted.</p>'; return; }
    box.innerHTML = `<label><b>${LABEL[k]}</b> ${RULE[k]}. It should be</label><input id="a" type="text" inputmode="text" spellcheck="false" maxlength="40" aria-label="The right ${LABEL[k]} for ${esc(c.name)}. You can type a sum."><button class="okay">Fix it</button>${MULTS.includes(k) ? '<button type="button" class="okay soft" id="nm">NM</button>' : ''}<button type="button" class="jump" data-to="file">See ${esc(c.name)}’s file</button>`;
    if ($('nm')) $('nm').onclick = () => tryFix(NM);
  }
  $('fix').onsubmit = e => { e.preventDefault(); const box = $('a'); if (!box?.value.trim()) return; const v = parseAnswer(box.value); if (v == null) { guide.say('I can read a number, a small sum like 200 + 130 − 90, or NM.', { at: 'right', mood: 'think' }); return; } tryFix(v); };

  function tryFix(answer) {
    const [i, k] = at, r = repair(g, i, k, answer);
    if (r.ok) {
      if (!left().length && !g.hidden) return finish(); paint(); guide.say(r.e.why, { at: 'right', mood: 'excited', actions: g.hidden ? [{ label: 'Keep looking', fn: () => guide.say('Take your time. Press the button at the top when you think it’s clean.', { at: 'right' }) }] : [] }); grid.querySelector('.sel')?.focus({ preventScroll: true }); return;
    }
    guide.say(r.say, { at: 'right', mood: r.follows || r.near ? 'think' : 'oops' }); $('a')?.select();
  }
  $('hint').onclick = () => {
    const e = left().sort((a, b) => b.hints - a.hints || a.i - b.i).find(x => x.hints < 2); if (!e) { guide.say(left().length ? 'Those are all my hints. Compare that row with its file, line by line.' : 'I have nothing left to hint at.', { at: 'right', mood: 'think' }); return; }
    if (e.hints++) { select(e.i, 'name'); guide.say(`Look closely at ${g.cos[e.i].name}. Its file is open.`, { at: 'right', mood: 'think' }); } else guide.say(e.hint, { at: 'right', mood: 'think', actions: [{ label: 'One more hint', fn: () => $('hint').click() }] });
  };
  $('done').onclick = () => {
    if (over) return fresh(); const n = left().length;
    if (n && !g.sure) { g.sure = true; guide.say(g.hidden ? 'Finish now? I’ll show you anything you missed.' : 'Want me to show you? It won’t score, but you’ll see why.', { at: 'right', mood: 'think', actions: [{ label: g.hidden ? 'Finish' : 'Show me', fn: finish }, { label: 'Keep looking', fn: () => { g.sure = false; guide.react('happy'); } }] }); return; } finish();
  };
  function finish() {
    const missed = left(); missed.forEach(e => giveUp(g, e)); over = true; const s = score(g), old = best[lv]; if (!missed.length && !(old >= s)) { best[lv] = s; store.set('fix', best); const t = view.querySelector(`[data-l="${lv}"]`); t.innerHTML = `${L.name} <small>${s}</small>`; }
    paint(); const one = g.errors.length === 1, next = lv < LEVELS.length && !missed.length ? [{ label: `Try ${LEVELS[lv].name}`, fn: () => ctx.go('#fix/' + (lv + 1)) }] : [];
    guide.say(missed.length ? `${missed.length === 1 ? 'One got' : missed.length + ' got'} away. The reasons are under the table, so the next one will be easier.` : `${one ? 'You found it' : 'You found them all'}. ${s} out of 100. ${s === 100 ? 'Spotless.' : 'Hints and wrong tries cost a little.'}`, { at: 'right', mood: missed.length ? 'think' : 'proud', actions: [...next, { label: 'Another table', fn: fresh }] });
  }
  function fresh() { g = newGame(lv, 1 + Math.floor(Math.random() * 1e6)); over = false; at = [0, L.cols[0]]; table(); paint(); hello(); }
  const hello = () => guide.say([`These ${g.trade} are made up, and so is one mistake. Click a cell to compare it with the company’s file.`, 'Two mistakes this time, in two different companies. Start with the odd-looking numbers.', 'Three mistakes. Some correct numbers will look strange, so trust the files.', 'The hard one. You’ll have to build the last twelve months yourself. You can type sums.'][lv - 1], { at: 'right', mood: lv === 4 ? 'wow' : 'happy' });

  function select(i, k, focus) { at = [i, k]; paint(); if (focus) grid.querySelector('.sel')?.focus(); }
  grid.addEventListener('click', e => { const td = e.target.closest('td[data-k]'); if (td) { select(Number(td.dataset.i), td.dataset.k); if (innerWidth >= 1120 && $('a')) $('a').focus({ preventScroll: true }); else td.focus({ preventScroll: true }); } });
  grid.addEventListener('keydown', e => {
    const A = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key], ks = ['name', ...g.cols];
    if (A) { e.preventDefault(); select(Math.max(0, Math.min(g.cos.length - 1, at[0] + A[0])), ks[Math.max(0, Math.min(ks.length - 1, ks.indexOf(at[1]) + A[1]))], true); } else if (e.key === 'Enter') { e.preventDefault(); ($('a') || $('out'))?.focus(); }
  });
  view.querySelector('.fixer').addEventListener('click', e => { const b = e.target.closest('.jump'); if (b) { $(b.dataset.to).scrollIntoView({ block: b.dataset.to === 'file' ? 'start' : 'center', behavior: ctx.reduced() ? 'auto' : 'smooth' }); } });
  $('fix').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); grid.querySelector('.sel')?.focus(); } });
  const tabs = view.querySelector('.sheets'); tabs.onclick = e => { const b = e.target.closest('[data-l]'); if (b) Number(b.dataset.l) === lv ? fresh() : ctx.go('#fix/' + b.dataset.l); };
  tabs.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && LEVELS[lv - 1 + d]) ctx.go('#fix/' + (lv + d)); };
  table(); paint(); hello();
}
