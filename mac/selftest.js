// What the Mac app must be able to do, and must refuse. Test builds only.
const wait = n => new Promise(r => setTimeout(r, n)), out = {}, bridge = window.webkit.messageHandlers.fella, no = async m => { try { await bridge.postMessage(m); return 'FAIL: allowed'; } catch (e) { return 'refused: ' + (e.message || e); } };
out.loaded = !!document.querySelector('.shelf'); out.status = await bridge.postMessage({ op: 'status' });
out.otherHost = await no({ op: 'sec', url: 'https://example.com/' }); out.badOp = await no({ op: 'key' });
try { await fetch('https://example.com/'); out.pageFetch = 'FAIL: allowed'; } catch { out.pageFetch = 'refused'; }
localStorage.removeItem('ccally.v1.cca'); location.hash = '#build'; await wait(2000); out.note = document.querySelector('#off').textContent;
const q = document.querySelector('#q'); q.value = 'credo'; q.dispatchEvent(new Event('input')); await wait(1200); document.querySelector('[data-hit]').click();
for (let i = 0; i < 60 && !/of 7 numbers|numbers filled/.test(document.querySelector('#tally')?.textContent || ''); i++) await wait(500);
await wait(3000); out.tally = document.querySelector('#tally')?.textContent; const c = JSON.parse(localStorage.getItem('ccally.v1.cca'))[0]; out.v = c.v; out.sales = c.src.sales.label + ' ' + c.src.sales.date;
[...document.querySelectorAll('.sheets button')][2].click(); await wait(800);
for (const b of [...document.querySelectorAll('button')].filter(b => /^Export/.test(b.textContent))) { b.click(); await wait(1500); }
document.getAnimations().forEach(a => { try { a.finish(); } catch {} }); await wait(500); // a hidden window pauses them
return JSON.stringify(out, null, 1);
