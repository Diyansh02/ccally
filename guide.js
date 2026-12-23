// Ally, the buddy: a white 3D guide with a bob and a bow, who walks the reader through every step.
import { COLORS, markSvg, roundedBox, studio, damp, hasWebGL } from './kit.js';
import { nextFact } from './facts.js';

// Every feeling is a set of numbers for the face, plus what the body does with it.
// eye: shape. open: eye height. tilt: brow angle (up in the middle when positive). smile: -1 to 1. mouth: how open.
const FEEL = {
  calm: { eye: 'dot', open: 1, tilt: 0, lift: 0, brow: 0, smile: 0.45, mouth: 0, cheek: 0.25, secs: 1e9 },
  happy: { eye: 'arch', open: 1, tilt: 0, lift: 0.2, brow: 0, smile: 1, mouth: 0.35, cheek: 1, hop: 1, wave: 1, secs: 2.6 },
  excited: { eye: 'star', open: 1.1, tilt: 0, lift: 0.6, brow: 0, smile: 1, mouth: 1, cheek: 1, hop: 1.6, wave: 2, spin: 1, secs: 2.8 },
  proud: { eye: 'arch', open: 1, tilt: -0.1, lift: 0.3, brow: 1, smile: 0.8, mouth: 0, cheek: 0.7, puff: 1, secs: 2.8 },
  love: { eye: 'heart', open: 1, tilt: 0, lift: 0.2, brow: 0, smile: 0.9, mouth: 0.2, cheek: 1, sway: 1, secs: 2.4 },
  wow: { eye: 'dot', open: 1.32, tilt: 0.05, lift: 1, brow: 1, smile: 0, mouth: 0.85, round: 1, cheek: 0.2, jump: 1, secs: 2.2 },
  think: { eye: 'dot', open: 0.8, tilt: -0.12, lift: 0.5, brow: 1, smile: -0.1, mouth: 0, cheek: 0, up: 1, chin: 1, lean: 0.14, secs: 3.4 },
  oops: { eye: 'dot', open: 0.9, tilt: 0.3, lift: 0.4, brow: 1, smile: -0.45, mouth: 0, cheek: 0.5, lean: -0.2, shrug: 1, secs: 2.8 },
  worried: { eye: 'dot', open: 1.08, tilt: 0.36, lift: 0.5, brow: 1, smile: -0.6, mouth: 0, cheek: 0, shake: 1, secs: 3 },
  sad: { eye: 'dot', open: 0.72, tilt: 0.42, lift: 0.1, brow: 1, smile: -0.95, mouth: 0, cheek: 0, droop: 1, secs: 3.2 },
  wink: { eye: 'wink', open: 1, tilt: 0, lift: 0.3, brow: 0.7, smile: 0.95, mouth: 0, cheek: 0.6, lean: 0.12, secs: 2 },
  dizzy: { eye: 'swirl', open: 1, tilt: 0.1, lift: 0.2, brow: 0, smile: -0.2, mouth: 0.4, cheek: 0.2, wobble: 1, secs: 2.4 },
  sleepy: { eye: 'shut', open: 1, tilt: 0, lift: 0, brow: 0, smile: 0.15, mouth: 0, cheek: 0.3, secs: 1e9 },
};
export const FEELINGS = Object.keys(FEEL);

