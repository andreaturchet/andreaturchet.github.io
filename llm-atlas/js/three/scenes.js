// 3D scenes for the story chapters. Field-based chapters reuse view C with a chosen model;
// the others are small dedicated animations of one mechanism.
import { THREE, dummy, mat, sh, rbox, box, at, lab, line, tint, pickK, sphere, tube } from './kit3.js';
import { MIX, COLORS as C, loopSpan } from '../data.js';
import { buildField } from './field.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const _colExpert = new THREE.Color(C.expert), _colExpertOn = new THREE.Color(C.expertOn), _v0 = new THREE.Vector3(0, 1, 0), _vTmp = new THREE.Vector3();

/* ---------- position: RoPE as rotation ---------- */
function position() {
  const g = new THREE.Group(), picks = [], n = 8, dx = .95, x0 = -(n - 1) * dx / 2, arrows = [], step = .55;
  // Two pairs of tokens, both two positions apart: their needles differ by the same angle.
  const pairs = [[0, 2], [4, 6]], hot = new Set(pairs.flat());
  for (let i = 0; i < n; i++) {
    const x = x0 + i * dx;
    const t = at(rbox(.62, .32, .32, hot.has(i) ? 0xc9d3fb : 0xe7e9f2, .05), x, .16); g.add(t);
    const disk = at(new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .04, 48), mat(C.white)), x, 1.05); disk.rotation.x = Math.PI / 2; g.add(disk);
    const piv = new THREE.Group(); piv.position.set(x, 1.05, .04); g.add(piv);
    const arr = at(box(.05, .32, .03, hot.has(i) ? MIX.mha.color : 0x8a8f9e), 0, .16); piv.add(arr);
    arrows.push(piv);
    picks.push({ obj: disk, info: { t: `Token ${i + 1}`, b: `RoPE rotates each query/key pair by an angle proportional to the token position: here ${Math.round(step * 180 / Math.PI)}° per position.` } });
    g.add(at(lab(`${i + 1}`, 'word'), x, -.12, .3));
  }
  const arcM = new THREE.MeshBasicMaterial({ color: MIX.mha.color }), deg = Math.round(2 * step * 180 / Math.PI);
  for (const [a, b] of pairs) {
    const A = V(x0 + a * dx, 1.5), B = V(x0 + b * dx, 1.5), mx = (A.x + B.x) / 2;
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, V(mx, 2.0, 0), B), 24, .012, 6), arcM));
    g.add(at(lab(`2 apart · ${deg}°`, ''), mx, 2.0));
  }
  g.add(at(lab('same distance → same relative angle', ''), 0, 2.55));
  return { group: g, picks, dir: [0, .15, 1], update(t) {
    const shift = t * .5;
    arrows.forEach((p, i) => { p.rotation.z = -(shift + i * step); });
  } };
}

