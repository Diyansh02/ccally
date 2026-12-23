// Learn a CCA: one lesson per page inside a folder. The folder colour is the speed.
import { LESSONS, READ } from './course.js';
import { esc, lab, ask } from './viz.js';
import { COLORS } from './kit.js';

export const SPEEDS = [
  ['slow', 'Slow', COLORS.lilac, 'Slow it is. One small idea at a time.'],
  ['steady', 'Steady', COLORS.mint, 'Steady. You get the whole page, and time to read it.'],
  ['fast', 'Fast', COLORS.peach, 'Fast. Just the big idea, the picture, and one question.'],
];
const SPOTS = ['right', 'left', 'right-low', 'left-low'];

export function renderLearn(view, ctx, n) {
  ctx.cleanup();
  const { guide, store, go } = ctx, L = LESSONS[n - 1], speed = store.get('speed', 'slow'), done = new Set(store.get('learnDone', []));
  const say = (text, o = {}) => guide.say(text, { at: SPOTS[(n + (o.turn || 0)) % 4], ...o });
  const beats = L.beats.filter(([k]) => speed === 'slow' || (speed === 'steady' ? k !== 'slow' : k === 'all')).map(b => b[1]);
  const order = ['slow', 'steady', 'fast'];

  view.innerHTML = `<div class="folder" data-guide-frame>
    <div class="folder-tabs" role="radiogroup" aria-label="Learning speed">${SPEEDS.map(([k, label, color]) => `<button type="button" role="radio" aria-checked="${k === speed}" tabindex="${k === speed ? 0 : -1}" data-speed="${k}" style="--c:${color}">${label}</button>`).join('')}</div>
    <div class="folder-backs" aria-hidden="true">${SPEEDS.filter(s => s[0] !== speed).map(s => `<i style="--c:${s[2]}"></i>`).join('')}</div>
    <article class="paper lesson" data-speed="${speed}">
      <h1 class="title" tabindex="-1">${esc(L.t)}</h1>
      <p class="idea">${esc(L.idea)}</p>
      ${beats.map(b => `<p class="beat">${esc(b)}</p>`).join('')}
      <p class="beat word"><b>${esc(L.word[0])}</b> ${esc(L.word[1])}</p>
      <section class="beat" data-b="lab"><div id="lab"></div></section>
      <section class="beat" data-b="q"><div id="ask"></div>${L.more ? `<p class="readon">Read more: ${L.more.map(k => `<a href="${READ[k][1]}" target="_blank" rel="noopener noreferrer">${esc(READ[k][0])}</a>`).join(', ')}</p>` : ''}</section>
      <nav class="pages" aria-label="Pages">${LESSONS.map((l, i) => `<a href="#learn-${i + 1}"${i + 1 === n ? ' aria-current="page"' : ''}${done.has(i + 1) ? ' data-done' : ''} aria-label="Page ${i + 1}: ${esc(l.t)}">${i + 1}</a>`).join('')}</nav>
    </article>
  </div>`;

  lab(view.querySelector('#lab'), L.lab);
  let answered = false;
  const next = n < LESSONS.length ? { label: 'Turn the page', fn: () => go('#learn-' + (n + 1)) } : { label: 'Make my own', fn: () => go('#build') };
  ask(view.querySelector('#ask'), L.q, right => {
    if (!right) { say('Good try. Look at the picture once more.', { mood: 'oops', turn: 1 }); return; }
    if (answered) return; answered = true;
    done.add(n); store.set('learnDone', [...done]); view.querySelector('.pages [aria-current]').dataset.done = '';
    say(n < LESSONS.length ? (n % 5 === 0 ? `${n} pages done. That’s a real chunk of a CCA.` : n === 1 ? 'That’s it. Tap me any time to close the folder.' : 'That’s it. You’ve got this page.') : 'You finished the whole folder. Ready to value a real company?', { mood: 'happy', actions: [next], turn: 1 });
  });

  // ---------- pacing ----------
  const all = [...view.querySelectorAll('.beat')];
  let shown = all.length;
  const reveal = scroll => {
    all.forEach((b, i) => { b.classList.toggle('wait', i >= shown); });
    if (scroll && shown) { const b = all[shown - 1]; const r = b.getBoundingClientRect(), room = innerHeight - (innerWidth < 1120 ? 190 : 60); if (r.bottom > room) scrollTo({ top: scrollY + Math.min(r.bottom - room, r.top - 40), behavior: ctx.reduced() ? 'auto' : 'smooth' }); }
  };
  const step = () => {
    if (shown >= all.length) return false;
    shown++; reveal(true);
    const b = all[shown - 1].dataset.b, more = { label: 'Next', fn: step };
    if (b === 'lab') say(L.g[1], { actions: [{ label: 'I tried it', fn: step }], turn: 1 });
    else if (b === 'q') say('Your turn. No timer, no grades.', { turn: 2 });
    else if (all[shown - 1].classList.contains('word')) say('That’s the grown-up word for it. No need to memorise it.', { actions: [more], turn: shown });
    else say(NUDGE[(n + shown) % NUDGE.length], { actions: [more], turn: shown });
    return true;
  };
  if (speed === 'slow' && !answered && !store.get('mute', false)) { shown = 0; reveal(false); }
  say(L.g[0], speed === 'slow' ? { actions: [{ label: n === 1 ? 'I’m ready' : 'Next', fn: step }] } : {});
  if (speed !== 'slow') {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); if (!answered) say(L.g[1], { turn: 1 }); } }, { rootMargin: '-45% 0px -20% 0px' });
    io.observe(view.querySelector('#lab')); ctx.onLeave(() => io.disconnect());
  }

  const key = e => {
    if (e.target.closest?.('input,button,a,textarea,[role=radio]') || e.metaKey || e.ctrlKey) return;
    if ((e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowDown') && step()) e.preventDefault();
    else if (e.key === 'ArrowRight' && n < LESSONS.length) go('#learn-' + (n + 1));
    else if (e.key === 'ArrowLeft' && n > 1) go('#learn-' + (n - 1));
  };
  addEventListener('keydown', key); ctx.onLeave(() => removeEventListener('keydown', key));
  const showAll = () => { shown = all.length; reveal(false); };
  ctx.onMute(showAll);

  const tabs = view.querySelector('.folder-tabs');
  const pick = k => { if (k === speed) return; store.set('speed', k); ctx.speedChanged(); renderLearn(view, ctx, n); guide.say(SPEEDS.find(s => s[0] === k)[3], { at: SPOTS[n % 4], actions: k === 'slow' ? [{ label: 'Next', fn: () => document.dispatchEvent(new CustomEvent('learn-next')) }] : [] }); view.querySelector(`[data-speed="${k}"]`).focus({ preventScroll: true }); };
  tabs.onclick = e => { const b = e.target.closest('[data-speed]'); if (b) pick(b.dataset.speed); };
  tabs.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); pick(order[(order.indexOf(speed) + d + 3) % 3]); } };
  const nx = () => step(); document.addEventListener('learn-next', nx); ctx.onLeave(() => document.removeEventListener('learn-next', nx));
}
const NUDGE = ['Read it once. Then once more.', 'Tell me when you’re ready.', 'No hurry at all.', 'Can you picture it?', 'One more piece.', 'Still with me?'];
