// Small live diagrams. Every one redraws in place, so bars glide instead of jumping.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const money = (v, d = 0) => !isFinite(v) ? '—' : (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (v, d = 0) => !isFinite(v) ? '—' : (v * 100).toFixed(d) + '%';
export const big = v => { // $ millions in, short text out
  if (!isFinite(v)) return '—';
  const a = Math.abs(v), s = v < 0 ? '-$' : '$';
  return a >= 1e6 ? s + (a / 1e6).toFixed(2) + 'T' : a >= 1e3 ? s + (a / 1e3).toFixed(1) + 'B' : s + a.toFixed(a < 10 ? 1 : 0) + 'M';
};

function sync(host, cls, items, make) {
  while (host.children.length > items.length) host.lastChild.remove();
  while (host.children.length < items.length) { const d = document.createElement('div'); d.className = cls; d.innerHTML = make; host.append(d); }
  return [...host.children];
}

// items: [{ label, v, text, ghost?, tone? }]. ghost draws the untouched amount as an outline.
function columns(el, { items, label, line }) {
  if (el.dataset.t !== 'columns') { el.dataset.t = 'columns'; el.className = 'dg dg-cols'; el.innerHTML = ''; }
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', (label ? label + '. ' : '') + items.map(i => `${i.label}: ${i.text}`).join(', '));
  const hi = Math.max(1e-9, line || 0, ...items.map(i => Math.max(i.v || 0, i.ghost || 0, 0))), lo = Math.min(0, ...items.map(i => i.v || 0)), span = (hi - lo) * 1.02;
  sync(el, 'dg-col', items, '<div class="dg-track"><i class="dg-ghost"></i><i class="dg-bar"></i><b></b><u class="dg-line"></u></div><span></span>').forEach((d, k) => {
    const it = items[k], v = isFinite(it.v) ? it.v : 0, base = -lo / span * 100, h = Math.abs(v) / span * 100;
    const [ghost, bar, val, rule] = d.firstChild.children; rule.hidden = !isFinite(line ?? NaN); if (!rule.hidden) rule.style.bottom = (line - lo) / span * 100 + '%';
    bar.style.height = h + '%'; bar.style.bottom = (v >= 0 ? base : base - h) + '%'; bar.dataset.tone = it.tone || '';
    ghost.style.height = (it.ghost || 0) / span * 100 + '%'; ghost.style.bottom = base + '%'; ghost.hidden = it.ghost == null;
    val.textContent = it.text; val.style.bottom = base + Math.max(v >= 0 ? h : 0, (it.ghost || 0) / span * 100) + '%';
    d.lastChild.textContent = it.label; d.classList.toggle('on', !!it.on);
  });
}

// items: [{ label, v, text, total? }]. Totals stand on the floor, the others hang from the running sum.
function steps(el, { items, label }) {
  if (el.dataset.t !== 'steps') { el.dataset.t = 'steps'; el.className = 'dg dg-cols dg-steps'; el.innerHTML = ''; }
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', (label ? label + '. ' : '') + items.map(i => `${i.label}: ${i.text}`).join(', '));
  let run = 0; const seg = items.map(i => { const v = isFinite(i.v) ? i.v : 0, from = i.total ? 0 : run, to = i.total ? v : run + v; run = to; return [from, to]; });
  const hi = Math.max(1e-9, ...seg.flat()), lo = Math.min(0, ...seg.flat()), span = (hi - lo) * 1.02;
  sync(el, 'dg-col', items, '<div class="dg-track"><i class="dg-bar"></i><b></b></div><span></span>').forEach((d, k) => {
    const [a, b] = seg[k], [bar, val] = d.firstChild.children;
    bar.style.bottom = (Math.min(a, b) - lo) / span * 100 + '%'; bar.style.height = Math.max(0.6, Math.abs(b - a) / span * 100) + '%';
    bar.dataset.tone = items[k].tone || (items[k].total ? '' : b < a ? 'out' : 'in');
    val.textContent = items[k].text; val.style.bottom = (Math.max(a, b) - lo) / span * 100 + '%'; d.lastChild.textContent = items[k].label;
  });
}

// items: [{ label, v, text, tone? }]. One bar, cut into slices.
function slices(el, { items, label }) {
  if (el.dataset.t !== 'slices') { el.dataset.t = 'slices'; el.className = 'dg dg-slices'; el.innerHTML = '<div class="dg-bar1"></div><div class="dg-keys"></div>'; }
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', (label ? label + '. ' : '') + items.map(i => `${i.label}: ${i.text}`).join(', '));
  const total = items.reduce((a, i) => a + Math.max(0, i.v || 0), 0) || 1;
  sync(el.firstChild, 'dg-slice', items, '').forEach((d, k) => { d.style.flexGrow = Math.max(0, items[k].v || 0) / total * 100; d.dataset.tone = items[k].tone || k; });
  sync(el.lastChild, 'dg-key', items, '<i></i><span></span><b></b>').forEach((d, k) => { const [i, s, b] = d.children; i.dataset.tone = items[k].tone || k; s.textContent = items[k].label; b.textContent = items[k].text; });
}

