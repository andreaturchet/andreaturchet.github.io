// View A — the whole model as a stack of slabs: one per layer, to the real layer count.
import { THREE, dummy, mat, sh, rbox, box, at, lab, line, tint, pickK, sphere, tube } from './kit3.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MIX, COLORS as C, kvBytes, kvLen, multiStream, loopSpan, loopRange } from '../data.js';
import { mixerInfo, ffnInfo, cacheInfo, stateInfo, embedInfo, headInfo, mtpInfo } from './info.js';

export const towerWidth = m => Math.min(4.4, Math.max(1.7, 2.2 + Math.log2(m.arch.d / 1024) * .42));
const STEP = { aH: .07, fH: .085, gap: .032 };
const COL_EXPERT = new THREE.Color(C.expert), COL_EXPERT_ON = new THREE.Color(C.expertOn), COL_STATE = new THREE.Color(C.state);

function stack(m, layers, x0, W, D, picks, g, opt = {}) {
  const { aH, fH, gap } = STEP, step = aH + fH + gap;
  const gA = new RoundedBoxGeometry(W, aH, D, 2, .012);
  const needsFfn = layers.some(l => l.ffn !== 'none' || l.shortcut === 'start');
  const gF = needsFfn ? new RoundedBoxGeometry(W * .94, fH, D * .94, 2, .012) : null;
  const moeLayers = layers.filter(l => l.ffn === 'moe' || l.shortcut === 'start');
  const cross = !opt.noCache && m.arch.encoder && m.arch.encoder.cross !== false;
  const f = m.arch.ffn.moe, E = f ? f.experts + (f.identity || 0) : 0;
  let tiles = null, cols = 0, rows = 0, cw = 0, cd = 0;
  const shW = f?.shared ? W * .06 : 0, gw = W * .88 - shW, gd = D * .9;
  if (moeLayers.length && E) {
    cols = Math.ceil(Math.sqrt(E * gw / gd)); rows = Math.ceil(E / cols); cw = gw / cols; cd = gd / rows;
    tiles = sh(new THREE.InstancedMesh(new THREE.BoxGeometry(cw * .78, fH * .5, cd * .78), mat(C.white), moeLayers.length * E));
  }
  const out = []; let y = opt.y0 ?? .28, mi = 0;
  for (const l of layers) {
    const col = opt.color ?? MIX[l.type]?.color ?? 0x4361ee;
    const a = sh(new THREE.Mesh(gA, mat(col))); at(a, x0, y + aH / 2); g.add(a);
    picks.push({ obj: a, info: opt.info ? opt.info(l) : mixerInfo(m, l) });
    if (cross) {
      a.scale.y = .48;
      a.position.y = y + aH * .24;
      const xattn = at(box(W, aH * .40, D, MIX.enc.color), x0, y + aH * .77);
      g.add(xattn);
      picks.push({ obj: xattn, info: { t: 'Encoder–decoder attention', b: 'Decoder queries read the final source representations through this block’s key and value projections.' } });
    }
    if (!opt.noCache) {
      const kv = kvBytes(l.mixer, l.type);
      if (kv > 0) {
        const len = kvLen(kv);
        const r = at(box(len, .036, .07, l.mixer.window ? 0x9fd0f7 : C.cache), x0 + W / 2 + .07 + len / 2, y + aH / 2); g.add(r);
        picks.push({ obj: r, info: cacheInfo(l, kv) });
      } else if (MIX[l.type]?.fam === 'linear') {
        const s = at(box(.1, .065, .1, C.state), x0 + W / 2 + .12, y + aH / 2); g.add(s); picks.push({ obj: s, info: stateInfo() });
      }
    }
    const fy = y + aH + fH / 2 + .003, lo = { a, y };
    if (l.ffn === 'none') { /* mixer-only block (e.g. Mamba) */ }
    else if ((l.ffn === 'moe' || l.shortcut === 'start') && tiles) {
      const trayX = l.shortcut ? x0 - W : x0;
      if (l.shortcut) {
        const dense = at(sh(new THREE.Mesh(gF, mat(C.ffn))), x0, fy);
        g.add(dense);
        picks.push({ obj: dense, info: ffnInfo(m, l) });
        g.add(line([[x0, y + aH, 0], [trayX, y + aH, 0], [trayX, fy, 0]], C.expertOn));
        g.add(line([[trayX, fy, 0], [trayX, fy + step + fH / 2, 0], [x0, fy + step + fH / 2, 0]], C.expertOn));
      }
      const base = sh(new THREE.Mesh(gF, mat(0xe9e5dc))); at(base, trayX, fy - fH * .25); base.scale.y = .5; g.add(base);
      lo.off = mi * E;
      for (let e = 0; e < E; e++) {
        dummy.scale.setScalar(1); dummy.position.set(trayX - W * .44 + shW + (e % cols + .5) * cw, fy + fH * .02, -gd / 2 + (Math.floor(e / cols) + .5) * cd);
        dummy.updateMatrix(); tiles.setMatrixAt(mi * E + e, dummy.matrix); tiles.setColorAt(mi * E + e, e >= f.experts ? COL_STATE : COL_EXPERT);
      }
      if (f.shared) { const s = at(box(shW * .8, fH, gd, C.shared), trayX - W * .44 + shW * .5, fy); g.add(s); picks.push({ obj: s, info: ffnInfo(m, l) }); }
      picks.push({ obj: base, info: l.shortcut ? { t: 'Shortcut MoE', b: 'Shares its input with the first dense FFN. Its output joins the residual after the second dense FFN.' } : ffnInfo(m, l) });
      mi++;
    } else {
      const fm = sh(new THREE.Mesh(gF, mat(opt.ffnColor ?? C.ffn))); at(fm, x0, fy); g.add(fm); picks.push({ obj: fm, info: opt.info ? opt.info(l, true) : ffnInfo(m, l) });
    }
    out.push(lo); y += step;
  }
  if (tiles) { g.add(tiles); picks.push({ obj: tiles, info: { t: 'Experts', b: `${f.experts} learned experts${f.identity ? ` and ${f.identity} identity experts (green)` : ''}. Lit tiles illustrate a possible routing choice.` } }); }
  return { layers: out, top: y, tiles, E, step };
}

