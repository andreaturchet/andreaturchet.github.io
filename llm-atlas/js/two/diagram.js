// Composes the full 2D architecture figure of a model from its data:
// main column (embedding → N × block → head) + call-outs + one dashed panel per mechanism + layer pattern.
import { P, el, txt, rich, box, arrow, pathArrow, opNode, dotted, svgRoot, mixColor, mixTint, infoAttrs } from './kit.js';
import { PW, MIXER_PANEL, mixerSteps, moe, dense, residual, loop } from './panels.js';
import { MIX, fmtInt, fmtCtx, actName, multiStream, mixTag, normName as normOf, normPlace, loopSpan, loopRange, times } from '../data.js';

let gradId = 0;

const normName = m => normOf(m.arch);
const INFO = {
  output: 'Linear output layer: one score per vocabulary token for the next position.',
  final: 'Final normalisation before the output layer.',
  embed: 'Token embedding: a learned vector for each token id.',
  tok: 'The tokenizer splits text into token ids.',
  norm: { gatedRead: 'A learned gate combines the four residual branches and normalises the input to the sublayer.', pre: 'Pre-norm: normalises the vector before the sub-layer.', reordered: 'Normalises the sub-layer output before it is added back to the stream.', post: 'Post-norm: normalises the stream right after the sub-layer output is added.', sandwich: 'Sandwich norm: one normalisation before the sub-layer and one on its output.' },
  add: 'Residual connection: the sub-layer output is added back to its input.',
  frame: 'The repeated block. Everything inside runs once per layer.',
  mixer: 'Token mixing: the only sub-layer where a token looks at other tokens.',
  ffn: 'Per-token sub-layer: each token is transformed on its own.',
  mtp: 'Multi-token prediction: extra module(s) that also predict tokens further ahead; used for a denser training signal and for speculative decoding.',
  tied: 'Tied weights: the output layer reuses the embedding matrix.',
  cross: 'Cross-attention: decoder queries read keys and values computed from the encoder output.',
};

