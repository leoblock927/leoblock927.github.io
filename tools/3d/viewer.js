// Spin-and-zoom model viewer. Each <figure class="m3" data-src="x.glb"> loads
// only when it nears the viewport, and draws only while something is moving.
import {
  NeutralToneMapping, AmbientLight, Box3, MeshBasicMaterial, DirectionalLight, MathUtils, PerspectiveCamera,
  PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function start(fig) {
  const cfg = JSON.parse(fig.dataset.view || '{}');
  const box = fig.querySelector('.m3v');
  const msg = fig.querySelector('.m3s');
  const fail = () => { fig.classList.add('err'); if (msg) msg.textContent = "3D view isn't available in this browser"; };

  let renderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (e) { return fail(); }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = cfg.exposure || 1;
  const cv = renderer.domElement;
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', (fig.dataset.label || '3D model') + '. Drag or use the arrow keys to rotate, plus and minus to zoom.');

  const scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = cfg.env || 0.45;
  pm.dispose();
  scene.add(new AmbientLight(0xffffff, 0.4));
  const cam = new PerspectiveCamera(32, 1, 0.01, 100);
  const key = new DirectionalLight(0xffffff, 1.5); key.position.set(-1.5, 3, 2); cam.add(key); scene.add(cam);

  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = !calm; ctl.dampingFactor = 0.08; ctl.enablePan = false; ctl.enableZoom = false;
  ctl.autoRotateSpeed = cfg.speed || 1.2;
  cv.style.touchAction = 'pan-y';

  let slow = 0, radius = 1, home = new Vector3(), raf = 0, visible = false, last = 0, needs = true, spinning = false, spin = 0, explode = 0, explodeTo = 0, flip = null;
  const parts = [], rotors = [];

  const kick = () => { needs = true; if (!raf && visible) raf = requestAnimationFrame(tick); };
  function size() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix(); kick();
  }
  // distance that fits the bounding sphere in the narrower field of view
  function fit() {
    const v = MathUtils.degToRad(cam.fov) / 2, h = Math.atan(Math.tan(v) * cam.aspect);
    return radius / Math.sin(Math.min(v, h)) * MathUtils.lerp(0.9, cfg.fit || 0.72, MathUtils.clamp(cam.aspect - 1, 0, 1));
  }
  function setView(az, el, animate) {
    const a = MathUtils.degToRad(az), e = MathUtils.degToRad(el), d = fit();
    const to = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d);
    if (animate) flip = { from: cam.position.clone(), to, t: 0 };
    else cam.position.copy(to);
    kick();
  }
  function stopAuto() { ctl.autoRotate = false; }
  function tick(now) {
    raf = 0;
    const gap = now - last, dt = Math.min(gap / 1000 || 0, 0.05); last = now;
    // no GPU: stop the idle spin so the page stays responsive
    if (ctl.autoRotate && gap > 120 && gap < 2000 && ++slow > 6) stopAuto();
    let more = false;
    if (flip) {
      flip.t = Math.min(1, calm ? 1 : flip.t + dt / 0.7);
      const k = flip.t * flip.t * (3 - 2 * flip.t), a = flip.from, b = flip.to;
      const la = a.length(), lb = b.length();
      const s1 = Math.acos(MathUtils.clamp(a.y / la, -1, 1)), s2 = Math.acos(MathUtils.clamp(b.y / lb, -1, 1));
      const t1 = Math.atan2(a.x, a.z); let dT = Math.atan2(b.x, b.z) - t1; dT = Math.atan2(Math.sin(dT), Math.cos(dT));
      cam.position.setFromSphericalCoords(la + (lb - la) * k, Math.max(0.001, Math.min(Math.PI - 0.001, s1 + (s2 - s1) * k)), t1 + dT * k);
      if (flip.t >= 1) flip = null; more = true;
    }
    if (Math.abs(explodeTo - explode) > 0.001) { explode += (explodeTo - explode) * (calm ? 1 : Math.min(1, dt * 9)); more = true; } else explode = explodeTo;
    parts.forEach(p => p.o.position.copy(p.p).addScaledVector(p.d, explode));
    const target = spinning ? 9 : 0;
    if (rotors.length && (spinning || spin > 0.01)) { spin += (target - spin) * Math.min(1, dt * 1.6); rotors.forEach(r => { r.rotation.y += spin * dt; }); more = true; }
    if (ctl.update(dt)) more = true;
    if (ctl.autoRotate) more = true;
    if (more || needs) { renderer.render(scene, cam); needs = false; }
    if (more && visible) raf = requestAnimationFrame(tick);
  }
  ctl.addEventListener('change', kick);
  ctl.addEventListener('start', () => { stopAuto(); flip = null; fig.classList.add('used'); });

  function zoom(f) {
    stopAuto(); flip = null;
    cam.position.setLength(MathUtils.clamp(cam.position.length() * f, ctl.minDistance, ctl.maxDistance)); kick();
  }
  // plain scrolling keeps moving the page; ctrl/cmd + scroll, pinch or full screen zooms
  cv.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey || fig.classList.contains('full'))) return;
    e.preventDefault(); zoom(Math.exp(MathUtils.clamp(e.deltaY, -60, 60) * 0.004));
  }, { passive: false });
  let pinch = 0;
  const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  cv.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = gap(e.touches); }, { passive: true });
  cv.addEventListener('touchmove', e => { if (e.touches.length === 2 && pinch) { e.preventDefault(); const g = gap(e.touches); zoom(pinch / g); pinch = g; } }, { passive: false });
  cv.addEventListener('keydown', e => {
    const s = new Vector3().copy(cam.position), r = s.length();
    let th = Math.atan2(s.x, s.z), ph = Math.acos(s.y / r);
    if (e.key === 'ArrowLeft') th -= 0.15; else if (e.key === 'ArrowRight') th += 0.15;
    else if (e.key === 'ArrowUp') ph -= 0.12; else if (e.key === 'ArrowDown') ph += 0.12;
    else if (e.key === '+' || e.key === '=') return zoom(0.88); else if (e.key === '-') return zoom(1.14); else return;
    e.preventDefault(); stopAuto(); flip = null;
    cam.position.setFromSphericalCoords(r, MathUtils.clamp(ph, 0.01, Math.PI - 0.01), th); kick();
  });

  // buttons
  const on = (sel, fn) => fig.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => fn(b)));
  const [az, el] = cfg.view || [35, 30];
  on('[data-do=reset]', () => { stopAuto(); if (explodeTo) fig.querySelector('[data-do=explode]').click(); setView(az, el, true); });
  on('[data-do=in]', () => zoom(0.8));
  on('[data-do=out]', () => zoom(1.25));
  on('[data-angle]', b => { stopAuto(); const v = b.dataset.angle.split(',').map(Number); setView(v[0], v[1], true); });
  on('[data-do=run]', b => { spinning = !spinning; b.setAttribute('aria-pressed', spinning); kick(); });
  on('[data-do=explode]', b => { explodeTo = explodeTo ? 0 : 1; if (cfg.back) { flip = null; const l = cam.position.length(); flip = { from: cam.position.clone(), to: cam.position.clone().setLength(MathUtils.clamp(l * (explodeTo ? cfg.back : 1 / cfg.back), ctl.minDistance, ctl.maxDistance)), t: 0 }; } b.setAttribute('aria-pressed', !!explodeTo); kick(); });
  on('[data-hide]', b => {
    const show = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', show);
    b.dataset.hide.split(',').forEach(n => { const o = scene.getObjectByName(n); if (o) o.visible = show; }); kick();
  });
  const fullBtn = fig.querySelector('[data-do=full]');
  const setFull = v => {
    fig.classList.toggle('full', v); document.documentElement.classList.toggle('m3lock', v);
    cv.style.touchAction = v ? 'none' : 'pan-y';
    fullBtn.setAttribute('aria-pressed', v); fullBtn.setAttribute('aria-label', v ? 'Close full screen' : 'Full screen');
    const d = cam.position.length() / fit(); size(); cam.position.setLength(fit() * d); kick();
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
    m.position.sub(c); scene.add(m);
    Object.entries(cfg.explode || {}).forEach(([n, d]) => { const o = m.getObjectByName(n); if (o) parts.push({ o, p: o.position.clone(), d: new Vector3(...d) }); });
    (cfg.rotor || []).forEach(n => { const o = m.getObjectByName(n); if (o) rotors.push(o); });
    cam.near = radius / 50; cam.far = radius * 40; size();
    ctl.minDistance = radius * 0.6; ctl.maxDistance = fit() * 2.2;
    setView(az, el); ctl.autoRotate = !calm;
    box.appendChild(cv); fig.classList.add('ready'); if (msg) msg.textContent = '';
    
    new ResizeObserver(size).observe(box);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; last = performance.now(); if (visible) kick(); }).observe(box);
    visible = true; kick();
    fig.m3 = { cam, scene, setView, kick, ctl };
  }, undefined, fail);
}

const figs = document.querySelectorAll('.m3');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } }), { rootMargin: '300px' });
  figs.forEach(f => io.observe(f));
} else figs.forEach(start);