/* ---------- KV sharing: MHA → GQA → MQA ---------- */
function kvShare() {
  const g = new THREE.Group(), picks = [], nQ = 8, dq = .5, x0 = -(nQ - 1) * dq / 2;
  const q = [], kv = [], lines = [];
  for (let i = 0; i < nQ; i++) {
    const qc = at(rbox(dq * .7, .5, .3, tint(MIX.mha.color, .55), .03), x0 + i * dq, .5); g.add(qc); q.push(qc);
    const kc = at(rbox(dq * .7, .5, .3, MIX.mha.color, .03), x0 + i * dq, 1.6); g.add(kc); kv.push(kc);
    const ln = line([[0, 0, 0], [0, 1, 0]], 0x8a8f9e, { opacity: .6 }); g.add(ln); lines.push(ln);
  }
  picks.push(...q.map(o => ({ obj: o, info: { t: 'Query head', b: 'Each query head still asks its own question.' } })));
  picks.push(...kv.map(o => ({ obj: o, info: { t: 'Key/value head', b: 'Cached for every token. Fewer K/V heads = smaller cache.' } })));
  const bar = at(box(1, .08, .2, C.cache), 0, 2.35); g.add(bar);
  const modeLab = lab('GQA · 2 K/V heads', 'r'); modeLab.position.set(x0 - .15, 3.0, 0); g.add(modeLab);
  g.add(at(lab('cache per token', 'r'), x0 - .15, 2.62));
  const modes = [[2, 'GQA · 2 K/V heads'], [1, 'MQA · 1 K/V head'], [8, 'MHA · 8 K/V heads'], [2, 'GQA · 2 K/V heads']];
  let from = 2, to = 2, mi = 0, tm = 0;
  return { group: g, picks, dir: [0, .2, 1], update(t, dt) {
    tm += dt; if (tm > 2.6) { tm = 0; mi = (mi + 1) % modes.length; from = to; to = modes[mi][0]; modeLab.element.innerHTML = `<span>${modes[mi][1]}</span>`; }
    const s = ease(tm / 1.2), groups = lerp(from, to, s);
    for (let i = 0; i < nQ; i++) {
      const gf = from, gt = to;
      const cx = gg => { const per = nQ / gg, k = Math.floor(i / per); return x0 + (k * per + (per - 1) / 2) * dq; };
      kv[i].position.x = lerp(cx(gf), cx(gt), s);
      kv[i].visible = i % (nQ / gt) === 0 || (s < 1 && i % (nQ / gf) === 0);
      const p = lines[i].geometry.attributes.position; p.setXYZ(0, x0 + i * dq, .75, 0); p.setXYZ(1, kv[i].position.x, 1.35, 0); p.needsUpdate = true;
    }
    const len = 3.6 * groups / 8; bar.scale.x = len; bar.position.x = x0 - .15 + len / 2;
  } };
}

/* ---------- MLA: compress then rebuild ---------- */
function mlaScene() {
  const g = new THREE.Group(), picks = [], plates = [], n = 16;
  for (let i = 0; i < n; i++) {
    const col = i % 2 ? MIX.mha.color : tint(MIX.mha.color, .4), y0 = .4 + i * .09;
    const refL = at(rbox(.7, .06, .5, col, .01), -1.5, y0); refL.material.transparent = true; refL.material.opacity = .24; g.add(refL);
    const refR = at(rbox(.7, .06, .5, col, .01), 1.5, y0); refR.material.transparent = true; refR.material.opacity = .18; g.add(refR);
    picks.push({ obj: refL, info: { t: 'Standard KV per head', b: 'Ordinary MHA stores separate key and value vectors for every head at every past token.' } });
    picks.push({ obj: refR, info: { t: 'Per-head K & V (rebuilt / absorbed)', b: 'Each head projects the shared latent into its own keys and values (or absorbs those projections into Q and O).' } });
    const p = at(rbox(.7, .06, .5, col, .01), -1.5, y0); g.add(p); plates.push(p);
  }
  const latent = at(rbox(.42, .42, .42, MIX.mla.color, .05), 0, 1.1); g.add(latent);
  const rope = at(rbox(.1, .42, .42, C.cache, .02), .32, 1.1); g.add(rope);
  picks.push({ obj: latent, info: { t: 'Latent c_KV', b: 'One small vector per token from which keys and values for every head are rebuilt. This is what MLA caches.' } });
  picks.push({ obj: rope, info: { t: 'RoPE key', b: 'A small separate key that carries position so the latent stays position-free.' } });
  g.add(at(lab('standard cache:<br>K and V for every head', ''), -1.5, 2.3)); g.add(at(lab('MLA caches<br>only this', ''), .1, 1.75));
  g.add(at(lab('rebuilt per head<br>when attending', ''), 1.5, 2.3));
  const ghost = plates.map((_, i) => { const q = at(rbox(.7, .06, .5, i % 2 ? MIX.mha.color : tint(MIX.mha.color, .4), .01), 1.5, .4 + i * .09); q.material.transparent = true; g.add(q); return q; });
  return { group: g, picks, dir: [0, .25, 1], bounds: [[-1.9, 0, -.3], [1.9, 2.0, .3]], update(t) {
    const c = ((t + 4.8) % 6) / 6;
    const a = ease(c / .35), b = ease((c - .48) / .35);
    plates.forEach((p, i) => { const y0 = .4 + i * .09; p.position.x = lerp(-1.5, 0, a); p.position.y = lerp(y0, 1.1, a); p.scale.setScalar(lerp(1, .18, a)); p.visible = a < .98; });
    latent.scale.setScalar(.78 + .22 * Math.sin(c * Math.PI * 2)); rope.scale.setScalar(latent.scale.x);
    ghost.forEach((p, i) => { const y0 = .4 + i * .09; p.position.x = lerp(0, 1.5, b); p.position.y = lerp(1.1, y0, b); p.scale.setScalar(lerp(.18, 1, b)); p.material.opacity = .85 * b; p.visible = b > .02; });
  } };
}