// rows, cols, cells: text; at: [r, c] of the base case; tone(r, c) -> 'up' | 'down' | ''
function table(el, { rows, cols, cells, at, tone, corner, label }) {
  el.dataset.t = 'table'; el.className = 'dg dg-table'; el.removeAttribute('role');
  el.innerHTML = `<table><caption class="sr">${esc(label || '')}</caption><thead><tr><th>${esc(corner || '')}</th>${cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><th scope="row">${esc(r)}</th>${cells[i].map((c, j) => `<td data-tone="${tone ? tone(i, j) : ''}"${at && at[0] === i && at[1] === j ? ' class="at"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
// The football field. items: [{ label, text, lo, hi, mid, main? }], lines: [{ v, label, low? }]. One shared scale.
function range(el, { items, lines, label }) {
  if (el.dataset.t !== 'range') { el.dataset.t = 'range'; el.className = 'dg dg-range'; el.innerHTML = '<div class="dg-marks"></div><div class="dg-rows"></div>'; }
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', (label ? label + ' ' : '') + [...items.map(i => `${i.label}: ${i.text}`), ...lines.map(l => l.label)].join(', '));
  const all = [...items.flatMap(i => [i.lo, i.hi]), ...lines.map(l => l.v)].filter(isFinite), lo = Math.min(...all), span = (Math.max(...all) - lo) || 1, x = v => 3 + (v - lo) / span * 94;
  sync(el.lastChild, 'dg-row', items, '<span></span><b></b><div class="dg-lane"><i></i><u></u></div>').forEach((d, k) => { const lane0 = d.children[2]; sync(lane0.querySelector('.dg-cuts') || lane0.appendChild(Object.assign(document.createElement('div'), { className: 'dg-cuts' })), 'dg-cut', lines, '').forEach((q, n) => { q.style.left = x(lines[n].v) + '%'; q.dataset.low = lines[n].low ? 1 : ''; }); const it = items[k], [s, b, lane] = d.children; s.textContent = it.label; b.textContent = it.text; lane.firstChild.style.left = x(it.lo) + '%'; lane.firstChild.style.width = Math.max(0.8, x(it.hi) - x(it.lo)) + '%'; lane.firstChild.dataset.main = it.main ? 1 : ''; lane.children[1].style.left = x(it.mid) + '%'; });
  sync(el.firstChild, 'dg-mark', lines, '<span></span>').forEach((d, k) => { const l = lines[k], p = x(l.v); d.style.left = p + '%'; d.dataset.low = l.low ? 1 : ''; d.firstChild.textContent = l.label; d.firstChild.style.transform = `translateX(${-p}%)`; });
}
const KINDS = { columns, steps, slices, table, range };
export function draw(el, spec) { KINDS[spec.type](el, spec); }

// A diagram with sliders and one plain sentence that reads the result back.
export function lab(host, spec) {
  const v = Object.fromEntries(spec.controls.map(c => [c.k, c.v]));
  host.className = 'lab';
  host.innerHTML = `<div class="lab-ctl">${spec.controls.map((c, i) => `<label class="sl"><span>${esc(c.label)}</span><output></output><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.v}" data-k="${c.k}"></label>`).join('')}</div><div class="lab-dg"></div><p class="lab-say" aria-live="polite"></p>`;
  const dg = host.querySelector('.lab-dg'), out = host.querySelector('.lab-say');
  const paint = () => {
    host.querySelectorAll('input').forEach((i, n) => { const c = spec.controls[n]; const t = c.f ? c.f(v[c.k]) : v[c.k]; i.previousElementSibling.textContent = t; i.setAttribute('aria-valuetext', t); i.style.setProperty('--p', (v[c.k] - c.min) / (c.max - c.min) * 100 + '%'); });
    draw(dg, spec.draw(v)); out.textContent = spec.say(v);
  };
  host.addEventListener('input', e => { if (e.target.dataset.k) { v[e.target.dataset.k] = Number(e.target.value); paint(); } });
  paint();
}

// One question. Calls done(right) on every try; wrong answers explain and allow another go.
export function ask(host, q, done, { retry = true } = {}) {
  host.className = 'ask';
  host.innerHTML = `<p class="ask-q">${esc(q.a)}</p><div class="ask-o">${q.o.map((o, i) => `<button type="button" data-i="${i}">${esc(o)}</button>`).join('')}</div><p class="ask-y" role="status"></p>`;
  const y = host.querySelector('.ask-y');
  host.querySelector('.ask-o').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const right = Number(b.dataset.i) === q.c;
    b.dataset.r = right ? 'yes' : 'no';
    if (right || !retry) { host.querySelectorAll('button').forEach(x => { x.disabled = true; if (Number(x.dataset.i) === q.c) x.dataset.r = 'yes'; }); y.textContent = (right ? 'Yes. ' : 'Not quite. ') + q.y; } else { b.disabled = true; y.textContent = q.n || 'Not that one. Have another look at the picture above, then try again.'; }
    done(right);
  };
}
