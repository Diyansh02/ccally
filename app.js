// CCAlly: two folders on a desk. Build a CCA and Learn a CCA, plus a table that needs fixing.
import { exportTemplatePdf } from './pdf-export.js';
import { COLORS, hasWebGL, markSvg } from './kit.js';
import { createScene } from './scene.js';
import { quoteLine } from './quotes.js';
import { createGuide } from './guide.js';
import { renderLearn, SPEEDS } from './learn.js';
import { renderBuild } from './build.js';
import { renderFix, fixLine } from './fix.js';
import { LESSONS } from './course.js';

const view = document.getElementById('view'), canvas = document.getElementById('stage'), toastEl = document.getElementById('toast'), back = document.getElementById('back'), loader = document.getElementById('loader');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('ccally.v1.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ccally.v1.' + k, JSON.stringify(v)); } catch {} },
};
let scene = null, leavers = [], muters = [], toastT = 0, firstDesk = true, opening = 0;
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const speedColor = () => (SPEEDS.find(s => s[0] === store.get('speed', 'slow')) || SPEEDS[0])[2];
function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 5200); }

const guide = createGuide({ getMuted: () => store.get('mute', false), setMuted: v => { store.set('mute', v); if (v) muters.forEach(f => f()); }, onClose: () => go('#hub') });
const ctx = {
  guide, store, toast, go, reduced, exportTemplatePdf,
  cleanup() { leavers.forEach(f => f()); leavers = []; muters = []; }, onLeave: f => leavers.push(f), onMute: f => muters.push(f),
  speedChanged() { tint(speedColor()); scene?.setLearn(speedColor()); },
};
const DARK = [COLORS.berry, COLORS.teal];
function tint(c) { const root = document.documentElement.style; root.setProperty('--folder', c); root.setProperty('--on', DARK.includes(c) ? '#FFFDF8' : '#1B1A17'); root.setProperty('--wash', c === COLORS.berry ? '#C98AA6' : c === COLORS.teal ? '#8CC3C4' : c); guide.tint(c); }
function arrive() { view.classList.remove('arrive'); void view.offsetWidth; view.classList.add('arrive'); }

const DESK = [['build', 'Build a CCA'], ['learn', 'Learn a CCA']];
const colorOf = k => k === 'build' ? COLORS.berry : speedColor();
function renderDesk() {
  view.innerHTML = `<h1 class="sr">CCAlly</h1><ul class="shelf">${DESK.map(([k, t]) => `<li><a href="#${k}" data-k="${k}">${t}</a><div data-folder-slot="${k}">${scene ? '' : `<a class="flat" href="#${k}" tabindex="-1" aria-hidden="true" style="--c:${colorOf(k)}"></a>`}</div></li>`).join('')}</ul><a class="slip" href="#fix">${markSvg(COLORS.hair, '#FFFDF8', '#1B1A17')}<span>${fixLine(store)}</span></a>`;
  view.querySelector('.slip').before(quoteLine());
  const links = [...view.querySelectorAll('a[data-k]')], mark = i => { view.querySelector('.shelf').dataset.hot = i >= 0 ? '1' : ''; links.forEach((a, j) => a.classList.toggle('on', i === j)); };
  links.forEach((a, i) => {
    const on = () => { scene?.setHover(i); mark(i); }, off = () => { scene?.setHover(-1); mark(-1); };
    a.onpointerenter = on; a.onpointerleave = off; a.onfocus = on; a.onblur = off;
    a.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey || !scene) return; e.preventDefault(); openFolder(a.dataset.k); };
  });
  ctx.hover = mark; scene?.enter(firstDesk); firstDesk = false;
}
function openFolder(k) {
  if (opening) return;
  if (reduced() || !scene) return go('#' + k);
  scene.open(k); document.body.classList.add('opening'); tint(colorOf(k));
  opening = setTimeout(() => { opening = 0; go('#' + k); }, 880);
}

function route() {
  clearTimeout(opening); opening = 0; document.body.classList.remove('opening');
  ctx.cleanup(); toastEl.hidden = true;
  const [a, b] = location.hash.slice(1).split('/'), m = /^learn(?:-(\d+))?$/.exec(a);
  const name = m ? 'learn' : a === 'build' || a === 'fix' ? a : 'hub';
  document.body.dataset.view = name; document.body.dataset.guide = name === 'build' ? 'side' : name === 'fix' ? 'lane' : 'gutter'; back.hidden = name === 'hub'; back.setAttribute('aria-label', 'Back to the folders');
  if (name === 'hub') { guide.hide(); document.title = 'CCAlly'; tint(speedColor()); canvas.hidden = false; renderDesk(); scrollTo(0, 0); return; }
  scene?.leave(); canvas.hidden = true;
  tint(name === 'build' ? COLORS.berry : name === 'fix' ? COLORS.teal : speedColor()); guide.wear(name === 'build' ? 'specs' : name === 'fix' ? 'beret' : ''); guide.show();
  if (name === 'learn') { const n = Math.max(1, Math.min(LESSONS.length, Number(m[1]) || store.get('page', 1))); store.set('page', n); renderLearn(view, ctx, n); document.title = `${n}. ${LESSONS[n - 1].t} | CCAlly`; }
  else if (name === 'build') { renderBuild(view, ctx); document.title = 'Build a CCA | CCAlly'; }
  else { renderFix(view, ctx, Number(b) || 0); document.title = 'Fix the broken comps table | CCAlly'; }
  scrollTo(0, 0); view.querySelector('h1')?.focus({ preventScroll: true }); arrive(); guide.place();
}
addEventListener('hashchange', route);
back.onclick = () => go('#hub');
addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.dataset.view !== 'hub' && !e.defaultPrevented) go('#hub'); });
document.fonts?.ready.then(() => guide.place());

// ---------- opening ----------
const started = performance.now();
async function boot() {
  await Promise.race([Promise.all(['500 40px "Libre Caslon Condensed"', 'italic 400 40px "Libre Caslon Condensed"', '400 18px "Schibsted Grotesk"'].map(f => document.fonts.load(f))).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  if (hasWebGL()) { try { scene = createScene(canvas, { learnColor: speedColor(), onOpen: openFolder, onHover: i => ctx.hover?.(i) }); } catch (err) { console.warn('3D folders are off:', err.message); scene = null; } }
  const wait = reduced() ? 0 : Math.max(0, 1900 - (performance.now() - started));
  setTimeout(() => { loader.classList.add('done'); setTimeout(() => loader.remove(), 700); route(); }, wait);
}
boot();