/* ---------- MoE: router and experts ---------- */
function moeScene(f) {
  const g = new THREE.Group(), picks = [], E = Math.min(f?.experts || 64, 256), k = Math.min(f?.active || 4, 12), cols = Math.ceil(Math.sqrt(E)), cw = 3.2 / cols;
  const router = at(new THREE.Mesh(new THREE.OctahedronGeometry(.22), mat(C.gate)), 0, 1.0); g.add(router);
  picks.push({ obj: router, info: { t: 'Router', b: `Scores all ${f?.experts || E} experts and keeps the top ${k} for this token.` } });
  const rows = Math.ceil(E / cols), cz = cw * .8;
  const tray = new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .78, .1, cz * .78), mat(C.white), E); g.add(tray);
  const pos = [];
  for (let e = 0; e < E; e++) { const x = -1.6 + (e % cols + .5) * cw, z = (Math.floor(e / cols) - (rows - 1) / 2) * cz; pos.push(V(x, 2.3, z)); dummy.scale.setScalar(1); dummy.position.copy(pos[e]); dummy.updateMatrix(); tray.setMatrixAt(e, dummy.matrix); tray.setColorAt(e, new THREE.Color(C.expert)); }
  picks.push({ obj: tray, info: { t: `${f?.experts || E} experts`, b: `Only ${k} run for each token; the rest of the weights stay idle.` } });
  let shared = null;
  if (f?.shared) { shared = at(rbox(.36, .36, .36, C.shared, .04), 2.2, 2.3); g.add(shared); picks.push({ obj: shared, info: { t: 'Shared expert', b: 'Runs for every token.' } }); g.add(at(lab('shared', 'r'), 2.45, 2.6)); }
  const sum = at(new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 14), mat(C.white)), 0, 3.4); g.add(sum);
  const tok = sphere(.09, C.token); g.add(tok);
  const parts = Array.from({ length: k + 1 }, () => { const s = sphere(.06, C.token); g.add(s); return s; });
  g.add(at(lab(`router · top-${k} of ${f?.experts || E}`, 'r'), .35, 1.0));
  let chosen = pickK(E, k), lastC = 0, litC = -1;
  return { group: g, picks, dir: [.15, .5, .85], update(t, dt, pulse) {
    const P = 2.4, off = t + 1.4, c = (off % P) / P, cyc = Math.floor(off / P);
    if (cyc !== lastC) { lastC = cyc; for (const e of chosen) tray.setColorAt(e, _colExpert); chosen = pickK(E, k); tray.instanceColor.needsUpdate = true; }
    tok.visible = c < .3; tok.position.set(0, lerp(-.2, 1.0, ease(c / .3)), 0);
    const s = ease((c - .3) / .3), u = ease((c - .7) / .25);
    parts.forEach((p, i) => {
      const dst = i < k ? pos[chosen[i]] : (shared ? shared.position : pos[chosen[0]]);
      p.visible = c >= .3;
      if (c < .7) _vTmp.copy(_v0).lerp(dst, s); else _vTmp.copy(dst).lerp(sum.position, u);
      p.position.copy(_vTmp);
    });
    if (c >= .55 && litC !== cyc) { litC = cyc; for (const e of chosen) tray.setColorAt(e, _colExpertOn); tray.instanceColor.needsUpdate = true; if (shared) pulse?.(shared.material, .5); }
  } };
}