export function mixerLabel(m) {
  if (m.arch.mixerLabel) return m.arch.mixerLabel;
  const keys = m.mixKeys.filter(k => (m.arch.mixers[k]?.type || k) !== 'enc');
  const mx = k => m.arch.mixers[k] || {}, full = k => mx(k).label || MIX[mx(k).type || k]?.name || k;
  if (keys.length === 1) { const n = full(keys[0]); return n.length > 22 ? n.replace(/ (attention|\()/, '\n$1') : n; }
  const sh = k => mx(k).short || MIX[mx(k).type || k]?.name || k;
  if (keys.length === 2) return `${sh(keys[0])} or\n${sh(keys[1])}`;
  return keys.slice(0, -1).map(sh).join(', ') + ' or\n' + sh(keys.at(-1));
}
function ffnLabel(m) {
  const t = m.ffnTypes;
  if (t.includes('moe') && t.includes('dense')) { const n = m.L.filter(l => l.ffn === 'dense').length; return `MoE (dense in ${n} layer${n > 1 ? 's' : ''})`; }
  if (t.includes('moe')) return 'Mixture of experts';
  const act = (m.arch.ffn.dense?.act || m.arch.act || 'gelu').toLowerCase();
  return `Feed-forward (${actName(act)})`;
}

export function patternRows(m) {
  if (m.arch.ffn.moe?.placement === 'shortcut') return { title: 'One shortcut layer', rows: [
    'MLA 1 → RMSNorm → dense FFN 1',
    '        same RMSNorm output → shortcut MoE',
    'MLA 2 → dense FFN 2 → add shortcut output',
    `Repeat the pair ${m.nLayers / 2} times.`,
  ] };
  if (m.arch.separateFfnLayers) {
    const rows = m.L.map(l => l.ffn === 'moe'
      ? `Layer ${l.sourceStart}: ${mixTag(m, l.mix)} → layer ${l.sourceEnd}: MoE`
      : `Layer ${l.sourceStart}: ${mixTag(m, l.mix)}`);
    return { title: 'Layers in source order', rows };
  }
  const name = s => mixTag(m, s.mix), pad = Math.max(...m.mixKeys.map(k => mixTag(m, k).length));
  const ffn = s => s.ffn === 'moe' ? 'MoE' : s.ffn === 'none' ? '(no FFN)' : 'dense FFN';
  const row = (seg, first, last = first) => {
    const label = last === first ? `Layer ${first}` : `Layers ${first}–${last}`;
    const width = 8 + 2 * String(m.nLayers).length;
    return `${label.padEnd(width)}  ${name(seg).padEnd(pad)} → ${ffn(seg)}`;
  };
  const rows = []; let i = 1, title = 'Layer pattern';
  for (const seg of m.arch.layers) {
    if (seg.unit) {
      const kinds = seg.unit.map(u => u.n || 1);
      if (m.arch.layers.length === 1 && seg.unit.length === 2) title = `${kinds[0]}:${kinds[1]} ratio`;
      const per = kinds.reduce((a, b) => a + b, 0);
      let j = i;
      for (const u of seg.unit) for (let k = 0; k < (u.n || 1); k++) rows.push(row(u, j++));
      rows.push(`… repeated ${seg.repeat}× (layers ${i}–${i + per * seg.repeat - 1})`);
      i += per * seg.repeat;
    } else {
      const n = seg.n || 1;
      rows.push(row(seg, i, i + n - 1));
      i += n;
    }
  }
  return { title, rows };
}

// Call-outs sit in a 220px column left of the figure (19px semibold, about 9.6px per character).
// A line that would run into the frame is split at a word boundary; *accent* spans stay intact across the break.
function wrapCall(s, max = 22) {
  const len = w => w.replace(/\*/g, '').length;
  return s.split('\n').flatMap(line => {
    if (len(line) <= max) return [line];
    const words = line.split(' '), n = Math.ceil(len(line) / max), target = len(line) / n;
    const out = []; let cur = '', open = false;
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      const closer = Math.abs(len(cur) - target) <= Math.abs(len(next) - target);   // balanced lines read better than one orphan word
      if (cur && (len(next) > max || out.length < n - 1 && closer)) { out.push(open ? cur + '*' : cur); cur = open ? '*' + w : w; }
      else cur = next;
      if ((w.match(/\*/g) || []).length % 2) open = !open;
    }
    return [...out, cur];
  }).join('\n');
}

function blockItems(m, decoderCross) {
  // Bottom-to-top order of one block. The norm goes where the model puts it: before the sub-layer (pre),
  // on its output before the add (reordered), on both (sandwich), or on the stream after the add (post).
  const nn = normName(m), place = normPlace(m.arch);
  let k = 0;
  const N = () => ({ kind: 'norm', label: place === 'gatedRead' ? 'Normalised gated read' : `${nn} ${++k}`, h: 34 }), MX = { kind: 'mixer', h: 58 }, FF = { kind: 'ffn', h: 42 }, AD = () => ({ kind: 'add', h: 26 });
  const sub = core => { const s = place === 'geodesic' ? [core, AD()] : place === 'post' ? [core, AD(), N()] : place === 'reordered' ? [core, N(), AD()] : place === 'sandwich' ? [N(), core, N(), AD()] : [N(), core, AD()]; s.at(-1).last = true; return s; };
  const items = [...sub(MX)];
  if (decoderCross) items.push(...sub({ kind: 'cross', h: 46 }));
  if (!m.ffnTypes.every(t => t === 'none')) items.push(...sub(FF));
  if (m.arch.ffn.moe?.placement === 'shortcut') {
    const firstNorm = items.findLast(it => it.kind === 'norm');
    firstNorm.shortcutInput = true;
    items.push(...sub(MX), ...sub(FF));
    items.at(-1).shortcutOutput = true;
  }
  return items;
}

