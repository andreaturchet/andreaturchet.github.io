import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };
export const dummy = new THREE.Object3D();
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .82, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0, ...o });
export const sh = o => { o.castShadow = true; o.receiveShadow = true; return o; };
export const rbox = (w, h, d, color, r = .02) => sh(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, h / 2.2, w / 2.2, d / 2.2)), mat(color)));
export const box = (w, h, d, color) => sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)));
export const at = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export function lab(text, cls = '') {
  const el = document.createElement('div');
  el.className = 'lab3 ' + cls;
  el.innerHTML = `<span>${text}</span>`;
  return new CSS2DObject(el);
}
export function line(pts, color = 0x55555f, o = {}) {
  const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
  const m = o.dashed ? new THREE.LineDashedMaterial({ color, dashSize: .08, gapSize: .06, transparent: true, opacity: o.opacity ?? 1 })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity: o.opacity ?? 1 });
  const l = new THREE.Line(g, m);
  if (o.dashed) l.computeLineDistances();
  return l;
}
export function tube(points, r, color, o = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(c, o.seg || 32, r, 8, false), mat(color, o.mat || {}));
}
export const tint = (hex, f) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), f);
export const rand = n => Math.floor(Math.random() * n);
export function pickK(n, k) { const s = new Set(); k = Math.min(k, n); while (s.size < k) s.add(rand(n)); return [...s]; }
export const sphere = (r, color, glow = .5) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color, { emissive: color, emissiveIntensity: glow }));
export function disposeTree(o) {
  o.traverse(x => {
    if (x.isCSS2DObject) x.element.remove();
    x.geometry?.dispose?.();
    if (x.material) (Array.isArray(x.material) ? x.material : [x.material]).forEach(m => m.dispose?.());
  });
}