/* ---------- MTP: drafting ahead ---------- */
function mtpScene() {
  const g = new THREE.Group(), picks = [];
  const words = ['The', 'cat', 'sat', 'on', 'the'];
  words.forEach((w, i) => { g.add(at(rbox(.7, .3, .3, 0xe7e9f2, .04), -1.5 + i * .9, .15)); g.add(at(lab(w, 'word'), -1.5 + i * .9, -.15, .3)); });
  const body = at(rbox(4.4, 1.4, .8, tint(MIX.mha.color, .6), .06), -.15, 1.25); g.add(body);
  picks.push({ obj: body, info: { t: 'Main model', b: 'The full stack of layers runs once per step.' } });
  const outs = [], mods = [];
  for (let k = 0; k < 3; k++) {
    const md = at(rbox(1.1, .32, .5, k ? C.mtp : 0xffffff, .04), 2.4, 1.0 + k * .55); g.add(md); mods.push(md);
    picks.push({ obj: md, info: k ? { t: `MTP module ${k}`, b: `Predicts token t+${k + 1} using the preceding token and hidden representation.` } : { t: 'Output head', b: 'Normal next-token prediction (t+1).' } });
    const o = at(rbox(.55, .3, .3, k ? C.cache : C.white, .04), 3.5, 1.0 + k * .55); g.add(o); outs.push(o);
  }
  const labels = ['mat', '.', 'It'].map((w, k) => at(lab(w, 'word'), 3.5, 1.0 + k * .55, .3));
  g.add(...labels);
  g.add(at(lab('drafts t+2, t+3 → checked next step', ''), 1.6, 2.85));
  let pulseC = -1;
  return { group: g, picks, dir: [.1, .2, 1], update(t, dt, pulse) {
    const off = t + 2.6, c = (off % 4) / 4, cyc = Math.floor(off / 4);
    outs.forEach((o, k) => { const on = c > .15 + k * .15; labels[k].visible = on; o.scale.setScalar(on ? 1 : .01); o.material.color.set(k === 0 ? C.white : (c > .75 ? (k === 1 ? 0x9fe0b8 : 0xf3b5a8) : C.cache)); });
    if (c >= .05 && c < .2 && pulseC !== cyc) { pulseC = cyc; pulse?.(body.material, .4); }
  } };
}