export function buildTower(m, o = {}) {
  const g = new THREE.Group(), picks = [], a = m.arch;
  const W = towerWidth(m), D = W * .62;
  const base = at(rbox(W * 1.18, .2, D * 1.3, C.embed, .04), 0, .1); g.add(base); picks.push({ obj: base, info: embedInfo(m) });
  if (a.pos === 'learned-absolute' || a.pos === 'sinusoidal') {
    const n = 24, im = new THREE.InstancedMesh(new THREE.BoxGeometry(W * 1.05 / n * .4, .014, .18), mat(C.white), n);
    for (let k = 0; k < n; k++) { dummy.scale.setScalar(1); dummy.position.set(-W * .525 + (k + .5) * W * 1.05 / n, .207, D * .5); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); }
    g.add(im);
  }
  const S = stack(m, m.L, 0, W, D, picks, g);
  const top = S.top;
  const head = at(rbox(W * 1.1, .14, D * 1.2, C.embed, .03), 0, top + .11); g.add(head); picks.push({ obj: head, info: headInfo(m) });
  if (a.tied) g.add(line([[-W * .62, .12, -D * .5], [-W * .62, top + .11, -D * .5]], C.embed, { dashed: true }));
  let end = top + .2;
  if (a.mtp) { for (let k = 0; k < Math.min(a.mtp, 3); k++) { const mt = at(rbox(W * .55, .1, D * .6, C.mtp, .03), 0, top + .55 + k * .2); g.add(mt); picks.push({ obj: mt, info: mtpInfo() }); } end = top + .6 + Math.min(a.mtp, 3) * .2; if (!o.thumb) g.add(at(lab(a.mtp > 1 ? `MTP × ${a.mtp}` : 'MTP', 'above'), 0, top + .55 + (Math.min(a.mtp, 3) - 1) * .2 + .07)); }   // above the module: beside it the label met “N blocks” on small towers
  if (a.drafter) {
    const x = W * .93, y = top + .62;
    const levels = a.draftLayers || 1;
    for (let k = 0; k < levels; k++) {
      const draft = at(rbox(W * .48, .10, D * .55, C.mtp, .03), x, y + k * .15);
      g.add(draft);
      picks.push({ obj: draft, info: { t: a.drafter + (a.draftLayers ? ' · layer ' + (k + 1) : ' drafter'), b: a.mtpNote } });
    }
    g.add(line([[x, y, 0], [0, top + .11, 0]], C.mtp, { dashed: true }));
    if (!o.thumb) g.add(at(lab(a.drafter + ' drafter', 'above'), x, y + (levels - 1) * .15 + .14));
  }
  // encoder tower (encoder-decoder models)
  if (a.encoder) {
    const EX = -W * 1.75, encLayers = Array.from({ length: a.encoder.layers }, (_, i) => ({ i, type: 'enc', mixer: { type: 'enc' }, ffn: a.encoder.ffn || 'dense' }));
    stack(m, encLayers, EX, W * .9, D * .9, picks, g, { color: MIX.enc.color, noCache: true, info: (l, ff) => ({ t: `Encoder layer ${l.i + 1}`, b: ff ? 'Encoder feed-forward.' : (a.encoder.blurb || 'Encoder self-attention over the input; its final states feed the decoder.') }) });
    const ey = .28 + a.encoder.layers * (STEP.aH + STEP.fH + STEP.gap);
    if (a.encoder.cross !== false) {
      const busX = -W * .75;
      g.add(line([[EX, ey, 0], [EX, ey + .2, 0], [busX, ey + .2, 0], [busX, .28, 0]], MIX.enc.color));
      for (const row of S.layers) {
        const cy = row.y + STEP.aH * .77;
        g.add(line([[busX, cy, 0], [-W * .5, cy, 0]], MIX.enc.color));
      }
    } else {
      const block = m.L.findIndex(l => l.mixer.encoderKV?.full === l.i + 1);
      const inletY = S.layers[Math.max(0, block)].y + STEP.aH / 2;
      const busX = -W * .87, busZ = D * .24;
      g.add(tube([[EX, ey, 0], [EX, ey + .45, 0], [busX, ey + .45, busZ],
        [busX, ey * .65, busZ], [busX, inletY + .25, busZ], [-W * .5, inletY, busZ]], .045, MIX.enc.color,
      { mat: { transparent: true, opacity: .8 } }));
    }
    if (!o.thumb) g.add(at(lab(a.encoder.short || 'encoder → decoder', 'l'), EX - W * .5, ey + .4));
  }
  // residual-stream variants
  if (multiStream(a)) {
    const z = a.encoder ? D * .55 : -D * .3;
    for (let s = 0; s < (a.residualStreams || 4); s++) { const c = at(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, top - .2, 8), mat(0x7f8aa8)), -W * .6 - s * .07, (top + .2) / 2, z); g.add(c); }
    if (!o.thumb) g.add(a.encoder ? at(lab(`${a.residualStreams || 4} residual streams`, 'r'), -W * .57, top * .8, z)
      : at(lab(`${a.residualStreams || 4} residual streams`, 'l'), -W * .78, top * .8));
  }
  if (a.residual === 'attnres') {
    const n = a.residualGroups, size = a.residualGroupSize;
    for (let k = 1; k < n; k++) { const yy = .28 + S.step * k * size; g.add(line([[-W * .55, yy, D * .52], [W * .55, yy, D * .52]], 0x2f55e4, { opacity: .7 })); }
    if (!o.thumb) g.add(at(lab(`${n} attention-residual groups`, 'l'), -W * .7, top * .8));
  }
  // The return path spans only the layers that repeat: the whole stack, or the looped range.
  const sp = loopSpan(m), loopLo = sp ? .28 + sp.start * S.step : 0, loopHi = sp ? .28 + sp.end * S.step : 0;
  if (sp) {
    g.add(tube([[-W * .7, loopHi - .1, 0], [-W * 1.15, loopHi - .1, 0], [-W * 1.15, loopLo + .17, 0], [-W * .7, loopLo + .17, 0]], .03, 0x2f55e4));
    if (!o.thumb) g.add(at(lab(sp.whole ? `× ${sp.passes} passes` : `layers ${loopRange(sp)} × ${sp.passes}`, 'l'), -W * 1.25, (loopLo + loopHi) / 2));
  }
  if (!o.thumb) {
    g.add(at(lab(`${m.nLayers} ${a.encoder ? 'decoder blocks' : 'blocks'}`, 'r'), W / 2 + .2, top + .02));
    g.add(at(lab('token embedding', 'l'), -W * .62, .1, D * .4));
    g.add(a.encoder?.cross === false ? at(lab('output layer', 'above'), 0, top + .24)
      : at(lab('output layer', 'l'), -W * .58, top + .11, D * .4));
    const lin = m.mixTypes.some(t => MIX[t]?.fam === 'linear'), kvAny = m.kvPerToken > 0;
    if (kvAny || lin) g.add(at(lab(kvAny && lin ? 'KV cache / state' : kvAny ? 'KV cache' : 'fixed state, no cache', 'r'), W / 2 + .1, .2));
    else if (a.kvNote) g.add(at(lab('keys and values come from the encoder', 'r'), W / 2 + .1, .2));
  }
  if (a.ffn.moe?.placement === 'shortcut' && !o.thumb)
    g.add(at(lab(`${m.nLayers / 2} MoE shortcuts`, 'l'), -W * 1.52, top * .5));
  const tok = sphere(.075, C.token); tok.position.z = D * .68; g.add(tok);
  let last = -1, prevD = 0;
  // Token route: up to the top of the looped range, back to its start for every further pass, then on to the output.
  // A stack that loops as a whole restarts from the embedding, as before.
  const y0 = .05, loY = sp && !sp.whole ? loopLo : y0, hiY = sp && !sp.whole ? loopHi : end, extra = (sp?.passes || 1) - 1;
  const route = (hiY - y0) + extra * (hiY - loY) + (end - hiY), speed = (end - y0) / (9 / Math.max(1, route / (end - y0) * .7));
  const reset = () => { if (S.tiles) { for (let i = 0; i < S.tiles.count; i++) S.tiles.setColorAt(i, i % S.E >= a.ffn.moe.experts ? COL_STATE : COL_EXPERT); S.tiles.instanceColor.needsUpdate = true; } };
  const view = {
    group: g, picks, dir: o.dir || [.42, .28, .86], pad: o.pad,
    pose() { tok.position.y = (end * .62); if (S.tiles) { for (const lo of S.layers) if (lo.off != null) for (const e of pickK(S.E, m.arch.ffn.moe.active)) S.tiles.setColorAt(lo.off + e, COL_EXPERT_ON); S.tiles.instanceColor.needsUpdate = true; } },
    update(t, dt, pulse) {
      const d = (t * speed) % route, first = hiY - y0, again = extra * (hiY - loY);
      const yy = d < first ? y0 + d : d < first + again ? loY + (d - first) % (hiY - loY) : hiY + (d - first - again);
      if (d < prevD) { reset(); last = -1; }
      prevD = d; tok.position.y = yy;
      const li = Math.floor((yy - .28) / S.step);
      if (li !== last && li >= 0 && li < m.nLayers) {
        last = li; const lo = S.layers[li]; pulse?.(lo.a.material, .45);
        if (lo.off != null) { for (const e of pickK(S.E, m.arch.ffn.moe.active)) S.tiles.setColorAt(lo.off + e, COL_EXPERT_ON); S.tiles.instanceColor.needsUpdate = true; }
      }
    },
  };
  return view;
}