// Draw one column (decoder or encoder) and return anchor points for call-outs and panel links.
function column(svg, m, CX, top, opt = {}) {
  const items = blockItems(m, opt.cross), gap = 28, pad = 30;
  const inner = items.reduce((s, it) => s + it.h, 0) + gap * (items.length - 1);
  const frameTop = top, frameH = inner + pad * 2, frameBottom = frameTop + frameH;
  const single = m.mixTypes.filter(t => t !== 'enc').length === 1;
  const grad = 'blk-' + (++gradId) + (opt.enc ? 'e' : 'd');
  const gr = el('linearGradient', { id: grad, x1: 0, y1: 1, x2: 0, y2: 0 }, opt.defs);
  const t0 = opt.enc ? 'enc' : m.mixTypes.find(t => t !== 'enc'), t1 = opt.enc ? 'enc' : m.mixTypes.filter(t => t !== 'enc').at(-1);
  el('stop', { offset: 0, 'stop-color': mixTint(t0) }, gr); el('stop', { offset: 1, 'stop-color': mixTint(t1) }, gr);
  box(svg, CX - 205, frameTop, 410, frameH, '', { fill: `url(#${grad})`, rx: 30, sw: 1.6, info: INFO.frame });
  // lay out bottom → top
  let y = frameBottom - pad; const pos = []; const A = {};
  for (const it of items) { const yt = y - it.h; pos.push({ ...it, y: yt, cy: yt + it.h / 2 }); y = yt - gap; }
  const inputTop = frameBottom + (opt.enc ? 50 : 45);
  let subStart = frameBottom - 8, prevTop = inputTop;
  for (const p of pos) {
    arrow(svg, [[CX, prevTop], [CX, p.y + p.h + (p.kind === 'add' ? -p.h / 2 + 13 : 0)]]);
    if (p.kind === 'add') {
      const blend = m.arch.residual === 'learned blend';
      const update = m.arch.residual === 'geodesic' ? 'GeoNorm' : m.arch.residual === 'ngpt' ? 'nGPT step' : '';
      opNode(svg, CX, p.cy, update ? '↗' : blend ? 'g' : '+', m.arch.residualNote || INFO.add);
      if (update) txt(svg, CX - 23, p.cy, update, 'ts', 'end');
      if (blend) txt(svg, CX - 23, p.cy, 'Learned blend', 'ts', 'end');
      arrow(svg, [[CX, subStart], [CX + 165, subStart], [CX + 165, p.cy], [CX + 13, p.cy]]);
      if (multiStream(m.arch)) for (let s = 1; s < Math.min(4, m.arch.residualStreams || 4); s++) arrow(svg, [[CX + 165 + s * 7, subStart - 4], [CX + 165 + s * 7, p.cy + 6]], { head: false, stroke: P.muted, sw: 1.2 });
      prevTop = p.cy - 13; if (p.last) subStart = p.cy - 30;
      continue;
    }
    const w = p.kind === 'mixer' ? 270 : p.kind === 'norm' ? 210 : 250;
    let fill = P.box, color = P.ink, label = p.label, info = INFO.norm[normPlace(m.arch)];
    if (p.kind === 'mixer') { label = opt.enc ? (m.arch.encoder?.mixLabel || 'Bidirectional\nself-attention') : mixerLabel(m); fill = opt.enc ? P.enc : single ? mixColor(t0) : P.hyb; color = '#fff'; info = INFO.mixer; A.mixer ??= [CX + w / 2 - 14, p.y]; A.mixerL ??= [CX - w / 2, p.cy]; }
    if (p.kind === 'ffn') { label = opt.enc ? (m.arch.encoder.ffn === 'moe' ? 'Mixture of experts' : 'Feed-forward') : ffnLabel(m); fill = m.ffnTypes.includes('moe') ? P.moeT : P.lin; info = INFO.ffn; A.ffn = [CX + w / 2 - 14, p.y]; A.ffnL = [CX - w / 2, p.cy]; }
    if (p.kind === 'cross') { label = 'Cross-attention\n(reads encoder)'; fill = P.encT; info = INFO.cross; A.cross = [CX - w / 2, p.cy]; }
    box(svg, CX - w / 2, p.y, w, p.h, label, { fill, color, info });
    prevTop = p.y; if (p.last) subStart = p.y - 14;
  }
  if (m.arch.ffn.moe?.placement === 'shortcut') {
    const start = pos.find(it => it.shortcutInput), end = pos.find(it => it.shortcutOutput);
    // The side branch runs in the 70px gutter between the frame border and the sub-layer boxes.
    const lane = CX - 171, mid = (start.cy + end.cy) / 2;
    arrow(svg, [[CX - 105, start.cy], [lane, start.cy], [lane, mid + 22]], {stroke: P.moe});
    box(svg, lane - 30, mid - 22, 60, 44, 'Shortcut\nMoE', {fill: P.moeT, cls: 'ts', lh: 15});
    arrow(svg, [[lane, mid - 22], [lane, end.cy], [CX - 13, end.cy]], {stroke: P.moe});
    A.shortcut = [lane - 19, mid - 22];
  }
  A.blockTop = prevTop; A.frameTop = frameTop; A.frameBottom = frameBottom; A.frameL = [CX - 205, (frameTop + frameBottom) / 2]; A.inputTop = inputTop;
  return A;
}