/* ---------- residual streams ---------- */
function residualScene(n = 4) {
  const g = new THREE.Group(), picks = [], H = 4.2, xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * .45 + .9);
  const single = at(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, H, 16), mat(0x9aa0b4, { transparent: true, opacity: .6 })), -1.6, H / 2); g.add(single);
  picks.push({ obj: single, info: { t: 'Standard residual', b: 'One stream: every block adds its output to the same vector.' } });
  xs.forEach(x => { const c = at(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, H, 12), mat(0x9aa0b4, { transparent: true, opacity: .6 })), x, H / 2); g.add(c); picks.push({ obj: c, info: { t: 'Residual stream', b: `${n} streams run in parallel; learned (constrained) matrices mix them at every block.` } }); });
  const blocks = [1, 2.2, 3.4].map(y => { const b = at(rbox(2.2, .14, .5, tint(MIX.mha.color, .55), .03), .9, y); g.add(b); const s = at(rbox(.6, .14, .5, tint(MIX.mha.color, .55), .03), -1.6, y); g.add(s); return y; });
  g.add(at(lab('1 stream', 'l'), -1.8, H + .25)); g.add(at(lab(`${n} streams + mixing`, 'r'), .4, H + .25));
  const P = 18, parts = Array.from({ length: P }, (_, i) => ({ s: sphere(.045, C.token), lane: i % n, off: i / P }));
  parts.forEach(p => g.add(p.s));
  const sp = Array.from({ length: 6 }, (_, i) => { const s = sphere(.045, C.token); g.add(s); return { s, off: i / 6 }; });
  return { group: g, picks, dir: [0, .15, 1], update(t) {
    for (const p of parts) {
      // each block moves a particle one stream over (bouncing at the edges): the mixing, drawn as lane changes
      const u = (t * .12 + p.off) % 1, y = u * H;
      let l = p.lane; for (const b of blocks) l += ease((y - (b - .3)) / .6);
      const per = 2 * (n - 1) || 1, r = l % per, f = r <= n - 1 ? r : per - r, i0 = Math.min(n - 1, Math.floor(f));
      p.s.position.set(lerp(xs[i0], xs[Math.min(n - 1, i0 + 1)], f - i0), y, 0);
    }
    for (const p of sp) { const u = (t * .12 + p.off) % 1; p.s.position.set(-1.6, u * H, 0); }
  } };
}

