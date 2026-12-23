// Every page: complete, one right answer, and a picture that holds up at both ends of every slider.
import assert from 'node:assert/strict';
import { LESSONS, READ } from '../course.js';
let shots = 0;
assert.equal(LESSONS.length, 20);
for (const [i, L] of LESSONS.entries()) {
  const at = `page ${i + 1}: `; assert.ok(L.t && L.idea && L.word.length === 2 && L.g.length === 2, at + 'parts'); assert.equal(L.beats.filter(b => b[0] === 'all').length, 1, at + 'fast version');
  assert.ok(L.q.o[L.q.c] && new Set(L.q.o).size === L.q.o.length && L.q.y, at + 'question'); (L.more || []).forEach(k => assert.ok(READ[k], at + k));
  const C = L.lab.controls, tryAll = (k, v) => { if (k === C.length) { shots++; const d = L.lab.draw(v), say = L.lab.say(v); d.items.forEach(it => { assert.ok(Number.isFinite(it.v), at + it.label); assert.ok(!/NaN|Infinity|undefined/.test(it.text + it.label), at + it.text); }); assert.ok(say && !/NaN|Infinity|undefined|—/.test(say), at + say); return; } for (let n = 0; n <= Math.round((C[k].max - C[k].min) / C[k].step); n++) tryAll(k + 1, { ...v, [C[k].k]: +(C[k].min + n * C[k].step).toFixed(6) }); };
  tryAll(0, {});
}
console.log(`Course: PASS (20 pages, ${shots} slider positions)`);
