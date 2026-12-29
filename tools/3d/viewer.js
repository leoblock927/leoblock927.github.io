// Free-rotation model viewer. site.js calls start() for each element with data-src.
// Every model on a page shares one WebGL renderer and copies its picture to its own
// 2D canvas, and nothing is drawn unless something is moving.
import {
  NeutralToneMapping, AmbientLight, Box3, MeshBasicMaterial, DirectionalLight, MathUtils, PerspectiveCamera,
  PMREMGenerator, Quaternion, Scene, SRGBColorSpace, Vector3, WebGLRenderer
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
let shared;
function gpu() {
  if (shared) return shared;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  const pm = new PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return shared = { renderer, env };
}

// resolves once the model is on screen, or rejects if it can't be shown
export function start(fig) { return new Promise((done, reject) => {
  const cfg = JSON.parse(fig.dataset.view || '{}');
  const box = fig.querySelector('.m3v') || fig;
  const msg = fig.querySelector('.m3s');
  const fail = e => { fig.classList.add('err'); if (msg) msg.textContent = "3D view isn't available in this browser"; reject(e); };

  let renderer, env;
  try { ({ renderer, env } = gpu()); }
  catch (e) { return fail(e); }
  const cv = document.createElement('canvas'), ink = cv.getContext('2d');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', (fig.dataset.label || '3D model') + '. Drag or use the arrow keys to rotate' + (msg ? ', plus and minus to zoom.' : '.'));

  const scene = new Scene();
  scene.environment = env;
  scene.environmentIntensity = cfg.env || 0.45;
  scene.add(new AmbientLight(0xffffff, 0.4));
  const cam = new PerspectiveCamera(32, 1, 0.01, 100);
  const key = new DirectionalLight(0xffffff, 1.5); key.position.set(-1.5, 3, 2); cam.add(key); scene.add(cam);

  cv.style.touchAction = 'pan-y';

  let W = 0, H = 0, sharp = 2, slow = 0, running = false, radius = 1, raf = 0, visible = false, last = 0, needs = true, spinning = false, spin = 0, explode = 0, explodeTo = 0, flip = null;
  // turn is the camera's orientation around the model; zoomed is the viewer's own zoom on top of the fitted distance
  const turn = new Quaternion(), step = new Quaternion(), corners = [], p = new Vector3();
  let homeD = 1, homeNeed = 1, zoomed = 1, vx = 0, vy = 0, held = null, moved = 0;
  const parts = [], rotors = [];

  const kick = () => { needs = true; if (!raf && visible) raf = requestAnimationFrame(tick); };
  function size() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    const k = Math.min(devicePixelRatio || 1, sharp);
    W = Math.round(w * k); H = Math.round(h * k);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    homeD = fit(); homeNeed = need(viewTurn(az, el)); kick();
  }
  // distance that fits the bounding sphere in the narrower field of view
  function fit() {
    const v = MathUtils.degToRad(cam.fov) / 2, h = Math.atan(Math.tan(v) * cam.aspect);
    return radius / Math.sin(Math.min(v, h)) * MathUtils.lerp(0.9, cfg.fit || 0.72, MathUtils.clamp(cam.aspect - 1, 0, 1));
  }
  const viewTurn = (a, e) => new Quaternion().setFromAxisAngle(Y, MathUtils.degToRad(a)).multiply(new Quaternion().setFromAxisAngle(X, MathUtils.degToRad(-e)));
  // distance at which the whole model is in the picture from this side
  function need(q) {
    const t = Math.tan(MathUtils.degToRad(cam.fov) / 2), inv = q.clone().invert(); let d = 0;
    corners.forEach(c => { p.copy(c).applyQuaternion(inv); d = Math.max(d, p.z + Math.max(Math.abs(p.x) / cam.aspect, Math.abs(p.y)) / t); });
    return d;
  }
  // tall sides of a model step back just enough to stay in the frame
  function place() {
    const d = Math.max(homeD, need(turn) * Math.min(1.04, homeD / homeNeed));
    cam.quaternion.copy(turn); cam.position.set(0, 0, d * zoomed).applyQuaternion(turn);
  }
  // turn as seen on screen, so there is no up or down limit
  function rotate(dx, dy) {
    turn.multiply(step.setFromAxisAngle(Y, -dx)).multiply(step.setFromAxisAngle(X, -dy)).normalize();
  }
  function setView(az, el, animate, z = zoomed) {
    const to = viewTurn(az, el); vx = vy = 0;
    if (animate && !calm) flip = { from: turn.clone(), to, z0: zoomed, z1: z, t: 0 };
    else { flip = null; turn.copy(to); zoomed = z; }
    kick();
  }
  function tick(now) {
    raf = 0;
    const gap = now - last, dt = Math.min(gap / 1000 || 0, 0.05); last = now;
    // slow graphics: draw fewer pixels so dragging stays smooth
    if (running && gap > 34 && sharp > 1 && ++slow > 4) { sharp = Math.max(1, sharp - 0.5); slow = 0; size(); }
    let more = false;
    if (flip) {
      flip.t = Math.min(1, flip.t + Math.min(gap / 1000 || 0, 0.2) / 0.7);
      const k = flip.t * flip.t * (3 - 2 * flip.t);
      turn.slerpQuaternions(flip.from, flip.to, k); zoomed = flip.z0 + (flip.z1 - flip.z0) * k;
      if (flip.t >= 1) flip = null; more = true;
    }
    if (Math.abs(explodeTo - explode) > 0.001) { explode += (explodeTo - explode) * (calm ? 1 : Math.min(1, dt * 9)); more = true; } else explode = explodeTo;
    parts.forEach(p => p.o.position.copy(p.p).addScaledVector(p.d, explode));
    const target = spinning ? 9 : 0;
    if (rotors.length && (spinning || spin > 0.01)) { spin += (target - spin) * Math.min(1, dt * 1.6); rotors.forEach(r => { r.rotation.y += spin * dt; }); more = true; }
    if (held !== null) more = true;
    else if (Math.hypot(vx, vy) > 0.02) { rotate(vx * dt, vy * dt); const k = Math.exp(-dt * 5); vx *= k; vy *= k; more = true; }
    if (more || needs) { draw(); needs = false; }
    running = more && visible;
    if (running) raf = requestAnimationFrame(tick);
  }
  function draw() {
    place();
    const s = renderer.domElement;
    if (s.width !== W || s.height !== H) { renderer.setPixelRatio(1); renderer.setSize(W, H, false); }
    renderer.toneMappingExposure = cfg.exposure || 1;
    renderer.render(scene, cam);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } else ink.clearRect(0, 0, W, H);
    ink.drawImage(s, 0, 0);
  }

  let px = 0, py = 0, pt = 0;
  cv.addEventListener('pointerdown', e => {
    if (e.button || held !== null) return;
    held = e.pointerId; cv.setPointerCapture(held); flip = null; vx = vy = 0; moved = 0; px = e.clientX; py = e.clientY; pt = e.timeStamp;
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== held) return;
    const dx = e.clientX - px, dy = e.clientY - py, k = Math.PI * 1.1 / Math.min(box.clientWidth, box.clientHeight * 1.4);
    moved += Math.abs(dx) + Math.abs(dy); if (moved < 4) return;
    fig.classList.add('used');
    const t = Math.max(8, e.timeStamp - pt); px = e.clientX; py = e.clientY; pt = e.timeStamp;
    rotate(dx * k, dy * k);
    vx = vx * 0.5 + dx * k / t * 500; vy = vy * 0.5 + dy * k / t * 500; kick();
  });
  const drop = e => { if (e.pointerId !== held) return; held = null; if (calm || e.timeStamp - pt > 80) vx = vy = 0; kick(); };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  cv.addEventListener('dblclick', () => { if (msg) setView(az, el, true, 1); });
  if (fig.dataset.href) cv.addEventListener('click', () => { if (moved < 4) location.href = fig.dataset.href; });

  function zoom(f) {
    flip = null;
    zoomed = MathUtils.clamp(zoomed * f, 0.35, 2.2); kick();
  }
  if (msg) {
  // plain scrolling keeps moving the page; ctrl/cmd + scroll, pinch or full screen zooms
  cv.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey || fig.classList.contains('full'))) return;
    e.preventDefault(); zoom(Math.exp(MathUtils.clamp(e.deltaY, -60, 60) * 0.004));
  }, { passive: false });
  let pinch = 0;
  const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  cv.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = gap(e.touches); }, { passive: true });
  cv.addEventListener('touchmove', e => { if (e.touches.length === 2 && pinch) { e.preventDefault(); const g = gap(e.touches); zoom(pinch / g); pinch = g; } }, { passive: false });
  }
  cv.addEventListener('keydown', e => {
    const a = 0.15;
    if (e.key === 'ArrowLeft') rotate(-a, 0); else if (e.key === 'ArrowRight') rotate(a, 0);
    else if (e.key === 'ArrowUp') rotate(0, -a); else if (e.key === 'ArrowDown') rotate(0, a);
    else if (e.key === 'Enter' && fig.dataset.href) { location.href = fig.dataset.href; return; }
    else if (msg && (e.key === '+' || e.key === '=')) zoom(0.88); else if (msg && e.key === '-') zoom(1.14); else return;
    e.preventDefault(); flip = null; vx = vy = 0; fig.classList.add('used'); kick();
  });

  // buttons
  const on = (sel, fn) => fig.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => fn(b)));
  const [az, el] = cfg.view || [35, 30];
  on('[data-do=reset]', () => { if (explodeTo) fig.querySelector('[data-do=explode]').click(); setView(az, el, true, 1); });
  on('[data-do=in]', () => zoom(0.8));
  on('[data-do=out]', () => zoom(1.25));
  on('[data-angle]', b => { const v = b.dataset.angle.split(',').map(Number); setView(v[0], v[1], true); });
  on('[data-do=run]', b => { spinning = !spinning; b.setAttribute('aria-pressed', spinning); kick(); });
  on('[data-do=explode]', b => {
    explodeTo = explodeTo ? 0 : 1; b.setAttribute('aria-pressed', !!explodeTo);
    if (cfg.back) { const z = MathUtils.clamp(zoomed * (explodeTo ? cfg.back : 1 / cfg.back), 0.35, 2.2); if (calm) zoomed = z; else flip = { from: turn.clone(), to: turn.clone(), z0: zoomed, z1: z, t: 0 }; }
    kick();
  });
  on('[data-hide]', b => {
    const show = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', show);
    b.dataset.hide.split(',').forEach(n => { const o = scene.getObjectByName(n); if (o) o.visible = show; }); kick();
  });
  const fullBtn = fig.querySelector('[data-do=full]');
  const setFull = v => {
    fig.classList.toggle('full', v); document.documentElement.classList.toggle('m3lock', v);
    cv.style.touchAction = v ? 'none' : 'pan-y';
    fullBtn.setAttribute('aria-pressed', v); fullBtn.setAttribute('aria-label', v ? 'Close full screen' : 'Full screen');
    size();
  };
  if (fullBtn) {
    fullBtn.addEventListener('click', () => setFull(!fig.classList.contains('full')));
    addEventListener('keydown', e => { if (e.key === 'Escape' && fig.classList.contains('full')) { setFull(false); fullBtn.focus(); } });
  }

  loader.load(fig.dataset.src, g => {
    const m = g.scene;
    (cfg.hidden || []).forEach(n => { const o = m.getObjectByName(n); if (o) o.visible = false; });
    m.traverse(o => { const t = o.material && o.material.map; if (t) t.anisotropy = 8; });
    (cfg.glow || []).forEach(n => { const o = m.getObjectByName(n); if (o) o.traverse(q => { if (q.isMesh) q.material = new MeshBasicMaterial({ vertexColors: !!q.geometry.attributes.color, color: q.geometry.attributes.color ? 0xffffff : q.material.color, toneMapped: false }); }); });
    const b = new Box3();
    (cfg.frame ? cfg.frame.map(n => m.getObjectByName(n)).filter(Boolean) : [m]).forEach(o => b.expandByObject(o));
    const c = b.getCenter(new Vector3()); radius = b.getSize(new Vector3()).length() / 2;
    const s = b.getSize(new Vector3()).multiplyScalar(0.5);
    for (let i = 0; i < 8; i++) corners.push(new Vector3(i & 1 ? s.x : -s.x, i & 2 ? s.y : -s.y, i & 4 ? s.z : -s.z));
    m.position.sub(c); scene.add(m);
    Object.entries(cfg.explode || {}).forEach(([n, d]) => { const o = m.getObjectByName(n); if (o) parts.push({ o, p: o.position.clone(), d: new Vector3(...d) }); });
    (cfg.rotor || []).forEach(n => { const o = m.getObjectByName(n); if (o) rotors.push(o); });
    cam.near = radius / 50; cam.far = radius * 40; size();
    setView(az, el);
    // build the shaders before swapping the picture out, so the page never stutters
    renderer.compileAsync(scene, cam).catch(() => {}).then(() => {
    draw(); box.appendChild(cv); fig.classList.add('ready'); if (msg) msg.textContent = '';
    new ResizeObserver(size).observe(box);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; last = performance.now(); if (visible) kick(); }).observe(box);
    visible = true; kick();
    fig.m3 = { cam, scene, setView, kick, turn }; done();
    });
  }, undefined, fail);
}); }