/* ---------- looped depth ---------- */
// Slabs stand for groups of layers. Only the looped range sits inside the cable; the layers before and after it are crossed once.
function loopScene(m) {
  const sp = loopSpan(m), N = m.nLayers, passes = sp.passes, g = new THREE.Group(), picks = [], slabs = [];
  const zones = [[0, sp.start, sp.start ? 2 : 0], [sp.start, sp.end, 4], [sp.end, N, sp.end < N ? 2 : 0]], span = [];
  let y = .4;
  zones.forEach(([a, b, k], z) => {
    const y0 = y;
    for (let i = 0; i < k; i++, y += .3) {
      const lo = a + Math.round(i * (b - a) / k) + 1, hi = a + Math.round((i + 1) * (b - a) / k);
      const s = at(rbox(1.6, .14, 1, tint(MIX.mha.color, z === 1 ? .38 : .64), .03), 0, y); g.add(s); slabs.push(s);
      picks.push({ obj: s, info: { t: lo === hi ? `Layer ${lo}` : `Layers ${lo}–${hi}`, b: z === 1 ? `Inside the loop: the same weights are applied on each of the ${passes} passes.`
        : `Outside the loop: applied once, ${z ? 'after the last pass' : 'before the first pass'}.` } });
    }
    span.push(k ? [y0, y - .3] : null); if (k) y += .16;
  });
  const Z = .62, loY = span[1][0] - .15, hiY = span[1][1] + .15, mid = (loY + hiY) / 2, yIn = .12, yOut = y + .25;
  // Closed cable: a straight riser in front of the looped slabs (points 0–2), then the return arc on the left. Every control
  // point is distinct (a repeated one twists the tube). The arc leaves and re-enters through the gaps between the groups.
  const RISE = 2, path = new THREE.CatmullRomCurve3([V(0, loY, Z), V(0, mid, Z), V(0, hiY, Z), V(-.5, hiY + (span[2] ? .03 : .4), .56), V(-1.15, hiY + (span[2] ? -.06 : .28), .42),
    V(-1.45, mid, .28), V(-1.15, loY + .08, .42), V(-.5, loY - .02, .56)], true), SEG = path.points.length;
  const wire = () => new THREE.MeshBasicMaterial({ color: 0x2f55e4, transparent: true, opacity: .5 });
  const cable = new THREE.Mesh(new THREE.TubeGeometry(path, 200, .015, 8, true), wire()); g.add(cable);
  picks.push({ obj: cable, info: { t: 'Back to the start of the loop', b: `After each pass the result returns to the first looped layer. It does this ${passes - 1} ${passes === 2 ? 'time' : 'times'}.` } });
  const straight = (a, b) => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(0, a, Z), V(0, b, Z)), 4, .015, 8), wire()));
  if (span[0]) straight(yIn, loY);
  straight(hiY, yOut);
  if (!sp.whole) {
    const gate = at(new THREE.Mesh(new THREE.TorusGeometry(.09, .025, 10, 32), mat(C.gate)), 0, loY, Z); gate.rotation.x = Math.PI / 2; g.add(gate);
    picks.push({ obj: gate, info: { t: 'Gate', b: 'A learned gate sets how much of the previous pass is let into the next one.' } });
  }
  const tok = sphere(.08, C.token); g.add(tok);
  const range = (a, b) => b - a > 1 ? `layers ${a + 1}–${b}` : `layer ${b}`;
  const cnt = lab('', 'r'); cnt.position.set(.95, mid, 0); g.add(cnt);
  if (span[0]) g.add(at(lab(`${range(0, sp.start)}<br>once`, 'r'), .95, (span[0][0] + span[0][1]) / 2));
  if (span[2]) g.add(at(lab(`${range(sp.end, N)}<br>once`, 'r'), .95, (span[2][0] + span[2][1]) / 2));
  // Timeline of one token: in through the first layers, round the loop, out through the last ones.
  const v = .9, up = (a, b) => ({ d: (b - a) / v, pos: u => V(0, lerp(a, b, u), Z), lit: true }), plan = [];
  plan.push({ ...up(span[0] ? yIn : loY - .3, loY), pass: 0 });
  for (let p = 0; p < passes; p++) {
    plan.push({ d: (hiY - loY) / v, pos: u => path.getPoint(u * RISE / SEG), lit: true, pass: p });
    if (p < passes - 1) plan.push({ d: 1, pos: u => path.getPoint((RISE + u * (SEG - RISE)) / SEG), pass: p });
  }
  plan.push({ ...up(hiY, yOut), pass: passes - 1 }, { d: .5, pos: () => V(0, yOut, Z), pass: passes - 1 });
  const total = plan.reduce((a, s) => a + s.d, 0);
  let shown = -1;
  return { group: g, picks, dir: [.35, .25, .9], update(t, dt, pulse) {
    let c = t % total, seg = plan[0];
    for (const s of plan) { seg = s; if (c < s.d) break; c -= s.d; }
    tok.position.copy(seg.pos(Math.min(1, c / seg.d)));
    if (seg.lit) { const s = slabs.find(s => Math.abs(s.position.y - tok.position.y) < .15); if (s) pulse?.(s.material, .35); }
    if (seg.pass !== shown) { shown = seg.pass; cnt.element.innerHTML = `<span>${range(sp.start, sp.end)}<br>pass ${shown + 1} of ${passes}</span>`; }
  } };
}