export function createGuide({ getMuted, setMuted, onClose, getCompanies = () => ({}) }) {
  const rig = document.createElement('div'); rig.className = 'buddy'; rig.hidden = true;
  rig.innerHTML = `<button type="button" class="buddy-body" aria-label="Ally: open options"><span class="buddy-shadow"></span><canvas width="10" height="10" aria-hidden="true"></canvas><span class="buddy-flat" hidden>${markSvg('#fff', '#1B1A17', '#FFF4DC')}</span></button>`;
  const say = document.createElement('div'); say.className = 'say'; say.hidden = true;
  say.innerHTML = '<p role="status" aria-live="polite"></p><div class="say-acts"></div>';
  document.body.append(say, rig);
  const body = rig.querySelector('button'), canvas = rig.querySelector('canvas'), text = say.querySelector('p'), acts = say.querySelector('.say-acts');

  const p = { x: innerWidth / 2, y: innerHeight + 200, tx: 0, ty: 0, vx: 0 };
  let at = 'right', visible = false, drag = null, line = null, mood = 'calm', moodT = 0, moodAt = 0, fidget = null, fidgetT = performance.now() + 9000, petted = 0, shaken = 0, gear = '', lastFact = performance.now(), idleT = performance.now(), raf = 0, last = performance.now(), look = [0, 0], menu = false, placed = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)'), reduced = () => motion.matches; // read on every frame

  // ---------- model ----------
  let R = null;
  if (hasWebGL()) { try { R = build(); } catch { R = null; } }
  if (!R) { canvas.hidden = true; rig.querySelector('.buddy-flat').hidden = false; }
  function build() {
    const T = window.THREE, r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const s = new T.Scene(); s.environment = studio(r);
    const cam = new T.PerspectiveCamera(24, 1, 0.1, 30); cam.position.set(0, 0.16, 8.5); cam.lookAt(0, 0.05, 0);
    const key = new T.DirectionalLight(0xffffff, 0.85); key.position.set(-2.4, 4.5, 3.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.001; key.shadow.normalBias = 0.03; Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 }); s.add(key);
    const white = new T.MeshPhysicalMaterial({ color: 0xf7f6f3, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.72 });
    const glass = new T.MeshPhysicalMaterial({ color: 0x12130f, roughness: 0.2, clearcoat: 0.5, envMapIntensity: 0.22 });
    const mk = (geo, m, x, y, z, parent, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = m !== glass; parent.add(o); return o; };
    const root = new T.Group(), head = new T.Group(); s.add(root); root.add(head); head.position.y = 0.42;
    mk(roundedBox(1.72, 1.2, 1.12, 0.4, 22), white, 0, 0, 0, head);
    mk(roundedBox(1.34, 0.74, 0.3, 0.14, 20), glass, 0, -0.02, 0.47, head);
    const fc = document.createElement('canvas'); fc.width = 400; fc.height = 220; const fg = fc.getContext('2d'), faceTex = new T.CanvasTexture(fc); faceTex.encoding = T.sRGBEncoding;
    const plate = new T.Mesh(new T.PlaneGeometry(1.24, 0.682), new T.MeshBasicMaterial({ map: faceTex, transparent: true, toneMapped: false })); plate.position.set(0, -0.02, 0.632); head.add(plate);
    const lin = c => new T.Color(c).convertSRGBToLinear(), cloth = c => new T.MeshStandardMaterial({ color: lin(c), roughness: 0.75, envMapIntensity: 0.4 });
    // hair: a glossy bob that frames the face, with a side fringe and tips that flick out
    const hair = new T.MeshPhysicalMaterial({ color: lin(COLORS.hair), roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.6 });
    mk(roundedBox(1.98, 1.36, 1.0, 0.48, 26), hair, 0, 0.08, -0.26, head);
    { const q = new T.Shape(); q.moveTo(-0.99, -0.74); q.bezierCurveTo(-0.86, -0.5, -0.9, -0.1, -0.88, 0.2); q.bezierCurveTo(-0.86, 0.6, -0.56, 0.68, 0, 0.68); q.bezierCurveTo(0.56, 0.68, 0.86, 0.6, 0.88, 0.2); q.bezierCurveTo(0.9, -0.1, 0.86, -0.5, 0.99, -0.74); q.bezierCurveTo(0.92, -0.82, 0.84, -0.8, 0.8, -0.72); q.bezierCurveTo(0.78, -0.3, 0.82, 0.1, 0.8, 0.34); q.bezierCurveTo(0.66, 0.52, 0.46, 0.5, 0.3, 0.62); q.bezierCurveTo(0.06, 0.46, -0.5, 0.48, -0.8, 0.26); q.bezierCurveTo(-0.82, 0, -0.78, -0.3, -0.8, -0.72); q.bezierCurveTo(-0.84, -0.8, -0.92, -0.82, -0.99, -0.74);
      mk(new T.ExtrudeGeometry(q, { depth: 0.86, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.115, bevelSegments: 9, curveSegments: 26 }), hair, 0, 0.03, -0.42, head); }
    // the bow, in the colour of the open folder
    const satin = new T.MeshPhysicalMaterial({ color: lin(COLORS.lilac), roughness: 0.42, clearcoat: 0.35, envMapIntensity: 0.6 }), bow = new T.Group();
    [-1, 1].forEach(d => { const loop = mk(roundedBox(0.42, 0.36, 0.2, 0.1, 10), satin, d * 0.27, 0.02, 0, bow, d * 0.24); const tail = mk(roundedBox(0.15, 0.34, 0.08, 0.04, 8), satin, d * 0.13, -0.22, 0.02, bow, d * 0.42); loop.scale.z = tail.scale.z = 0.9; }); mk(roundedBox(0.19, 0.22, 0.24, 0.09, 8), satin, 0, 0.01, 0.02, bow);
    bow.position.set(0.54, 0.86, 0.26); bow.rotation.z = -0.24; bow.scale.setScalar(1.06); head.add(bow);
    // one accessory for each room: round reading glasses for Build, a beret for Fix
    const gold = new T.MeshStandardMaterial({ color: lin('#D9A44A'), roughness: 0.25, metalness: 0.85 }), shade = new T.Group(); [-1, 1].forEach(d => { const o = new T.Mesh(new T.TorusGeometry(0.215, 0.022, 12, 44), gold); o.position.set(d * 0.262, 0.045, 0.69); shade.add(o); }); { const o = new T.Mesh(new T.TorusGeometry(0.06, 0.018, 10, 20, Math.PI), gold); o.position.set(0, 0.06, 0.69); shade.add(o); } head.add(shade);
    const cap = new T.Group(); { const felt = cloth('#2F7F86'), puff = new T.Mesh(new T.SphereGeometry(0.86, 40, 24), felt), stalk = new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.16, 12), felt), rim = new T.Mesh(new T.TorusGeometry(0.6, 0.07, 14, 44), felt); puff.scale.set(1, 0.3, 0.86); puff.position.y = 0.1; stalk.position.y = 0.4; rim.rotation.x = Math.PI / 2; rim.scale.y = 0.86; [puff, stalk, rim].forEach(o => { o.castShadow = true; cap.add(o); }); cap.position.set(-0.2, 0.78, 0.02); cap.rotation.z = 0.2; head.add(cap); }
    const coin = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.04, 32), new T.MeshStandardMaterial({ color: lin('#E9B440'), roughness: 0.3, metalness: 0.7 })); coin.rotation.x = Math.PI / 2; coin.visible = false; root.add(coin);
    const torso = mk(roundedBox(1.0, 0.82, 0.8, 0.34, 18), white, 0, -0.7, 0, root);
    { const pearl = new T.MeshPhysicalMaterial({ color: 0xfff6ee, roughness: 0.15, clearcoat: 1, envMapIntensity: 1 }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, o = new T.Mesh(new T.SphereGeometry(0.052, 18, 14), pearl); o.position.set(Math.sin(a) * 0.4, 0.3 - Math.cos(a) * 0.1, Math.cos(a) * 0.31 + 0.02); o.castShadow = true; torso.add(o); } }
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const badgeTex = new T.CanvasTexture(c); badgeTex.encoding = T.sRGBEncoding;
    const badge = new T.Mesh(new T.PlaneGeometry(0.4, 0.4), new T.MeshStandardMaterial({ map: badgeTex, transparent: true, roughness: 0.5 })); badge.position.set(0, -0.66, 0.408); root.add(badge);
    const hands = [-1, 1].map(d => mk(roundedBox(0.3, 0.36, 0.3, 0.145, 12), white, d * 0.82, -0.62, 0.14, root));
    return { T, r, s, cam, root, head, mark: badge, fg, faceTex, shade, cap, bow, coin, torso, hands, badge: color => { g.clearRect(0, 0, 256, 256); g.fillStyle = color; [[40, 120, 92], [104, 52, 160], [168, 88, 124]].forEach(([x, y, h]) => { g.beginPath(); g.roundRect(x, y, 48, h, 12); g.fill(); }); g.fillStyle = '#FFFFFF'; g.fillRect(28, 130, 200, 26); g.fillStyle = COLORS.hair; g.beginPath(); g.roundRect(24, 136, 208, 14, 7); g.fill(); satin.color.copy(lin(color)).lerp(new T.Color(1, 1, 1), 0.12); badgeTex.needsUpdate = true; }, size: 0 };
  }

  // ---------- face ----------
  const f = { open: 1, tilt: 0, lift: 0, brow: 0, smile: 0.4, mouth: 0, cheek: 0.2, round: 0 };
  function paintFace(F, t, dt, blink, talk, still) {
    const g = R.fg, k = still ? 60 : 13;
    for (const n in f) f[n] = damp(f[n], n === 'mouth' ? Math.max(F.mouth || 0, talk) : F[n] || 0, k, dt);
    g.clearRect(0, 0, 400, 220); g.fillStyle = g.strokeStyle = '#FFF4DC'; g.lineCap = g.lineJoin = 'round';
    const ox = Math.max(-1, Math.min(1, look[0])) * 7, oy = Math.max(-1, Math.min(1, look[1])) * 5;
    [-1, 1].forEach(d => {
      const x = 200 + d * 84 + ox, y = 88 + oy; g.save(); g.translate(x, y);
      const kind = F.eye === 'wink' ? (d < 0 ? 'arch' : 'dot') : F.eye, h = 78 * f.open * (blink && (kind === 'dot' || kind === 'star') ? 0.1 : 1);
      g.lineWidth = 15; g.beginPath();
      if (kind === 'dot') { g.roundRect(-22, -h / 2, 44, h, Math.min(22, h / 2)); g.fill(); }
      else if (kind === 'arch') { g.arc(0, 14, 28, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
      else if (kind === 'shut') { g.arc(0, -8, 26, Math.PI * 0.12, Math.PI * 0.88); g.lineWidth = 11; g.stroke(); }
      else if (kind === 'star') { const s = 1 + Math.sin(t * 9) * 0.06; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 17 : 38) * s; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = '#FFD25E'; g.strokeStyle = '#FFD25E'; g.lineWidth = 6; g.stroke(); g.fill(); }
      else if (kind === 'heart') { const s = 1 + Math.sin(t * 8) * 0.08; g.scale(s, s); g.moveTo(0, 32); g.bezierCurveTo(-46, 0, -34, -34, -14, -32); g.bezierCurveTo(-4, -31, 0, -22, 0, -18); g.bezierCurveTo(0, -22, 4, -31, 14, -32); g.bezierCurveTo(34, -34, 46, 0, 0, 32); g.fillStyle = '#FF8FA3'; g.fill(); }
      else { for (let i = 0; i < 40; i++) { const a = i * 0.36 + t * 7 * d, q = i * 0.78; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.lineWidth = 7; g.stroke(); }
      if (kind !== 'star' && kind !== 'heart' && kind !== 'swirl') { const top = kind === 'dot' ? -h / 2 + 7 : kind === 'arch' ? 2 : 6, out = kind === 'dot' ? 17 : 25; g.lineWidth = 7; g.beginPath(); g.moveTo(d * out, top); g.lineTo(d * (out + 17), top - 11); g.moveTo(d * (out - 5), top - 6); g.lineTo(d * (out + 6), top - 20); g.stroke(); }
      g.restore();
      if (f.brow > 0.05) { g.save(); g.globalAlpha = f.brow; g.translate(x, y - 52 - f.lift * 13); g.rotate(d * f.tilt); g.lineWidth = 10; g.beginPath(); g.moveTo(-22, 0); g.lineTo(22, 0); g.stroke(); g.restore(); }
      if (f.cheek > 0.05) { g.save(); g.globalAlpha = Math.min(1, f.cheek * 0.75 + 0.15); g.fillStyle = '#FF8FB0'; g.beginPath(); g.ellipse(200 + d * 146 + ox * 0.6, 140 + oy * 0.6, 19, 11, 0, 0, 7); g.fill(); g.restore(); }
    });
    const mx = 200 + ox, my = 156 + oy, w = 30 - f.round * 12, c = f.smile * 17;
    if (f.mouth > 0.08) { g.beginPath(); if (f.round > 0.5) g.ellipse(mx, my, 13, 6 + f.mouth * 13, 0, 0, 7); else { g.moveTo(mx - w, my - c * 0.4); g.quadraticCurveTo(mx, my - c * 0.4 - 2, mx + w, my - c * 0.4); g.quadraticCurveTo(mx, my + c + f.mouth * 34, mx - w, my - c * 0.4); } g.fill(); }
    else { g.lineWidth = 9; g.beginPath(); g.moveTo(mx - w, my - c * 0.5); g.quadraticCurveTo(mx, my + c, mx + w, my - c * 0.5); g.stroke(); }
    R.faceTex.needsUpdate = true;
  }
  function feel(m) { if (!FEEL[m]) return; mood = m; moodAt = performance.now(); moodT = moodAt + FEEL[m].secs * 1000; }

  // ---------- where to stand ----------
  const docked = () => innerWidth < 1120;
  const sideBox = () => !docked() && document.body.dataset.guide === 'side' && document.querySelector('[data-guide-side]');
  function place() {
    const vw = innerWidth, vh = innerHeight, mode = document.body.dataset.guide || 'gutter', dock = docked();
    const box = sideBox(), size = dock ? 92 : box ? (vh < 800 ? 118 : 140) : mode === 'lane' ? 148 : 168; rig.style.setProperty('--b', size + 'px');
    if (R && R.size !== size) { R.size = size; const px = Math.round(size * 1.25); R.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.r.setSize(px, px, false); }
    say.style.maxWidth = ''; say.style.width = '';
    const frame = document.querySelector('[data-guide-frame]')?.getBoundingClientRect() || { left: vw * 0.2, right: vw * 0.8 };
    let side = at.includes('left') ? 'left' : at.includes('right') ? 'right' : 'bottom', bx, by;
    if (box) { // Make: under the chart, in its own column. The chart takes whatever room is left.
      const q = box.getBoundingClientRect(), shown = !say.hidden; say.style.maxWidth = q.width + 'px'; say.style.width = q.width + 'px';
      const h = shown ? say.offsetHeight : 0; p.tx = q.right - size / 2 - 14; p.ty = Math.min(q.bottom, vh - 8) - size / 2 - 4; bx = q.left; by = p.ty - size / 2 - h - 4;
      box.style.setProperty('--guide', size + h + (shown ? 34 : 22) + 'px');
    } else if (dock || mode === 'lane' || mode === 'side') {
      const L = dock ? 12 : Math.max(24, frame.left), Rr = dock ? vw - 12 : Math.min(vw - 24, frame.right);
      p.ty = vh - size / 2 - (dock ? 10 : 22);
      const max = dock ? Rr - L - size - 6 : 470; say.style.maxWidth = max + 'px'; say.style.width = 'max-content';
      const w = say.offsetWidth, h = say.offsetHeight;
      if (side === 'bottom') { const total = size + 10 + w; const start = dock ? L : (vw - total) / 2; p.tx = start + size / 2; bx = start + size + 8; }
      else if (side === 'left') { p.tx = L + size / 2; bx = L + size + 8; }
      else { p.tx = Rr - size / 2; bx = Rr - size - 8 - w; }
      by = Math.min(p.ty - h / 2, vh - h - 14);
    } else {
      const gut = side === 'right' ? vw - frame.right : side === 'left' ? frame.left : 0;
      const w = Math.min(286, Math.max(200, gut - 30)); say.style.width = 'max-content'; say.style.maxWidth = w + 'px';
      const h = say.offsetHeight, sw = say.offsetWidth;
      if (side === 'bottom') { p.ty = vh - size / 2 - 22; say.style.maxWidth = '440px'; const w2 = say.offsetWidth; p.tx = (vw - size - w2) / 2 + size / 2; bx = p.tx + size / 2 + 8; by = p.ty - say.offsetHeight / 2; }
      else {
        p.tx = side === 'left' ? frame.left - gut / 2 : frame.right + gut / 2;
        const low = at.includes('low'); p.ty = low ? vh - size / 2 - 40 : Math.min(vh * 0.6, vh - size / 2 - 30);
        bx = p.tx - sw / 2; by = p.ty - size / 2 - h - 22;
        if (by < 12) { by = 12; p.ty = Math.min(vh - size / 2 - 16, by + h + size / 2 + 22); }
      }
    }
    const w = say.offsetWidth, h = say.offsetHeight;
    bx = Math.max(12, Math.min(vw - w - 12, bx)); by = Math.max(12, Math.min(vh - h - 12, by));
    say.style.transform = `translate(${Math.round(bx)}px, ${Math.round(by)}px)`;
    if (reduced() || !placed) { p.x = p.tx; if (reduced()) p.y = p.ty; placed = true; }
  }

  // ---------- life ----------
  function frame(now) {
    if (!visible) return;
    const dt = Math.min(0.25, (now - last) / 1000), t = now / 1000; last = now;
    const still = reduced(), px = p.x;
    if (drag) { p.x = drag.x; p.y = drag.y; } else { p.x = damp(p.x, p.tx, still ? 60 : 4.6, dt); p.y = damp(p.y, p.ty, still ? 60 : 4.6, dt); }
    p.vx = damp(p.vx, (p.x - px) / Math.max(dt, 0.001), 10, dt);
    rig.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    if (R) {
      const asleep = now - idleT > 60000 && !drag, live = mood !== 'calm' && now < moodT ? mood : asleep ? 'sleepy' : 'calm', F = FEEL[live], age = (now - moodAt) / 1000;
      const talk = line && now - line.t < Math.min(2600, 500 + line.text.length * 28) && !still;
      if (now > fidgetT && live === 'calm' && !talk && !still) { fidget = { k: ['look', 'coin', 'hum', 'wink', 'coin', 'tilt'][Math.floor(Math.random() * 6)], t: now }; fidgetT = now + 9000 + Math.random() * 8000; if (fidget.k === 'wink') { feel('wink'); fidget = null; } }
      const fi = fidget && live === 'calm' ? (now - fidget.t) / 1000 : 9, fk = fi < 2.4 ? fidget.k : '';
      const on = still ? 0 : 1, calm = on * Math.sin(t * (asleep ? 1.1 : 1.8)) * 0.045;
      const hop = on * ((F.hop ? Math.abs(Math.sin(age * 6.2)) * 0.15 * F.hop * Math.max(0, 1 - age / 2.2) : 0) + (F.jump ? Math.max(0, Math.sin(Math.min(1, age * 2.6) * Math.PI)) * 0.26 : 0));
      const [lx, ly] = asleep ? [0, 0.35] : fk === 'look' ? [Math.sin(fi * 2.6) * 0.9, -0.1] : F.up ? [0.55, -0.75] : F.droop ? [0, 0.7] : look;
      R.root.position.y = calm + hop - (F.droop ? 0.07 : 0);
      R.root.rotation.z = Math.max(-0.35, Math.min(0.35, -p.vx * 0.00045)) + on * ((F.sway ? Math.sin(age * 5) * 0.1 : 0) + (F.wobble ? Math.sin(age * 9) * 0.16 : 0) + (fk === 'hum' ? Math.sin(fi * 7) * 0.07 : 0));
      const turn = F.spin && on ? Math.PI * 2 * (1 - Math.pow(1 - Math.min(1, age / 0.9), 3)) : 0;
      R.yaw = damp(R.yaw || 0, lx * 0.38 + Math.max(-0.6, Math.min(0.6, p.vx * 0.0011)), 6, dt); R.root.rotation.y = R.yaw + turn;
      R.head.rotation.x = damp(R.head.rotation.x, asleep ? 0.3 : ly * 0.26, 6, dt);
      R.head.rotation.y = damp(R.head.rotation.y, lx * 0.3 + on * (F.shake ? Math.sin(age * 13) * 0.14 * Math.max(0, 1 - age / 1.4) : 0), 9, dt);
      R.head.rotation.z = damp(R.head.rotation.z, (F.lean || 0) + (fk === 'tilt' ? 0.22 : 0), 7, dt);
      R.torso.scale.setScalar(damp(R.torso.scale.x, F.puff ? 1.1 : 1, 7, dt)); R.mark.position.z = 0.408 + (R.torso.scale.x - 1) * 0.5;
      R.shade.visible = gear === 'specs'; R.cap.visible = gear === 'beret'; R.bow.visible = gear !== 'beret';
      R.coin.visible = fk === 'coin'; if (fk === 'coin') { const k = (fi % 1.2) / 1.2; R.coin.position.set(0.98, -0.34 + Math.sin(k * Math.PI) * 0.72, 0.3); R.coin.rotation.z = fi * 13; }
      const toward = at.includes('right') ? 0 : 1;
      R.hands.forEach((h, i) => {
        const d = i ? 1 : -1; let x = 0.82, y = -0.62 + on * Math.sin(t * 1.8 + i * 2) * 0.03, z = 0.14;
        if (F.wave && (F.wave > 1 || i === toward)) { x = 1.08; y = 0.02 + on * Math.sin(t * 12 + i) * 0.09; }
        else if (F.chin && i) { x = 0.36; y = -0.24; z = 0.66; } else if (F.shrug) { x = 1.02; y = -0.36; } else if (live === 'wow') { x = 0.7; y = -0.12; z = 0.6; } else if (live === 'worried') { x = 0.3; y = -0.42; z = 0.6; } else if (F.puff) { x = 0.7; y = -0.7; z = 0.3; }
        else if (talk && i === toward) { x = 1.0; y = -0.2 + on * Math.sin(t * 9) * 0.07; } else if (fk === 'coin' && i) { x = 0.98; y = -0.5; z = 0.3; }
        h.position.x = damp(h.position.x, x * d, 9, dt); h.position.y = damp(h.position.y, y, 9, dt); h.position.z = damp(h.position.z, z, 9, dt);
      });
      paintFace(F, t, dt, !still && !asleep && t % 4.3 < 0.13, talk ? 0.25 + Math.abs(Math.sin(t * 13)) * 0.5 : 0, still);
      R.r.render(R.s, R.cam);
    }
    raf = requestAnimationFrame(frame);
  }
  addEventListener('pointermove', e => {
    look = [Math.max(-1, Math.min(1, (e.clientX - p.x) / 500)), Math.max(-1, Math.min(1, (e.clientY - p.y) / 420))]; idleT = performance.now();
    if (drag) { if (e.pointerId !== drag.id) return; const dx = e.clientX - drag.px, dy = e.clientY - drag.py; drag.px = e.clientX; drag.py = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (Math.sign(dx) !== drag.dir && Math.abs(dx) > 6) { drag.dir = Math.sign(dx); if (++shaken === 7) feel('dizzy'); } if (drag.moved > 6 && mood !== 'dizzy') { if (drag.moved < 60) feel('wow'); } if (drag.moved > 6) { drag.x = Math.max(50, Math.min(innerWidth - 50, e.clientX)); drag.y = Math.max(50, Math.min(innerHeight - 50, e.clientY)); say.classList.add('away'); } }
  }, { passive: true });
  addEventListener('keydown', () => { idleT = performance.now(); });
  body.addEventListener('pointermove', e => { if (drag) return; petted += Math.abs(e.movementX); if (petted > 420) { petted = 0; feel('love'); } });
  body.addEventListener('pointerleave', () => { petted = 0; });
  body.addEventListener('pointerdown', e => { if (drag) return; shaken = 0; drag = { id: e.pointerId, px: e.clientX, py: e.clientY, x: p.x, y: p.y, moved: 0 }; body.setPointerCapture?.(e.pointerId); });
  const drop = () => { if (!drag) return; const m = drag.moved; drag = null; say.classList.remove('away'); draggedAt = m > 6 ? performance.now() : -1e9; };
  body.addEventListener('pointerup', drop); body.addEventListener('pointercancel', drop);
  let draggedAt = -1e9; // letting go of a drag can send a click, or with a finger none at all
  body.addEventListener('click', () => { if (performance.now() - draggedAt < 80) return; menu = !menu; if (menu) feel('happy'); paint(); });
  addEventListener('resize', () => visible && place());

  function paint() {
    if (!line && !menu) { say.hidden = true; return; }
    const show = menu ? { text: 'What do you need?', actions: [{ label: 'Close the folder', fn: () => { menu = false; onClose(); } }, getMuted() ? { label: 'Show tips', fn: () => { menu = false; setMuted(false); paint(); } } : { label: 'Hide tips', fn: () => { menu = false; setMuted(true); paint(); } }, { label: 'Tell me something', fn: () => { menu = false; tidbit(true); } }, ...(line?.menu || [])] } : line;
    say.hidden = !menu && getMuted();
    text.textContent = show.text; acts.replaceChildren(...(show.actions || []).map((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = i && a.quiet !== 0 ? 'say-btn quiet' : 'say-btn'; b.textContent = a.label; b.onclick = () => { menu = false; a.fn(); if (menu === false && line === show) return; paint(); }; return b; }));
    acts.hidden = !show.actions?.length; place();
    say.classList.remove('in'); void say.offsetWidth; say.classList.add('in');
  }

  // on small screens a line with nothing to press steps aside so the page can be read
  let quiet = 0;
  const stepAside = () => { clearTimeout(quiet); if (docked() && line && !line.actions?.length) { const mine = line; quiet = setTimeout(() => { if (line === mine && !menu) { line = null; paint(); } }, 6500); } };

  // A tidbit borrows the bubble and gives it back.
  function tidbit(asked) {
    if (!asked && (getMuted() || menu || line?.fact)) return; const back = line?.fact ? line.back : line, [t, m] = nextFact(getCompanies());
    lastFact = performance.now(); feel(m);
    line = { text: t, fact: true, back, t: performance.now(), menu: back?.menu, actions: [{ label: back ? 'Back to it' : 'Nice', fn: () => { line = back; if (line) line.t = performance.now(); if (!line) paint(); } }, { label: 'Another', fn: () => tidbit(true) }] };
    if (asked && getMuted()) { setMuted(false); }
    paint();
  }
  setInterval(() => { const now = performance.now(); if (visible && !document.hidden && now - lastFact > 150000 && now - idleT > 20000 && now - idleT < 55000 && !document.activeElement?.matches('input,textarea,select')) tidbit(false); }, 4000);

  return {
    say(textLine, o = {}) { at = o.at || at; line = { text: textLine, actions: o.actions, menu: o.menu, t: performance.now() }; menu = false; idleT = performance.now(); if (o.mood) feel(o.mood); paint(); stepAside(); },
    react(m) { feel(m); idleT = performance.now(); }, tidbit: () => tidbit(true),
    wear(g) { gear = g; }, mood: () => (performance.now() < moodT ? mood : 'calm'),
    tint(color) { R?.badge(color); },
    show() { if (visible) return; visible = true; rig.hidden = false; placed = false; p.y = innerHeight + 160; place(); last = performance.now(); raf = requestAnimationFrame(frame); },
    hide() { visible = false; line = null; menu = false; rig.hidden = true; say.hidden = true; cancelAnimationFrame(raf); },
    place: () => visible && place(),
  };
}
