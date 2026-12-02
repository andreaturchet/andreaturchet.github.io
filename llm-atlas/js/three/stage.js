// A Stage owns one WebGL canvas: renderer, camera, lights, orbit controls, hover picking and
// a render loop that only runs while the canvas is on screen. Views are plain objects:
// { group, picks:[{obj, info:{t,b}, click?}], update(t, dt, pulse), dir:[x,y,z], pad? }
import { THREE, disposeTree } from './kit3.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9deee, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(7, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 20, bottom: -8, near: 1, far: 60 });
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: .09 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  return { sun, ground };
}

// Camera placement that fits a box exactly: every corner must fall inside the view frustum.
function frame(camera, box, dir = [.45, .3, .85], center, margin = 1.06) {
  const ctr = center ? new THREE.Vector3(...center) : box.getCenter(new THREE.Vector3());
  const d = new THREE.Vector3(...dir).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), th = tv * camera.aspect, c = new THREE.Vector3();
  let dist = 0;
  for (let i = 0; i < 8; i++) {
    c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(ctr);
    const z = c.dot(d);
    dist = Math.max(dist, z + Math.abs(c.dot(up)) / tv, z + Math.abs(c.dot(right)) / th);
  }
  return { ctr, d, dist: dist * margin };
}

export class Stage {
  constructor(el, opts = {}) {
    this.el = el; this.opts = opts;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    Object.assign(this.labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    el.appendChild(this.labels.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, .1, 300);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .08, enablePan: false, minDistance: 2, maxDistance: 80 });
    this.controls.enableZoom = opts.zoom !== false;
    this.rig = lights(this.scene);
    this.view = null; this.hovered = null; this.visible = false; this.t = 0;
    this.frameRequest = null; this.hoverFrame = null; this.lastFrame = null;
    this._pickSrc = null; this._pickObjs = null;
    this.covered = Boolean(el.closest('[inert]'));
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.pauseOverride = null;
    this.pulses = new Map();
    this.pulse = (material, strength) => { this.pulses.set(material, strength); this.applyEmissive(material); };
    this.tick = this.tick.bind(this);
    this.invalidate = this.invalidate.bind(this);
    this.onControlStart = () => { this.userMoved = true; };
    this.controls.addEventListener('start', this.onControlStart);
    this.controls.addEventListener('change', this.invalidate);
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2(); this.pointer = null; this.press = null;
    const c = this.renderer.domElement;
    c.addEventListener('pointermove', e => {
      if (this.press?.id === e.pointerId && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) >= 6) this.press = null;
      if (e.pointerType !== 'touch') {
        this.pointer = [e.clientX, e.clientY];
        if (this.frameRequest === null && this.hoverFrame === null && this.canRender()) {
          this.hoverFrame = requestAnimationFrame(() => {
            this.hoverFrame = null;
            if (!this.pointer || !this.canRender()) return;
            const prev = this.hovered;
            this.setHover(this.pickAt(...this.pointer));
            this.pointer = null;
            if (this.hovered !== prev) this.invalidate();
          });
        }
      }
    });
    c.addEventListener('pointerleave', e => {
      if (e.pointerType === 'touch') return;
      this.pointer = null;
      if (this.hovered) { this.setHover(null); this.invalidate(); }
    });
    c.addEventListener('pointerdown', e => {
      this.press = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    });
    c.addEventListener('pointercancel', () => { this.press = null; });
    c.addEventListener('pointerup', e => {
      const press = this.press; this.press = null;
      if (press?.id !== e.pointerId || Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 6) return;
      const hit = this.pickAt(e.clientX, e.clientY);
      hit?.click?.();
      this.setHover(hit?.click ? this.pickAt(e.clientX, e.clientY) : hit);
      this.invalidate();
    });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.syncFrames();
    }, { rootMargin: '100px' });
    this.io.observe(el);
    this.onVisibility = () => this.syncFrames();
    this.onSheet = () => {
      const covered = Boolean(this.el.closest('[inert]'));
      if (this.covered === covered) return;
      this.covered = covered;
      this.syncFrames();
    };
    this.onMotion = () => this.syncPause();
    this.reducedMotion.addEventListener('change', this.onMotion);
    document.addEventListener('visibilitychange', this.onVisibility);
    addEventListener('atlas:sheet', this.onSheet);
    this.resize();
  }
  get paused() { return this.pauseOverride ?? this.reducedMotion.matches; }
  set paused(value) {
    if (value === this.pauseOverride) return;
    this.pauseOverride = value;
    this.syncPause();
  }
  syncPause() {
    this.lastFrame = null;
    this.opts.onPauseChange?.(this.paused);
    this.invalidate();
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.labels.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.view && !this.userMoved) this.fit();
    this.invalidate();
  }
  show(view) {
    this.clearView();
    this.t = 0;
    this.lastFrame = null;
    this.pauseOverride = null;
    this.userMoved = false;
    this.pointer = null; this.press = null;
    this.renderer.domElement.style.cursor = 'grab';
    this.view = view; this.scene.add(view.group); view.stage = this;
    // Bounds are taken once, from the first frame: animated scenes must not re-frame when the window resizes.
    view.update?.(this.t, 0, this.pulse);
    this.bounds = view.bounds ? new THREE.Box3(new THREE.Vector3(...view.bounds[0]), new THREE.Vector3(...view.bounds[1])) : new THREE.Box3().setFromObject(view.group);
    this.fit(); this.opts.onInfo?.(null);
    if (!this.covered) this.renderOnce();
    this.syncPause();
  }
  clearView() {
    if (!this.view) return;
    this.scene.remove(this.view.group);
    disposeTree(this.view.group);
    this.view.dispose?.();
    this.view.stage = null;
    this.view = null;
    this.hovered = null;
    this._pickSrc = null; this._pickObjs = null;
    this.pulses.clear();
  }
  fit() {
    const v = this.view; if (!v || !this.bounds) return;
    const framing = v.framing?.(this.el.clientWidth) || { bounds: this.bounds, dir: v.dir, center: v.center };
    const f = frame(this.camera, framing.bounds, framing.dir, framing.center, v.pad);
    let dist = f.dist;
    const place = () => { this.controls.target.copy(f.ctr); this.camera.position.copy(f.ctr).addScaledVector(f.d, dist); this.controls.update(); };
    place();
    // Labels are HTML, so they are not in the bounds: step back until every one of them is inside the box.
    const w = this.el.clientWidth, h = this.el.clientHeight;
    for (let k = 0; k < 8 && w > 40 && h > 40; k++) {
      this.labels.render(this.scene, this.camera);
      const b = this.el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, sc = b.width / w;
      let over = 1;
      for (const s of this.labels.domElement.querySelectorAll('.lab3 span')) {
        if (s.parentElement.style.display === 'none') continue;
        const r = s.getBoundingClientRect(); if (!r.width) continue;
        over = Math.max(over, Math.max(cx - r.left, r.right - cx) / (b.width / 2 - 12 * sc), Math.max(cy - r.top, r.bottom - cy) / (b.height / 2 - 12 * sc));
      }
      if (over <= 1.001) break;
      dist *= Math.min(over, 1.25); place();
    }
  }
  setHover(p) {
    if (this.hovered === p) return;
    if (this.hovered?.obj.material) { this.hovered.obj.material.userData.hover = false; this.applyEmissive(this.hovered.obj.material); }
    this.hovered = p;
    if (p?.obj.material) { p.obj.material.userData.hover = true; this.applyEmissive(p.obj.material); }
    this.opts.onInfo?.(p ? p.info : null);
    this.renderer.domElement.style.cursor = p?.click ? 'pointer' : 'grab';
  }
  applyEmissive(material) { material.emissiveIntensity = (material.userData.hover ? .2 : 0) + (this.pulses.get(material) || 0); }
  pickAt(x, y) {
    if (!this.view) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    this.ptr.set(2 * (x - r.left) / r.width - 1, 1 - 2 * (y - r.top) / r.height);
    this.ray.setFromCamera(this.ptr, this.camera);
    const picks = this.view.picks;
    if (this._pickSrc !== picks) { this._pickSrc = picks; this._pickObjs = picks.map(p => p.obj); }
    const hit = this.ray.intersectObjects(this._pickObjs, false)[0];
    return hit ? picks.find(p => p.obj === hit.object) : null;
  }
  renderOnce() { this.renderer.render(this.scene, this.camera); this.labels.render(this.scene, this.camera); }
  canRender() { return this.view && this.visible && !this.covered && !document.hidden && !this.disposed; }
  invalidate() {
    if (this.frameRequest === null && this.canRender()) this.frameRequest = requestAnimationFrame(this.tick);
  }
  syncFrames() {
    if (this.canRender()) this.invalidate();
    else this.stopFrames();
  }
  stopFrames() {
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    if (this.hoverFrame !== null) cancelAnimationFrame(this.hoverFrame);
    this.frameRequest = null; this.hoverFrame = null; this.lastFrame = null;
  }
  tick(now) {
    this.frameRequest = null;
    if (!this.canRender()) { this.lastFrame = null; return; }
    const animate = this.view.update && !this.paused && !this.opts.still;
    if (animate) {
      const dt = this.lastFrame === null ? 0 : Math.min((now - this.lastFrame) / 1000, .05);
      this.lastFrame = now;
      this.t += dt;
      this.view.update(this.t, dt, this.pulse);
      const decay = Math.pow(.93, dt * 60);
      for (const [material, strength] of this.pulses) {
        const next = strength * decay;
        if (next < .01) this.pulses.delete(material); else this.pulses.set(material, next);
        this.applyEmissive(material);
      }
    }
    if (this.pointer) {
      this.setHover(this.pickAt(...this.pointer));
      this.pointer = null;
    }
    this.controls.update();
    this.renderOnce();
    if (animate) this.invalidate();
  }
  dispose() {
    this.disposed = true;
    this.stopFrames();
    document.removeEventListener('visibilitychange', this.onVisibility);
    removeEventListener('atlas:sheet', this.onSheet);
    this.reducedMotion.removeEventListener('change', this.onMotion);
    this.controls.removeEventListener('start', this.onControlStart);
    this.controls.removeEventListener('change', this.invalidate);
    this.controls.dispose();
    this.ro.disconnect(); this.io.disconnect();
    this.clearView();
    if (this.rig) {
      this.rig.ground.geometry.dispose();
      this.rig.ground.material.dispose();
      this.rig.sun.shadow?.map?.dispose();
      this.rig = null;
    }
    // Browsers allow about 16 live WebGL contexts and free a disposed one only at garbage collection:
    // give it back now, or opening many models in a row kills the oldest stage on the page.
    this.renderer.forceContextLoss(); this.renderer.dispose(); this.el.innerHTML = '';
  }
}

// One shared offscreen renderer for gallery thumbnails (released explicitly once the queue goes idle).
let snap = null;
export function snapshot(view, w = 520, h = 420) {
  if (!snap) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), rig = lights(scene);
    snap = { r, scene, rig, camera: new THREE.PerspectiveCamera(30, 1, .1, 300) };
  }
  const { r, scene, camera } = snap;
  r.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  scene.add(view.group);
  if (view.pose) view.pose(); else view.update?.(3.2, 0);
  const f = frame(camera, new THREE.Box3().setFromObject(view.group), view.dir, view.center, 1.03);
  camera.position.copy(f.ctr).addScaledVector(f.d, f.dist);
  camera.lookAt(f.ctr);
  r.render(scene, camera);
  const url = r.domElement.toDataURL('image/png');
  scene.remove(view.group); disposeTree(view.group);
  return url;
}

export function releaseSnapshot() {
  if (!snap) return;
  snap.rig.ground.geometry.dispose();
  snap.rig.ground.material.dispose();
  snap.rig.sun.shadow?.map?.dispose();
  snap.r.forceContextLoss();
  snap.r.dispose();
  snap = null;
}
