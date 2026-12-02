// View B — one block, exploded: residual stream on the left, the sub-layers opened up on the right,
// and a clickable mini-stack of all layers to pick which block to open.
import { THREE, dummy, mat, sh, rbox, box, at, lab, line, tint, pickK, disposeTree } from './kit3.js';
import { MIX, COLORS as C, kvBytes, fmtBytes, fmtInt, actName, denseWidth, multiStream, normName, normPlace, csa2Mode } from '../data.js';
import { blockPath } from './paths.js';
import { mixerInfo, ffnInfo } from './info.js';

const _v = new THREE.Vector3(), _colExp = new THREE.Color(C.expert), _colExpOn = new THREE.Color(C.expertOn), _colState = new THREE.Color(C.state);

export function buildAnatomy(m, o = {}) {
  const g = new THREE.Group(), mini = new THREE.Group(), inner = new THREE.Group();
  g.add(mini); g.add(inner);
  let miniPicks = [], innerPicks = [], allPicks = [], flows = [], pIm = null;
  const syncPicks = () => { allPicks = mini.visible ? [...miniPicks, ...innerPicks] : innerPicks; };
  let cur = o.layer ?? Math.max(0, m.L.findIndex(l => l.ffn === 'moe'));
  if (cur < 0) cur = 0;
  const MX = -3.7, mstep = Math.min(.16, 7.0 / m.nLayers), mh = mstep * m.nLayers;
  const marker = new THREE.Mesh(new THREE.ConeGeometry(.08, .2, 16), mat(C.token)); marker.rotation.z = -Math.PI / 2; mini.add(marker);
  const shortcuts = m.arch.ffn.moe?.placement === 'shortcut';
  m.L.forEach((l, i) => {
    if (l.shortcut === 'merge') return;
    const s = at(rbox(.8, mstep * (shortcuts ? 1.65 : .72), .5, MIX[l.type]?.color ?? 0x4361ee, .01), MX, .25 + i * mstep); mini.add(s);
    if (l.ffn === 'moe') { const cap = at(box(.72, mstep * .18, .45, 0), MX, .25 + i * mstep + mstep * .38); cap.material.color.set(tint(C.expertOn, .45)); mini.add(cap); }
    miniPicks.push({ obj: s, info: { t: shortcuts ? `Shortcut layer ${i / 2 + 1}` : `Block ${i + 1} · ${l.mixer.label || MIX[l.type]?.name || l.type}`, b: 'Click to open this block.' }, click: () => select(i) });
  });
  mini.add(at(lab(`${shortcuts ? m.nLayers / 2 : m.nLayers} ${shortcuts ? 'shortcut layers' : 'blocks'}`, 'l'), MX - .45, .25 + mh + .2));

  const clear = () => { for (const c of [...inner.children]) { disposeTree(c); inner.remove(c); } innerPicks = []; flows = []; pIm = null; };
  function select(i) {
    cur = i; clear(); block(i); syncPicks(); marker.position.set(MX + .62, .25 + i * mstep, 0); view.layer = i; o.onLayer?.(i);
    if (view.stage) {
      view.update(view.stage.t);
      if (!view.stage.userMoved) view.stage.fit();
      view.stage.invalidate();
    }
  }

  function block(i) {
    const l = m.L[i], t = l.type, mx = l.mixer, fam = MIX[t]?.fam, moe = l.ffn === 'moe';
    if (shortcuts || (m.arch.encoder && m.arch.encoder.cross !== false)) {
      const pts = blockPath(inner, innerPicks, shortcuts, m);
      const curveP = p => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)), false, 'centripetal');
      flows = pts.map(p => ({ c: curveP(p.pts), n: p.n, s: p.s }));
      const totalN = flows.reduce((s, f) => s + f.n, 0);
      if (totalN) {
        pIm = new THREE.InstancedMesh(new THREE.SphereGeometry(.038, 10, 8), mat(C.token, { emissive: C.token, emissiveIntensity: .5 }), totalN);
        pIm.frustumCulled = false; inner.add(pIm);
      }
      return;
    }
    const SX = -1.7, add = x => { inner.add(x); return x; }, pick = (obj, title, b) => innerPicks.push({ obj, info: { t: title, b } });
    const col = MIX[t]?.color ?? 0x4361ee;
    const tubeM = add(at(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 7.1, 16), mat(0x9aa0b4, { transparent: true, opacity: .55 })), SX, 3.7));
    const residual = m.arch.residual, streams = m.arch.residualStreams || 1;
    const residualInfo = residual === 'attnres' ? 'Each layer reads an attention-weighted combination of the embedding, completed groups and the available partial sum of its current group.' :
      m.arch.residualNote ? m.arch.residualNote : l.ffn === 'none' ? 'The mixer adds its update to the running vector.' : 'The mixer and feed-forward branches each add an update to the running vector.';
    pick(tubeM, 'Residual stream', residualInfo);
    if (multiStream(m.arch)) for (let s = 1; s < (m.arch.residualStreams || 4); s++) add(at(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 7.1, 12), mat(0x9aa0b4, { transparent: true, opacity: .35 })), SX - s * .14, 3.7));
    add(at(lab(residual === 'attnres' ? 'within-group sum' : `${streams > 1 ? streams + ' streams' : 'stream'} · d = ${fmtInt(m.arch.d)}`, ''), SX, -.18));
    add(at(rbox(.9, .08, .4, C.embed, .02), SX, .2)); add(at(rbox(.9, .08, .4, C.embed, .02), SX, 7.25));
    add(at(lab(i + 1 < m.nLayers ? `to layer ${l.sourceEnd + 1}` : 'to output layer', 'l'), SX - .15, 7.3));
    const addNode = y => {
      const node = add(at(new THREE.Mesh(new THREE.SphereGeometry(.12, 24, 16), mat(C.white)), SX, y));
      if (multiStream(m.arch)) {
        const write = add(at(rbox((streams - 1) * .14 + .14, .09, .14, C.proj), SX - (streams - 1) * .07, y));
        pick(write, residual === 'gated' ? 'Gated write to each branch' : residual === 'ihc' ? 'Identity carry and learned write' : 'Mix streams and write the update', residualInfo);
      } else {
        const ringCol = residual === 'learned blend' ? C.gate : (residual === 'geodesic' || residual === 'ngpt') ? MIX.mha.color : 0x55555f;
        add(at(new THREE.Mesh(new THREE.TorusGeometry(.13, .022, 8, 32), mat(ringCol)), SX, y));
      }
      if (y === 3.6) {
        if (residual === 'learned blend') add(at(lab(m.arch.residualFP32 ? 'learned blend<br>FP32' : 'learned blend', 'l'), SX - .18, y));
        else if (residual === 'geodesic') add(at(lab('GeoNorm', 'l'), SX - .18, y));
        else if (residual === 'ngpt') add(at(lab('nGPT step', 'l'), SX - .18, y));
        else if (residual === 'scaled') add(at(lab('scaled residual', 'l'), SX - .18, y));
      }
      pick(node, residual === 'attnres' ? 'Accumulate within the group' : streams > 1 ? 'Update the residual streams' : residual === 'learned blend' ? 'Learned residual blend' : m.arch.residualLabel || 'Residual add', residualInfo);
    };
    const span = 3.2, x0 = -.4, cx = x0 + span / 2;
    // Normalisation discs go where this model puts them: on the branch input (pre), on the branch output
    // before the add (reordered), on both (sandwich), or on the stream after the add (post).
    const nm = normName(m.arch), place = normPlace(m.arch);
    const disc = (x, y, r, text, side = 'r') => { const n = add(at(new THREE.Mesh(new THREE.CylinderGeometry(r, r, .05, 40), mat(C.white)), x, y)); pick(n, nm, text); add(at(lab(nm, side), x + (side === 'r' ? r + .13 : -r - .13), y)); };
    const norms = (yIn, yOut, yStream) => {
      if (residual === 'gated' || residual === 'attnres') {
        const reader = add(at(rbox(.66, .09, .34, C.gate), SX, yIn - .18));
        const name = residual === 'gated' ? 'Normalised gated read' : 'Depth attention';
        pick(reader, name, residualInfo);
        add(at(lab(name, 'l'), SX - .38, yIn - .18));
      }
      if (place === 'pre' || place === 'sandwich') disc(cx, yIn, .42, 'Normalises the vector before the sub-layer.');
      if (place === 'reordered' || place === 'sandwich') disc(cx, yOut, .42, residual === 'learned blend' ? 'Normalises the branch output before the learned gate blends it with the incoming stream.' : 'Normalises the sub-layer output before it is added back to the stream.');
      if (place === 'post') disc(SX, yStream, .24, 'Post-norm: normalises the stream itself, right after the sub-layer output is added.', 'l');
    };
    norms(1.0, 3.44, 3.9);
    // ---- token mixer
    const MI = mixerInfo(m, l);
    if (mx.steps) {
      mx.steps.forEach((label, index) => {
        const y = 1.55 + index * .57;
        const slab = add(at(rbox(span * .7, .17, .45, col, .03), cx, y));
        pick(slab, label, MI.b);
        add(at(lab(label, 'r'), cx + span * .36, y));
        if (index) add(line([[cx, y - .49, 0], [cx, y - .09, 0]], col));
      });
    } else if (fam === 'linear') {
      const nS = mx.vHeads || mx.heads || 1, dS = span / nS, cells = 4, im = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(dS * .8 / cells * .85, .09, .06), mat(col), nS * cells * cells));
      let k = 0; for (let s = 0; s < nS; s++) for (let a2 = 0; a2 < cells; a2++) for (let b = 0; b < cells; b++) { dummy.scale.setScalar(1); dummy.position.set(x0 + s * dS + dS * .1 + (a2 + .5) * dS * .8 / cells, 2.25 + b * .11, 0); dummy.updateMatrix(); im.setMatrixAt(k++, dummy.matrix); }
      add(im); pick(im, MI.t, MI.b);
      const qk = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(dS * .7, .36, .3), mat(tint(col, .55)), nS));
      for (let s = 0; s < nS; s++) { dummy.scale.setScalar(1); dummy.position.set(x0 + (s + .5) * dS, 1.6, 0); dummy.updateMatrix(); qk.setMatrixAt(s, dummy.matrix); }
      add(qk); pick(qk, 'Input projections', MI.b);
      add(at(lab(t === 'mlstm' ? `memory per head · ${mx.qkHeadDim} × ${mx.headDim}` : `${MIX[t].short} · fixed-size state`, 'r'), x0 + span + .15, 2.4));
    } else {
      const nQ = mx.heads, dq = span / nQ;
      const qIm = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(dq * .7, .46, .3), mat(tint(col, .55)), nQ));
      for (let h = 0; h < nQ; h++) { dummy.scale.setScalar(1); dummy.position.set(x0 + (h + .5) * dq, 1.75, 0); dummy.updateMatrix(); qIm.setMatrixAt(h, dummy.matrix); }
      add(qIm); pick(qIm, `Query heads · ${mx.heads || '?'}`, mx.qkNorm === 'full-projection' ? 'RMSNorm acts on the whole query projection before it is split into heads. The key projection is normalised the same way.' : 'Each head has its own query for the allowed positions.');
      add(at(lab(`Q · ${mx.heads || '?'} heads`, 'r'), x0 + span + .15, 1.75));
      if (t === 'csa') {
        const n = Math.min(8, 128 / mx.compress);
        const mode = mx.encoderKV && csa2Mode(mx, i + 1);
        const kvLabel = mode ? 'Shared global KV' : `Compressed KV · 1 entry per ${mx.compress} tokens`;
        for (let k = 0; k < n; k++) { const b = add(at(rbox(span / 14, .2, .3, col, .02), x0 + (k + .5) * span / 12, 2.65)); if (!k) pick(b, kvLabel, MI.b); else innerPicks.push({ obj: b, info: innerPicks.at(-1).info }); }
        if (mode === 'Full') {
          const encSrc = add(at(rbox(.72, .22, .34, MIX.enc.color, .03), x0 + span + .62, 2.65));
          pick(encSrc, 'Final encoder states', MI.b);
          add(line([[x0 + span + .26, 2.65, 0], [x0 + (n - .5) * span / 12 + .14, 2.65, 0]], MIX.enc.color));
          add(at(lab('encoder states → shared KV', 'r'), x0 + span + 1.05, 2.65));
        } else add(at(lab(mode ? 'shared global KV' : `1 entry per ${mx.compress} tokens → cached`, 'r'), x0 + span + .15, 2.65));
        if (mx.topk) {
          const label = `${mode === 'Reuse' ? 'reuse' : 'indexer'} · top-${fmtInt(mx.topk)}`;
          if (mode !== 'Reuse') {
            const indexer = add(at(new THREE.Mesh(new THREE.OctahedronGeometry(.14), mat(MIX.dsa.color)), x0 - .25, 2.2));
            pick(indexer, label, MI.b);
          }
          add(at(lab(label, 'l'), x0 - .45, 2.2));
        }
      } else if (t === 'mla' || t === 'dsa') {
        const lat = add(at(rbox(.42, .2, .32, col, .03), cx - .12, 2.65)); pick(lat, `Latent KV · ${mx.latent} dims`, MI.b);
        if (mx.ropeDim) { const rp = add(at(rbox(.1, .2, .32, C.cache, .02), cx + .2, 2.65)); pick(rp, `RoPE key · ${mx.ropeDim} dims`, 'Carries position separately, so the latent can stay position-free.'); }
        const stepH = Math.max(1, Math.ceil(nQ / 32));
        for (let h = 0; h < nQ; h += stepH) add(line([[cx - .12, 2.55, 0], [x0 + (h + .5) * dq, 1.98, 0]], col, { opacity: .38 }));
        add(at(lab(mx.ropeDim ? `latent ${mx.latent} + RoPE ${mx.ropeDim} → cached` : `latent ${mx.latent} → cached (NoPE)`, 'r'), cx + .4, 2.65));
        if (t === 'dsa') {
          const ix = add(at(new THREE.Mesh(new THREE.OctahedronGeometry(.15), mat(MIX.dsa.color)), x0 - .25, 2.2));
          const ixLab = mx.reuseIndex ? 'reused top-k index' : `indexer · top-${fmtInt(mx.topk)}`;
          pick(ix, mx.reuseIndex ? 'Reused top-k index' : `Lightning indexer · top-${fmtInt(mx.topk)}`, MI.b);
          add(at(lab(ixLab, 'l'), x0 - .46, 2.2));
        }
      } else {
        const kvh = Math.min(mx.kvHeads ?? mx.heads ?? 1, nQ), grp = nQ / kvh;
        for (let k = 0; k < kvh; k++) { const b = add(at(rbox(dq * .7, .42, .3, col, .02), x0 + (k + .5) * grp * dq, 2.6)); if (k === 0) pick(b, `Keys & values · ${mx.kvHeads ?? mx.heads} heads`, MI.b); else innerPicks.push({ obj: b, info: innerPicks.at(-1).info }); }
        if (grp > 1) for (let h = 0; h < nQ; h++) {
          const kvX = x0 + (Math.floor(h / grp) + .5) * grp * dq;
          add(line([[kvX, 2.38, 0], [x0 + (h + .5) * dq, 1.99, 0]], col, { opacity: .4 }));
        }
        add(at(lab(`${mx.sharedKVProjection ? 'shared projection → K/V' : 'K/V'} · ${mx.kvHeads ?? mx.heads} heads → cached${mx.window ? ` (last ${fmtInt(mx.window)})` : ''}`, 'r'), x0 + span + .15, 2.6));
        if (mx.sink) { const s = add(at(new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), mat(C.gate)), x0 - .25, 2.6)); pick(s, 'Attention sink', 'A learned extra logit per head that can absorb attention mass.'); }
        if (t === 'sparse') { const ix = add(at(new THREE.Mesh(new THREE.OctahedronGeometry(.15), mat(MIX.dsa.color)), x0 - .25, 2.2)); pick(ix, `Indexer · top-${fmtInt(mx.topk || 2048)}`, MI.b); add(at(lab(`indexer · top-${fmtInt(mx.topk || 2048)}`, 'l'), x0 - .46, 2.2)); }
      }
    }
    if (mx.gate || t === 'gated') { const gt = add(at(rbox(span, .06, .36, C.gate, .02), cx, 3.02)); pick(gt, 'Output gate', 'A sigmoid gate computed from the input scales each head’s output.'); }
    const op = add(at(rbox(span, .08, .42, C.proj, .02), cx, 3.25)); pick(op, 'Output projection', 'Projects the mixer output back to the model width.');
    addNode(3.6);
    // ---- feed-forward
    if (l.ffn === 'none') {
      const curve0 = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
      flows = [{ c: curve0([[SX, .25, 0], [SX, 7.2, 0]]), n: 22, s: .05 }, { c: curve0([[SX, .85, 0], [cx, 1.0, .25], [cx, 1.75, .25], [cx, 2.6, .25], [cx, 3.25, .25], [SX, 3.6, 0]]), n: 24, s: .09 }];
      add(at(lab('no separate feed-forward: the block is the mixer', 'r'), cx - 1, 4.4));
      pIm = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 10, 8), mat(C.token, { emissive: C.token, emissiveIntensity: .5 }), 46); pIm.frustumCulled = false; add(pIm);
      return;
    }
    let fTop;
    const FI = ffnInfo(m, l);
    if (!moe) {
      const f = m.arch.ffn.dense || {}, h = denseWidth(m, i) || m.arch.d * 4, ratio = h / m.arch.d, wide = Math.min(span * 1.15, .8 * ratio), act = (f.act || m.arch.act || 'gelu').toLowerCase();
      if (!act.includes('glu')) { const up = add(at(rbox(wide, .1, .5, C.ffn, .02), cx, 4.75)); pick(up, `Up-projection · ${fmtInt(m.arch.d)} → ${fmtInt(h)}`, FI.b); add(at(lab(`up ${fmtInt(m.arch.d)}→${fmtInt(h)} · ${actName(act)}`, 'r'), cx + wide / 2 + .15, 4.75)); }
      else { const a1 = add(at(rbox(wide * .48, .1, .5, C.ffn, .02), cx - wide * .26, 4.75)), b1 = add(at(rbox(wide * .48, .1, .5, 0xcfc6b2, .02), cx + wide * .26, 4.75)); pick(a1, `Gate projection (${actName(act)})`, FI.b); pick(b1, `Up projection (${actName(act)})`, FI.b); add(at(lab(`gate ⊙ up · ${fmtInt(m.arch.d)}→${fmtInt(h)}`, 'r'), cx + wide / 2 + .15, 4.75)); }
      const dn = add(at(rbox(.8, .1, .5, C.ffn, .02), cx, 5.55)); pick(dn, `Down-projection · ${fmtInt(h)} → ${fmtInt(m.arch.d)}`, FI.b);
      add(line([[cx - wide / 2, 4.8, 0], [cx - .4, 5.5, 0]])); add(line([[cx + wide / 2, 4.8, 0], [cx + .4, 5.5, 0]]));
      fTop = 5.55;
    } else {
      const f = m.arch.ffn.moe, E = f.experts + (f.identity || 0), k = f.active, cols = Math.ceil(Math.sqrt(E * 2.2)), rows = Math.ceil(E / cols), gw = span, gd = 1.45, cw = gw / cols, cd = gd / rows;
      const rt = add(at(new THREE.Mesh(new THREE.OctahedronGeometry(.16), mat(C.gate)), cx, 4.46)); const hashed = i < (f.hashLayers || 0);
      const rKind = hashed ? 'Hash router' : f.router === 'sigmoid' ? 'Sigmoid router' : 'Router';
      const rDesc = hashed ? 'The token ID selects a fixed set of experts in this block.' :
        f.router === 'sigmoid' ? `Scores all ${fmtInt(E)} experts with sigmoid activations and keeps the top ${k}.${f.routerBias ? ' A balancing bias shifts selection without changing expert weights.' : ''}${f.routedScale ? ` Expert weights are scaled by ${f.routedScale}.` : ''}` :
        `Selects ${k} of ${fmtInt(E)} routed experts for this token.`;
      pick(rt, rKind, rDesc);
      add(at(lab(`${hashed ? 'hash' : f.router === 'sigmoid' ? 'sigmoid router' : 'router'} · ${k} of ${fmtInt(E)}`, 'r'), cx + .3, 4.46));
      if (f.latent) {
        const lb = add(at(rbox(1.1, .07, .38, C.cache, .02), cx, 4.78));
        pick(lb, `Latent bottleneck · ${fmtInt(f.latent)} dims`, `Projects token vectors from ${fmtInt(m.arch.d)} down to ${fmtInt(f.latent)} before routed experts and back up afterwards, cutting expert weight loads and all-to-all traffic.`);
        add(at(lab(`↓ latent ${fmtInt(f.latent)}`, 'l'), cx - .62, 4.78));
      }
      const im = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .75, .1, cd * .75), mat(C.white), E)), on = new Set(pickK(E, k));
      const normIm = f.expertNorm ? new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .75, .028, cd * .75), mat(C.embed), E) : null;
      for (let e = 0; e < E; e++) {
        const px = x0 + (e % cols + .5) * cw, pz = -gd / 2 + (Math.floor(e / cols) + .5) * cd;
        dummy.scale.setScalar(1); dummy.position.set(px, 5.12, pz); dummy.updateMatrix();
        im.setMatrixAt(e, dummy.matrix);
        im.setColorAt(e, on.has(e) ? _colExpOn : e >= f.experts ? _colState : _colExp);
        if (normIm) { dummy.position.set(px, 5.184, pz); dummy.updateMatrix(); normIm.setMatrixAt(e, dummy.matrix); }
        if (on.has(e)) add(line([[cx, f.latent ? 4.78 : 4.42, 0], [px, 5.1, pz]], C.expertOn, { opacity: .7 }));
      }
      add(im); pick(im, `${fmtInt(E)} experts`, FI.b);
      if (normIm) { add(normIm); pick(normIm, 'Per-expert RMSNorm', 'Every expert’s output passes through its own RMSNorm before recombination.'); }
      add(at(lab(`${fmtInt(E)} experts · ${k} active${f.expertNorm ? ' · RMSNorm' : ''}`, 'r'), x0 + span + .15, 5.12));
      if (f.shared) {
        const s = add(at(rbox(.28, .28, .28, C.shared, .03), x0 - .35, 5.12)); pick(s, 'Shared expert', 'Always on for every token.');
        if (f.expertNorm) { const sn = add(at(box(.28, .032, .28, C.embed), x0 - .35, 5.28)); pick(sn, 'Shared expert RMSNorm', 'Normalises the shared expert’s output before recombination.'); }
        add(at(lab(`${f.shared} shared`, 'above'), x0 - .35, f.expertNorm ? 5.38 : 5.34));
      }
      const sum = add(at(new THREE.Mesh(new THREE.SphereGeometry(.09, 20, 14), mat(C.white)), cx, 5.62)); pick(sum, 'Weighted sum', 'The chosen experts’ outputs are mixed using the router scores.');
      fTop = 5.62;
    }
    if (m.arch.ple) {
      const ple = add(at(rbox(.75, .12, .32, C.gate), SX + .7, 6.93));
      add(at(lab(`Per-layer token input · ${m.arch.ple}`, 'r'), SX + 1.14, 6.93));
      pick(ple, 'Per-layer embedding', 'A gated token-specific input is projected back to the residual width.');
      add(line([[SX + .32, 6.93, 0], [SX, 6.93, 0]], C.gate));
    }
    norms(4.05, fTop + .24, 6.75);
    addNode(6.45);
    const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
    flows = [{ c: curve([[SX, .25, 0], [SX, 7.2, 0]]), n: 22, s: .05 },
      { c: curve([[SX, .85, 0], [cx, 1.0, .25], [cx, 1.75, .25], [cx, 2.6, .25], [cx, 3.25, .25], [SX, 3.6, 0]]), n: 12, s: .09 },
      { c: curve([[SX, 3.85, 0], [cx, 4.05, .3], [cx, 4.6, .3], [cx, 5.1, .3], [cx, fTop, .3], [SX, 6.45, 0]]), n: 12, s: .09 }];
    pIm = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 10, 8), mat(C.token, { emissive: C.token, emissiveIntensity: .5 }), 46);
    pIm.frustumCulled = false; add(pIm);
  }
  const view = {
    group: g, get picks() { return allPicks; }, dir: [.25, .18, .95], center: [-.6, 3.7, 0], layer: cur, select,
    framing(width) {
      const narrow = width < 620;
      if (mini.visible !== !narrow) { mini.visible = !narrow; syncPicks(); }
      return { bounds: new THREE.Box3().setFromObject(narrow ? inner : g),
        dir: narrow ? [0, .09, 1] : view.dir, center: narrow ? undefined : view.center };
    },
    update(t) { if (!pIm) return; let k = 0; for (const f of flows) for (let j = 0; j < f.n; j++) { dummy.scale.setScalar(1); f.c.getPointAt(((t * f.s) + j / f.n) % 1, _v); dummy.position.copy(_v); dummy.updateMatrix(); pIm.setMatrixAt(k++, dummy.matrix); } pIm.instanceMatrix.needsUpdate = true; },
  };
  select(cur);
  return view;
}
