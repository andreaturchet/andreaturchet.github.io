// View C — the model at work: columns are tokens, rows are layers. The newest token climbs the layers;
// arcs show what it reads from the past, gold boxes are the KV cache (to scale), green cubes are fixed states.
import { THREE, dummy, mat, sh, at, lab, tint, pickK } from './kit3.js';
import { MIX, COLORS as C, kvBytes, kvLen, exampleKeys } from '../data.js';

const WORDS = ['The', 'cat', 'sat', 'on', 'the', 'mat', 'because', 'it', 'was', 'tired', '.', 'It'];
const COL_IDLE = new THREE.Color(0xe7e8ee), COL_CACHE = new THREE.Color(C.cache), COL_EXPERT = new THREE.Color(C.expert), COL_EXPERT_ON = new THREE.Color(C.expertOn), COL_STATE = new THREE.Color(C.state), _colTmp = new THREE.Color();

export function buildField(m, o = {}) {
  const g = new THREE.Group(), picks = [];
  let layers = m.L;
  if (o.maxLayers && layers.length > o.maxLayers) layers = layers.slice(0, o.maxLayers);
  const words = o.words || WORDS, T = words.length, L = layers.length;
  const sx = .62, sy = Math.min(.3, 6.4 / L), x0 = -(T - 1) * sx / 2, Y = l => .3 + l * sy;
  const famOf = l => MIX[l.type]?.fam;
  const cells = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(.4, sy * .72, .28), mat(C.white), T * L));
  const cache = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(C.white), T * L);
  for (let j = 0; j < T; j++) for (let l = 0; l < L; l++) {
    dummy.position.set(x0 + j * sx, Y(l), 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    cells.setMatrixAt(j * L + l, dummy.matrix); cells.setColorAt(j * L + l, COL_IDLE); cache.setColorAt(j * L + l, COL_CACHE);
  }
  g.add(cells); g.add(cache);
  picks.push({ obj: cells, info: { t: 'Hidden states', b: 'One cube per token per layer. The newest token (orange word) climbs the layers; the earlier tokens are already computed.' } });
  picks.push({ obj: cache, info: { t: 'KV cache', b: `What each past token leaves behind for later tokens to read. Each rod represents the main KV payload for this token or completed block.` } });
  const hasState = layers.some(l => famOf(l) === 'linear');
  const state = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, sy * .75, .16), mat(C.state), L);
  g.add(state); if (hasState) picks.push({ obj: state, info: { t: 'Fixed-size state', b: 'Linear-attention / SSM layers carry one state forward instead of keeping every token: no arcs, no cache.' } });
  const wordLabs = o.noLabels ? [] : words.map((w, j) => { const ob = at(lab(w, 'word'), x0 + j * sx, .06, .3); g.add(ob); return ob; });
  const arcGroup = new THREE.Group(); g.add(arcGroup);
  let exp = null, E = 0;
  const f = m.arch.ffn.moe;
  if (f && !o.noExperts && layers.some(l => l.ffn === 'moe' || l.shortcut === 'start')) {
    E = f.experts + (f.identity || 0); const cols = Math.ceil(Math.sqrt(E * 2)), rows = Math.ceil(E / cols), cw = Math.min(.07, 1.6 / cols);
    exp = new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .8, .05, cw * .8), mat(C.white), E);
    for (let e = 0; e < E; e++) { dummy.position.set((e % cols) * cw, 0, (Math.floor(e / cols) - rows / 2) * cw); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); exp.setMatrixAt(e, dummy.matrix); exp.setColorAt(e, e >= f.experts ? COL_STATE : COL_EXPERT); }
    g.add(exp);
    picks.push({ obj: exp, info: { t: 'Experts in the current layer', b: `${E} experts; the lit ${f.active} are the example choices for the orange token in this layer.` } });
    if (!o.noLabels) { exp.userData.lab = lab(`${f.active} of ${E} experts`, ''); g.add(exp.userData.lab); }
  }
  // The expert tray rides next to the layer being computed; its label sits above it.
  const placeExp = l => { if (!exp) return; const xr = x0 + T * sx + .35; exp.position.set(xr, Y(l), 0); exp.userData.lab?.position.set(xr + .8, Y(l) + .32, 0); };
  placeExp(0);
  // Scale real multi-thousand-token windows / top-k budgets onto this 12-token strip so local vs global vs sparse patterns are visibly distinct.
  const visibleWindow = l => {
    if (o.windowVis) return o.windowVis;
    const raw = l.mixer.window || l.mixer.swa;
    return raw ? Math.min(raw, 4) : Infinity;
  };
  let cur = o.start ?? 3, t0 = null, lastL = -1;
  const dur = .045 * L + 1.0;
  function cacheSlot(j, l, count) {
    const ly = layers[l], kv = kvBytes(ly.mixer, ly.type), win = visibleWindow(ly);
    const group = ly.mixer.compress || 1, len = kvLen(kv * group) * .4;
    const known = ly.type !== 'swa' || ly.mixer.window || o.windowVis;
    const inChunk = ly.type !== 'chunk' || Math.floor(j / win) === Math.floor((count - 1) / win);
    const on = inChunk && known && kv > 0 && j < count && (j + 1) % group === 0 && (group > 1 || j >= count - win);
    dummy.position.set(x0 + j * sx, Y(l), -.17 - len / 2);
    dummy.scale.set(on ? .3 : 1e-4, on ? sy * .5 : 1e-4, on ? len : 1e-4);
    dummy.updateMatrix();
    cache.setMatrixAt(j * L + l, dummy.matrix);
  }
  function layoutCache() {
    for (let j = 0; j < T; j++) for (let l = 0; l < L; l++) {
      const ly = layers[l];
      cacheSlot(j, l, cur);
      cells.setColorAt(j * L + l, j < cur ? tint(MIX[ly.type]?.color ?? 0x4361ee, .62) : COL_IDLE);
    }
    cache.instanceMatrix.needsUpdate = true; cells.instanceColor.needsUpdate = true; cache.computeBoundingSphere();
    for (let l = 0; l < L; l++) { const on = famOf(layers[l]) === 'linear'; dummy.position.set(x0 + cur * sx + .34, Y(l), 0); dummy.scale.setScalar(on ? 1 : 1e-4); dummy.updateMatrix(); state.setMatrixAt(l, dummy.matrix); }
    state.instanceMatrix.needsUpdate = true; state.computeBoundingSphere();
    wordLabs.forEach((ob, j) => { ob.element.className = 'lab3 word' + (j > cur ? ' future' : '') + (j === cur ? ' now' : ''); });
  }
  function drawArcs(l) {
    for (const c of [...arcGroup.children]) { c.geometry.dispose(); c.material.dispose(); arcGroup.remove(c); }
    const ly = layers[l], fam = famOf(ly); if (fam === 'linear') return;
    let targets = [...Array(cur).keys()];
    if (ly.type === 'swa' && !ly.mixer.window && !o.windowVis) return; // Unpublished band width.
    const win = visibleWindow(ly);
    targets = targets.filter(j => ly.type === 'chunk' ? Math.floor(j / win) === Math.floor(cur / win) : cur - j < win);
    if (o.maskExample) targets = exampleKeys(cur, o.maskExample).filter(j => j < cur);
    else if (fam === 'sparse') { const k = o.topkVis ?? (ly.mixer.topk ? 3 : cur);
      targets = pickK(targets.length, k).map(i => targets[i]); }
    const xa = x0 + cur * sx, y = Y(l);
    function connect(j, color, z) {
      const xb = x0 + j * sx, h = .16 + .045 * (cur - j);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(xa, y, 0), new THREE.Vector3((xa + xb) / 2, y + 2 * h, z), new THREE.Vector3(xb, y, -.2));
      arcGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .022, 6), new THREE.MeshBasicMaterial({ color })));
    }
    for (const j of targets) connect(j, ly.type === 'csa' ? MIX.mha.color : MIX[ly.type].color, .9);
    if (ly.type === 'csa' && ly.mixer.compress > 1) {
      const completed = Array.from({ length: Math.floor((cur + 1) / ly.mixer.compress) }, (_, i) => (i + 1) * ly.mixer.compress - 1);
      const budget = ly.mixer.topk || completed.length;
      const selected = completed.length > budget ? pickK(completed.length, budget).map(i => completed[i]) : completed;
      for (const j of selected) connect(j, C.cache, -.9);
    }
  }
  function nextToken() {
    cur = cur + 1 >= T ? (o.start ?? 3) : cur + 1;
    lastL = -1;
    layoutCache();
  }
  layoutCache();
  return {
    step(t, pulse) {
      if (lastL === L - 1) nextToken();
      t0 = t - (lastL + 1.5) * dur / L;
      this.update(t, 0, pulse);
    },
    group: g, picks, dir: o.dir || [.5, .34, .8], pad: o.pad,
    update(t, dt, pulse) {
      if (t0 === null) t0 = t;
      let p = (t - t0) / dur;
      if (p >= 1.15) { nextToken(); t0 = t; p = 0; }
      const l = Math.min(L - 1, Math.floor(p * L));
      if (l !== lastL) {
        for (let row = lastL + 1; row <= l; row++) {
          cacheSlot(cur, row, cur + 1);
          const expired = cur - visibleWindow(layers[row]);
          if (expired >= 0) cacheSlot(expired, row, cur + 1);
        }
        cache.instanceMatrix.needsUpdate = true;
        lastL = l;
        o.onStep?.(cur, words[cur], layers[l]);
        for (let q = 0; q < L; q++) cells.setColorAt(cur * L + q, q <= l ? _colTmp.setHex(MIX[layers[q].type]?.color ?? 0x4361ee) : COL_IDLE);
        cells.instanceColor.needsUpdate = true; drawArcs(l);
        if (exp) {
          placeExp(l);
          const on = layers[l].ffn === 'moe' || layers[l].shortcut === 'start'; exp.visible = on; if (exp.userData.lab) exp.userData.lab.visible = on;
          if (on) { const s = new Set(pickK(E, f.active)); for (let e = 0; e < E; e++) exp.setColorAt(e, s.has(e) ? COL_EXPERT_ON : e >= f.experts ? COL_STATE : COL_EXPERT); exp.instanceColor.needsUpdate = true; }
        }
        if (famOf(layers[l]) === 'linear') pulse?.(state.material, .5);
      }
    },
  };
}