/* ---------- compressed memory / encoder-decoder ---------- */
function compressedScene() {
  const g = new THREE.Group(), picks = [], N = 32, dx = .16, x0 = -(N - 1) * dx / 2 - .6, toks = [];
  for (let i = 0; i < N; i++) {
    const local = i >= N - 4;
    if (!local) { const base = at(box(.12, .12, .12, 0xd8dce6), x0 + i * dx, .2); base.material.transparent = true; base.material.opacity = .32; g.add(base); picks.push({ obj: base, info: { t: `Past token ${i + 1}`, b: 'Older token folded into one of the four compressed memory blocks above.' } }); }
    const b = at(box(.12, .12, .12, local ? MIX.swa.color : 0xc9ced9), x0 + i * dx, .2); g.add(b); toks.push(b);
    picks.push({ obj: b, info: local ? { t: `Recent token ${i + 1} (local window)`, b: 'Kept uncompressed so the decoder preserves exact word-by-word local detail.' } : { t: `Past token ${i + 1}`, b: 'Grouped with adjacent tokens into a single compressed memory entry.' } });
  }
  const mem = []; for (let k = 0; k < 4; k++) { const mm = at(rbox(.36, .36, .36, MIX.mla.color, .05), x0 + (k * 8 + 3.5) * dx, 1.4); g.add(mm); mem.push(mm); picks.push({ obj: mm, info: { t: `Compressed memory entry ${k + 1}`, b: 'Summarises a block of past tokens; the decoder reads these entries instead of every raw past token.' } }); }
  const now = at(sphere(.12, C.token), x0 + N * dx + .5, 2.6); g.add(now);
  picks.push({ obj: now, info: { t: 'Current token (decoder)', b: 'Reads the compressed memory for the far past and the last 4 raw tokens for exact local detail.' } });
  const arcMeshes = [];
  const arcTo = (p, col) => { const a = now.position.clone(); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, V((a.x + p.x) / 2, Math.max(a.y, p.y) + .6, .5), p), 20, .016, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9 })); g.add(m); arcMeshes.push(m); };
  mem.forEach(mm => arcTo(mm.position, MIX.mla.color));
  for (let i = N - 4; i < N; i++) arcTo(toks[i].position, MIX.swa.color);
  g.add(at(lab('encoder compresses blocks → memory', ''), x0 + 13.5 * dx, .8));
  g.add(at(lab('local window', ''), x0 + (N - 2.5) * dx, -.12));
  return { group: g, picks, dir: [.1, .3, 1], update(t) {
    const c = ((t + 2.8) % 5) / 5, s = ease(c / .4), read = ease((c - .35) / .2);
    toks.forEach((b, i) => { if (i >= N - 4) return; const k = Math.floor(i / 8), m0 = mem[k].position; b.position.set(lerp(x0 + i * dx, m0.x, s), lerp(.2, m0.y, s), 0); b.scale.setScalar(lerp(1, .2, s)); });
    mem.forEach(mm => mm.scale.setScalar(.55 + .45 * s));
    arcMeshes.forEach(m => { m.material.opacity = .22 + .78 * read; });
  } };
}

export function chapterScene(id, data) {
  const by = data.byId;
  const pickModel = (...ids) => ids.map(i => by[i]).find(Boolean) || data.models[0];
  const example = { words: ['The', 'cat', 'sat', 'on', 'the', 'mat', 'and', 'slept'], start: 5, maxLayers: 8 };
  switch (id) {
    case 'self-attention': return buildField(pickModel('gpt2-xl', 'transformer'), { words: ['The', 'cat', 'slept', 'on', 'the', 'warm', 'mat', '.'], start: 2, maxLayers: 8, maskExample: 'full', dir: [.45, .3, .85] });
    case 'position': return position();
    case 'kv-sharing': return kvShare();
    case 'mla': return mlaScene();
    case 'sliding-window': return buildField(pickModel('mistral-7b', 'gemma3-27b'), { ...example, maskExample: 'window', windowVis: 4 });
    case 'moe': return moeScene(pickModel('deepseek-v3', 'mixtral').arch.ffn.moe);
    case 'linear-hybrid': return buildField(pickModel('qwen3-next', 'kimi-linear', 'jamba'), { maxLayers: 16, noExperts: true });
    case 'mtp': return mtpScene();
    case 'sparse-attention': return buildField(pickModel('deepseek-v3.2', 'glm-5.2'), { ...example, maskExample: 'sparse', noExperts: true });
    case 'residual-stream': return residualScene(pickModel('deepseek-v4').arch.residualStreams || 4);
    case 'looped': return loopScene(pickModel('inkling2-mini', 'glm-5.4', 'ouro'));
    case 'compressed-memory': return compressedScene();
    default: return buildField(data.models[0], { maxLayers: 8 });
  }
}