function panelReference(svg, x, y, letter) {
  const g = el('g', {}, svg);
  el('circle', { cx: x, cy: y, r: 10, fill: '#fff', stroke: P.accent, 'stroke-width': 1.3 }, g);
  txt(g, x, y, letter, 'tiny').style.fill = P.accent;
}

export function diagram(m) {
  const enc = m.arch.encoder;
  const EX = 560, CX = enc ? 1165 : 560;
  const { svg, defs } = svgRoot(1440, 100);
  txt(svg, 40, 62, m.name, 'title', 'start');
  txt(svg, 42, 102, [m.org, new Date(m.date).getUTCFullYear(), m.params.active ? `${m.params.total} total, ${m.params.active} active` : `${m.params.total} parameters`].join(' · '), 'subtitle', 'start');
  const top = 350;
  const outer = box(svg, CX - 285, 180, 570, 100, '', { fill: P.frame, stroke: P.frameS, rx: 34 });
  const A = column(svg, m, CX, top, { defs, cross: !!enc && enc.cross !== false });
  let E = null;
  if (enc) {
    const encM = { ...m, arch: { ...m.arch, normPlacement: m.arch.normPlacement }, mixTypes: ['enc'], ffnTypes: [enc.ffn || 'dense'] };
    E = column(svg, encM, EX, top + 40, { defs, enc: true });
    txt(svg, EX + 245, E.frameBottom - 50, `${enc.layers}×`, 'nx'); txt(svg, EX + 245, E.frameBottom - 20, 'enc. blocks', 'ts');
    const tgt = A.cross || A.mixerL, bridgeX = 862;
    arrow(svg, [[EX, E.frameTop], [EX, E.frameTop - 40], [bridgeX, E.frameTop - 40], [bridgeX, tgt[1]], tgt], { stroke: P.enc });
    txt(svg, bridgeX - 10, E.frameTop - 56, enc.label || 'encoder output → decoder', 'ts', 'end');
    box(svg, EX - 135, E.inputTop, 270, 40, enc.input || 'Source tokens + positions', { info: INFO.embed });
  }
  const fb = A.frameBottom;
  // head and embedding
  arrow(svg, [[CX, 205], [CX, 140]]);
  txt(svg, CX, 125, 'Vocabulary logits', 'ts');
  box(svg, CX - 115, 205, 230, 38, 'Linear output layer', { info: INFO.output });
  // A post-norm stack already ends on a normalisation, so some models have no separate final one.
  if (m.arch.finalNorm === false) arrow(svg, [[CX, A.blockTop], [CX, 243]]);
  else { arrow(svg, [[CX, 276], [CX, 243]]); box(svg, CX - 105, 276, 210, 38, m.arch.residual === 'gated' ? 'Final normalised gated read' : `Final ${normName(m)}`, { info: INFO.final }); arrow(svg, [[CX, A.blockTop], [CX, 314]]); }
  const ey = A.inputTop;
  box(svg, CX - 135, ey, 270, 42, m.arch.embedLabel || 'Token embedding layer', { info: m.arch.embedInfo || INFO.embed });
  arrow(svg, [[CX, ey + 87], [CX, ey + 42]]); box(svg, CX - 105, ey + 87, 210, 38, 'Tokenized text', { info: INFO.tok });
  arrow(svg, [[CX, ey + 167], [CX, ey + 125]]); txt(svg, CX, ey + 185, 'Sample input text', 'mono');
  outer.querySelector('rect').setAttribute('height', ey + 42 + 30 - 180);
  // The count sits in the 80px margin right of the block; a looped stack adds its pass count on a second line.
  // A partial loop names the layers that repeat on two lines: "7–18 run" / "3 times" (or "twice").
  const sp = loopSpan(m);
  if (sp && !sp.whole) { txt(svg, CX + 246, fb - 84, `${m.nLayers}×`, 'nx'); txt(svg, CX + 246, fb - 56, 'layers', 'ts'); txt(svg, CX + 246, fb - 38, `${loopRange(sp)} run`, 'ts').style.fill = P.accent; txt(svg, CX + 246, fb - 20, times(sp.passes), 'ts').style.fill = P.accent; }
  else if (sp) { txt(svg, CX + 246, fb - 66, `${m.nLayers}×`, 'nx'); txt(svg, CX + 246, fb - 38, 'layers', 'ts'); txt(svg, CX + 246, fb - 20, `× ${sp.passes} passes`, 'ts').style.fill = P.accent; }
  else if (m.arch.separateFfnLayers) { const srcN = m.L.at(-1)?.sourceEnd || m.nLayers; txt(svg, CX + 246, fb - 66, `${m.nLayers}×`, 'nx'); txt(svg, CX + 246, fb - 38, 'blocks', 'ts'); txt(svg, CX + 246, fb - 20, `(${srcN} layers)`, 'tiny').style.fill = P.muted; }
  else { txt(svg, CX + 246, fb - 50, `${m.arch.ffn.moe?.placement === 'shortcut' ? m.nLayers / 2 : m.nLayers}×`, 'nx'); txt(svg, CX + 246, fb - 20, enc ? 'dec. blocks' : 'blocks', 'ts'); }
  if (sp) {
    const edge = CX + 205, bend = CX + 249, start = A.frameTop + 40, end = fb - 110;
    pathArrow(svg, `M ${edge} ${start} C ${bend} ${start}, ${bend} ${end}, ${edge} ${end}`, { stroke: P.accent, sw: 2 });
  }
  if (m.arch.tied) {
    const tiedX = CX - 250;
    arrow(svg, [[CX - 135, ey + 28], [tiedX, ey + 28], [tiedX, 232], [CX - 115, 232]], { dash: '5 5', stroke: P.muted });
    const g = el('g', infoAttrs(INFO.tied, 'Tied weights'), svg);
    const x = tiedX - 12, y = (ey + 224) / 2;
    const t = txt(g, x, y, 'tied weights', 'ts');
    t.setAttribute('transform', `rotate(-90 ${x} ${y})`);
    t.style.fill = P.muted;
  }
  if (m.arch.drafter) {
    // With MTP layers as well, the drafter sits one row lower and joins the same dashed lead.
    const y = m.arch.mtp ? 259 : 203;
    box(svg, CX + 150, y, 124, 44, m.arch.drafter + '\n' + (m.arch.draftLayers ? m.arch.draftLayers + ' draft layers' : 'drafter'), { dash: '5 4', info: m.arch.mtpNote, cls: 'ts' });
    arrow(svg, m.arch.mtp ? [[CX + 150, y + 21], [CX + 134, y + 21], [CX + 134, 224]] : [[CX + 150, 224], [CX + 117, 224]], { head: false, dash: '2 4' });
  }
  if (m.arch.mtp) { box(svg, CX + 150, 205, 120, 38, m.arch.mtp > 1 ? `MTP × ${m.arch.mtp}` : 'MTP module', { dash: '5 4', info: INFO.mtp, cls: 'ts' }); arrow(svg, [[CX + 150, 224], [CX + 117, 224]], { head: false, dash: '2 4' }); }
  // call-outs (left column — anchored to the leftmost stack so leaders never cross a block)
  const a = m.arch, cs = [], LX = enc ? EX : CX, LA = enc ? E : A, ley = enc ? E.frameBottom + 49 : ey;
  cs.push([`Vocabulary of\n*${fmtInt(a.vocab)}* tokens`, [CX - 115, 216]]);
  if (m.params.active) cs.push([`Active parameters\n*${m.params.active}* of *${m.params.total}*`, LA.ffnL]);
  cs.push([a.ctxLabel || `Context of\n*${fmtCtx(a.ctx)}* tokens`, [LX - 205, LA.frameL[1] + 30]]);
  if (a.posLabel) cs.push([a.posLabel, a.pos === 'learned-absolute' || a.pos === 'sinusoidal' ? [LX - 137, ley + 21] : LA.mixerL]);
  cs.push([`Embedding\ndimension of *${fmtInt(a.d)}*`, [LX - 137, ley + 21]]);
  for (const c of a.callouts || []) cs.push([c.text, c.target === 'mixer' ? LA.mixerL : c.target === 'ffn' ? LA.ffnL : c.target === 'embed' ? [LX - 137, ley + 21] : [LX - 205, LA.frameL[1]]]);
  {
    let prev = -1e9; cs.sort((p, q) => p[1][1] - q[1][1]);
    for (const [raw, tg] of cs) { const s = wrapCall(raw), n = s.split('\n').length, y = Math.max(tg[1] - ((n - 1) * 26) / 2, prev + 36); rich(svg, 40, y, s, 'call'); dotted(svg, [[262, y + ((n - 1) * 26) / 2], [tg[0] - 6, tg[1]]]); prev = y + n * 26; }
  }
  // Matching letters connect a mechanism to its panels without crossing the residual paths.
  const PX = enc ? 1505 : 880; let py = 150;
  const panels = [], references = new Map();
  const addPanel = (draw, anchor) => {
    if (anchor && !references.has(anchor)) {
      const letter = String.fromCharCode(65 + references.size);
      references.set(anchor, letter);
      panelReference(svg, ...anchor, letter);
    }
    panels.push([draw, references.get(anchor)]);
  };
  if (a.ffn.moe) addPanel(moe, A.shortcut || A.ffn);
  if ((!a.ffn.moe || A.shortcut) && m.ffnTypes.includes('dense')) addPanel(dense, A.ffn);
  for (const k of m.mixKeys) { const mx = m.arch.mixers[k] || {}; const t = mx.type || k; if (mx.steps) addPanel(g => mixerSteps(g, mx, t), A.mixer); else if (t !== 'enc' && MIXER_PANEL[t]) addPanel(g => MIXER_PANEL[t](g, m, mx, t), A.mixer); }
  if (a.residual && a.residual !== 'standard') addPanel(residual, [CX + 184, A.frameTop + 22]);
  if (sp) addPanel(loop, [CX + 224, A.frameTop + 24]);
  for (const [fn, letter] of panels) {
    const g = el('g', { transform: `translate(${PX},${py})` }, svg); const h = fn(g, m);
    if (letter) panelReference(g, 17, 56, letter);
    py += h + 26;
  }
  const pr = patternRows(m), g = el('g', { transform: `translate(${PX},${py + 10})` }, svg);
  txt(g, 0, 0, pr.title, 'call', 'start'); arrow(g, [[0, 22], [PW, 22]], { head: false, sw: 1 });
  pr.rows.forEach((r, i) => txt(g, 0, 50 + i * 25, r, 'mono', 'start'));
  const H = Math.max(ey + 220, py + 10 + 60 + pr.rows.length * 25 + 20);
  svg.setAttribute('viewBox', `0 0 ${PX + PW + 40} ${H}`);
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', `Architecture diagram of ${m.name}`);
  return svg;
}
