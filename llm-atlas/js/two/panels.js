// One drawing template per mechanism. Each panel draws in local coordinates (width PW)
// and returns its total height. Parameters come from the model's mixer / ffn entries.
import { P, el, txt, rich, box, arrow, pathArrow, opNode, pill, mixTint } from './kit.js';
import { MIX, kvBytes, fmtBytes, fmtInt, actName, loopSpan, times } from '../data.js';

export const PW = 540;
let captionSink = null;
export function withCaptionSink(arr, fn) {
  captionSink = arr;
  try { return fn(); } finally { captionSink = null; }
}
const I = {
  linear: 'Learned linear projection (a matrix multiply).',
  sdpa: 'softmax(QKᵀ/√d)·V with a causal mask: each token mixes the values at its own and earlier allowed positions, weighted by query–key similarity.',
  gate: 'Element-wise gate computed from the layer input; scales the output.',
  norm: 'Normalisation of the vector.',
  qknorm: 'QK-Norm: normalises queries and keys per head before the dot product, which keeps attention logits from blowing up.',
  rope: 'Rotary position embedding: rotates query and key pairs by an angle that depends on the token position.',
  nope: 'No positional embedding in this layer: order is inferred from the causal mask and from other layers.',
};

// Captions are set in 13px text: wrap each line so it never runs past the panel (about 80 characters).
const wrapCap = (s, max = 80) => s.split('\n').flatMap(line => {
  const out = []; let cur = '';
  for (const w of line.split(' ')) {
    if (cur && (cur + ' ' + w).replace(/\*/g, '').length > max) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  return [...out, cur];
}).join('\n');

function frame(g, title, h, caption) {
  txt(g, PW / 2, 12, title, 'ptitle');
  el('rect', { x: 1, y: 34, width: PW - 2, height: h, rx: 22, fill: '#fff', stroke: P.ink, 'stroke-width': 1.6, 'stroke-dasharray': '7 6' }, g);
  if (caption && captionSink) {
    captionSink.push(caption);
    return { Y: 34, total: 34 + h + 8 };
  }
  if (caption) caption = wrapCap(caption);
  const lines = caption ? caption.split('\n').length : 0;
  if (caption) rich(g, 6, 34 + h + 20, caption, 'cap', 'start', 18);
  return { Y: 34, total: 34 + h + (lines ? 14 + lines * 18 : 8) };
}
const L = (g, x, y, label = 'Linear', info = I.linear, w = 92) => box(g, x, y, w, 36, label, { fill: P.lin, info, cls: label.length > 9 ? 'ts' : 't' });

function splitInput(g, x, fromY, junctionY, inputs, toY) {
  arrow(g, [[x, fromY], [x, junctionY]], { head: false });
  arrow(g, [[inputs[0], junctionY], [inputs.at(-1), junctionY]], { head: false });
  for (const input of inputs) arrow(g, [[input, junctionY], [input, toY]]);
}

function headLine(mx) {
  const h = mx.heads, kv = mx.kvHeads ?? h;
  if (!h) return '';
  if (kv === h) return `${h} heads × ${mx.headDim} dims · every head has its own K and V`;
  if (kv === 1) return `${h} query heads all share one K/V head (MQA) · head dim ${mx.headDim}`;
  return `${h} query heads share ${kv} K/V heads (groups of ${h / kv}) · head dim ${mx.headDim}`;
}

/* ---------- softmax attention family: mha, mqa, gqa, gated, swa, xsa, sparse ---------- */
export function mixerSteps(g, mx, type) {
  const { Y, total } = frame(g, mx.label || MIX[type].name, 235, mx.note);
  mx.steps.forEach((label, i) => {
    const y = Y + 164 - 65 * i;
    box(g, 65, y, PW - 130, 42, label, { fill: mixTint(type), cls: 'ts', info: mx.note || label });
    if (i) arrow(g, [[PW / 2, y + 65], [PW / 2, y + 42]]);
  });
  return total;
}

export function attention(g, m, mx, type) {
  const titles = { mha: 'Multi-head attention', mqa: 'Multi-query attention', gqa: 'Grouped-query attention', gated: 'Gated attention (“full attention”)',
    swa: 'Sliding-window attention', xsa: 'Exclusive self-attention', sparse: 'Sparse attention' };
  const gated = mx.gate || type === 'gated';
  const kv = kvBytes(mx, type);
  const cache = mx.window ? `KV cache: ${fmtBytes(kv)} per token per layer, capped at the last ${fmtInt(mx.window)} tokens`
    : `KV cache: ${fmtBytes(kv)} per token per layer` + (type === 'sparse' ? ' (all kept, only top-k read)' : '');
  const cap = [headLine(mx), cache, mx.note].filter(Boolean).join('\n');
  const { Y, total } = frame(g, mx.label || titles[type] || MIX[type]?.name, 350, cap);
  const xs = { Q: 50, K: 160, V: 270, G: 398 };
  L(g, xs.Q, Y + 290);
  if (mx.sharedKVProjection) {
    box(g, xs.K, Y + 290, xs.V - xs.K + 92, 36, 'Shared K/V projection', { fill: P.lin, info: mx.note });
  } else {
    L(g, xs.K, Y + 290);
    L(g, xs.V, Y + 290);
  }
  if (gated) L(g, xs.G, Y + 290);
  const inputs = mx.sharedKVProjection ? [xs.Q + 46, (xs.K + xs.V) / 2 + 46] : [xs.Q + 46, xs.K + 46, xs.V + 46];
  if (gated) inputs.push(xs.G + 46);
  splitInput(g, 210, Y + 350, Y + 339, inputs, Y + 326);
  const posTag = mx.pos || (m.arch.pos?.includes('rope') ? (m.arch.pos.includes('partial') ? 'partial RoPE' : 'RoPE') : null);
  const rotary = posTag && /rope/i.test(posTag);
  for (const k of ['Q', 'K']) {
    const x = xs[k] + 46;
    let y = Y + 290;
    if (mx.qkNorm) {
      arrow(g, [[x, y], [x, Y + 262]]);
      box(g, x - 46, Y + 230, 92, 32, mx.qkNorm === 'l2' ? 'L2 Norm' : 'RMSNorm', { info: mx.qkNorm === 'full-projection' ? 'Normalises the whole projected vector before it is split into heads.' : I.qknorm, cls: 'ts' });
      y = Y + 230;
    }
    if (rotary) {
      arrow(g, [[x, y], [x, Y + 212]]);
      pill(g, x - 44, Y + 190, 88, posTag, P.cacheT, I.rope);
      y = Y + 190;
    } else if (posTag?.includes('NoPE')) {
      arrow(g, [[x, y], [x, Y + 212]]);
      pill(g, x - 34, Y + 190, 68, 'NoPE', '#f1f2f7', I.nope, { dash: '3 3', stroke: P.muted });
      y = Y + 190;
    }
    arrow(g, [[x, y], [x, Y + 166]]);
    txt(g, x + 16, Y + 178, k, 'big');
  }
  const vx = xs.V + 46;
  if (mx.valueNorm) {
    arrow(g, [[vx, Y + 290], [vx, Y + 262]]);
    box(g, xs.V, Y + 230, 92, 32, 'RMSNorm', { info: 'Per-head value normalisation without a learned scale.', cls: 'ts' });
    arrow(g, [[vx, Y + 230], [vx, Y + 166]]);
  } else arrow(g, [[vx, Y + 290], [vx, Y + 166]]);
  txt(g, vx + 16, Y + 211, 'V', 'big');
  const sd = { swa: mx.window ? `Attention inside a ${fmtInt(mx.window)}-token window` : 'Locally banded attention', sparse: `Attention over the top-${fmtInt(mx.topk || 2048)} tokens`, xsa: mx.window ? `Exclusive self-attention · ${fmtInt(mx.window)}-token window` : 'Exclusive self-attention' }[type]
    || (mx.window ? `Attention inside a ${fmtInt(mx.window)}-token window` : 'Scaled dot-product attention');
  box(g, 30, Y + 126, 360, 40, sd, { fill: mixTint(type), info: mx.sdpaInfo || I.sdpa });
  if (mx.sink) pill(g, 300, Y + 98, 84, '+ learned sink', '#fff', 'Attention sink: a learned extra logit per head that can absorb attention mass, so heads are not forced to attend somewhere.');
  if (type === 'sparse') pill(g, 30, Y + 98, Math.max(92, (mx.indexer || 'indexer').length * 6.2 + 18), mx.indexer || 'indexer', P.sparseT, 'A light scoring pass picks which past tokens (or blocks) each query reads.');
  if (type === 'xsa') pill(g, 30, Y + 98, 148, '− own-V projection', '#fff', 'Exclusive self-attention subtracts each head’s component along its own value vector, preventing redundant self-value routing.');
  if (gated) {
    arrow(g, [[210, Y + 126], [210, Y + 99]]); opNode(g, 210, Y + 86, 'x', I.gate);
    arrow(g, [[xs.G + 46, Y + 290], [xs.G + 46, Y + 213]]); opNode(g, xs.G + 46, Y + 200, 'σ', 'Sigmoid gate computed from the input.');
    txt(g, xs.G + 66, Y + 172, 'Sigmoid', 'ts', 'start'); txt(g, xs.G + 66, Y + 188, 'gate', 'ts', 'start');
    arrow(g, [[xs.G + 46, Y + 187], [xs.G + 46, Y + 86], [223, Y + 86]]);
    arrow(g, [[210, Y + 73], [210, Y + 54]]);
  } else arrow(g, [[210, Y + 126], [210, Y + 54]]);
  L(g, 164, Y + 18); arrow(g, [[210, Y + 18], [210, Y + 4]]);
  return total;
}

/* ---------- latent family: mla, dsa, csa ---------- */
export function mla(g, m, mx, type) {
  const cached = (mx.latent || 0) + (mx.ropeDim || 0);
  const cap = [mx.ropeDim ? `Cached per token per layer: c_KV (${mx.latent}) + k_R (${mx.ropeDim}) = *${cached}* values (${fmtBytes(kvBytes(mx, type))})` : `Cached per token per layer: c_KV (${mx.latent}) = *${cached}* values (${fmtBytes(kvBytes(mx, type))})`,
    mx.heads ? `Standard MHA with the same ${mx.heads} heads would cache 2 × ${mx.heads} × ${mx.vHeadDim || 128} = *${fmtInt(2 * mx.heads * (mx.vHeadDim || 128))}*` : '',
    type === 'dsa' && !mx.reuseIndex ? `Indexer keeps the top-${fmtInt(mx.topk || 2048)} past tokens per query` : '', mx.note].filter(Boolean).join('\n');
  const title = { mla: 'Multi-head latent attention (MLA)', dsa: 'MLA with sparse attention (DSA)', csa: 'Compressed attention' }[type];
  const { Y, total } = frame(g, mx.label || title, 440, cap);
  const br = [[86, mx.qLatent ? `Linear ↓${fmtInt(mx.qLatent)}` : 'Linear Q'], [256, `Linear ↓${mx.latent}`]]; if (mx.ropeDim) br.push([426, `Linear ↓${mx.ropeDim}`]);
  splitInput(g, (br[0][0] + br.at(-1)[0]) / 2, Y + 440, Y + 420, br.map(([x]) => x), Y + 408);
  for (const [x, l] of br) {
    box(g, x - 56, Y + 372, 112, 36, l, { fill: P.lin, info: 'Learned linear projection.', cls: 'ts' });
    if (x !== 86 || mx.qLatent) arrow(g, [[x, Y + 372], [x, Y + 352]]);
  }
  if (mx.qLatent) { box(g, 30, Y + 320, 112, 32, 'RMSNorm', { info: I.norm, cls: 'ts' }); arrow(g, [[86, Y + 320], [86, Y + 298]]); box(g, 30, Y + 262, 112, 36, 'Linear ↑ Q', { fill: P.lin, info: 'Up-projection to the query heads.', cls: 'ts' }); }
  const qFrom = Y + (mx.qLatent ? 262 : 372);
  if (mx.ropeDim) {
    arrow(g, [[86, qFrom], [86, Y + 248]]);
    box(g, 30, Y + 218, 112, 30, 'q_C + RoPE(q_R)', { fill: P.cacheT, cls: 'ts', info: 'Each query combines an unrotated content component with a separate rotary position component.' });
  }
  arrow(g, [[86, mx.ropeDim ? Y + 218 : qFrom], [86, Y + 192]]);
  const kvNorm = mx.kvNorm === 'rmsnorm';
  box(g, 200, Y + 316, 112, 36, kvNorm ? `RMSNorm → c_KV\n${mx.latent} values` : `c_KV · ${mx.latent}`, {
    fill: P.mla, color: '#fff', cls: kvNorm ? 'ts' : 't', lh: 14,
    info: kvNorm ? 'RMSNorm normalises the projected KV latent before caching and before the keys and values are reconstructed.' : 'Compressed KV latent: keys and values of every head are rebuilt from this one vector, so it is what gets cached.',
  });
  pill(g, 318, Y + 323, 54, 'cached', P.cacheT, 'Stored per token in the KV cache instead of separate K and V vectors per head.');
  arrow(g, [[230, Y + 316], [215, Y + 288]]); arrow(g, [[282, Y + 316], [297, Y + 288]]);
  box(g, 180, Y + 252, 70, 36, '↑ K', { fill: P.lin, info: 'Keys rebuilt from the latent.', cls: 'ts' }); box(g, 262, Y + 252, 70, 36, '↑ V', { fill: P.lin, info: 'Values rebuilt from the latent.', cls: 'ts' });
  arrow(g, [[215, Y + 252], [215, Y + 192]]); arrow(g, [[297, Y + 252], [297, Y + 192]]);
  if (mx.ropeDim) { box(g, 376, Y + 316, 100, 36, 'RoPE · k_R', { fill: P.cacheT, info: 'Decoupled RoPE key: position is carried on a small separate key so the latent stays position-free.', cls: 'ts' });
  pill(g, 480, Y + 323, 54, 'cached', P.cacheT, 'Saved alongside c_KV to carry rotary position information.');
  arrow(g, type === 'dsa' ? [[426, Y + 316], [426, Y + 303], [350, Y + 303], [350, Y + 192]] : [[426, Y + 316], [426, Y + 192]]); } else pill(g, 380, Y + 323, 120, 'NoPE: no position key', '#eee', I.nope);
  let label = `Scaled dot-product attention · ${mx.heads} heads`;
  if (type === 'dsa') {
    box(g, 376, Y + 236, 140, 36, mx.reuseIndex ? 'Reuse top-k indices' : `Indexer → top-${fmtInt(mx.topk || 2048)}`, { fill: P.sparseT, info: mx.reuseIndex ? 'This layer reads the indices chosen by the latest indexing layer and computes fresh attention weights.' : 'The indexer scores candidate positions and passes the selected indices to attention.', cls: 'ts' });
    arrow(g, [[446, Y + 236], [446, Y + 192]]);
    label = `Attention over top-${fmtInt(mx.topk || 2048)} tokens · ${mx.heads} heads`;
  }
  if (type === 'csa') pill(g, 30, Y + 124, 140, 'compressed KV blocks', P.mlaT);
  box(g, 30, Y + 152, 480, 40, label, { fill: mixTint(type), info: I.sdpa });
  if (mx.gate) {
    arrow(g, [[270, Y + 152], [270, Y + 134]]);
    box(g, 185, Y + 106, 170, 28, 'Apply output gate', { cls: 'ts', info: 'An input-dependent gate modulates the attention output.' });
    arrow(g, [[270, Y + 106], [270, Y + 86]]);
    box(g, 214, Y + 50, 112, 36, 'Linear', { fill: P.lin, info: I.linear }); arrow(g, [[270, Y + 50], [270, Y + 16]]);
  } else {
    arrow(g, [[270, Y + 152], [270, Y + 106]]);
    box(g, 214, Y + 70, 112, 36, 'Linear', { fill: P.lin, info: I.linear }); arrow(g, [[270, Y + 70], [270, Y + 16]]);
  }
  return total;
}

/* ---------- delta-rule family: deltanet, kda ---------- */
export function delta(g, m, mx, type) {
  const kda = type === 'kda';
  const cap = [`No KV cache: each head keeps a fixed-size state S (${mx.headDim || 128} × ${mx.headDim || 128})`,
    `${mx.qkHeads || mx.heads || '?'} QK heads · ${mx.vHeads || mx.heads || '?'} V heads · cost per token is constant`, mx.note].filter(Boolean).join('\n');
  const { Y, total } = frame(g, mx.label || (kda ? 'Kimi Delta Attention (“linear attention”)' : 'Gated DeltaNet (“linear attention”)'), 480, cap);
  const xs = { QK: 40, V: 160, AB: 280, G: 398 };
  box(g, xs.QK + 6, Y + 408, 92, 36, '', { fill: P.lin }); L(g, xs.QK, Y + 414); L(g, xs.V, Y + 414);
  L(g, xs.AB, Y + 414, 'Linear', kda ? 'Projects the per-channel decay α and the write strength β.' : 'Projects the decay α and the write strength β.'); L(g, xs.G, Y + 414);
  splitInput(g, 210, Y + 480, Y + 466, Object.values(xs).map(x => x + 46), Y + 450);
  for (const k of ['QK', 'V']) {
    const x = xs[k];
    if (mx.conv !== false) {
      arrow(g, [[x + 46, Y + 414], [x + 46, Y + 388]]);
      box(g, x, Y + 356, 92, 32, 'Conv', { fill: P.dnT, info: 'Short causal convolution over the last few tokens.' });
    }
    arrow(g, [[x + 46, Y + (mx.conv === false ? 414 : 356)], [x + 46, Y + 329]]);
    opNode(g, x + 46, Y + 316, 'σ', 'SiLU activation.');
  }
  arrow(g, [[xs.QK + 46, Y + 303], [xs.QK + 46, Y + 288]]); box(g, xs.QK, Y + 256, 92, 32, 'L2 Norm', { info: 'L2-normalises queries and keys.', cls: 'ts' });
  arrow(g, [[xs.QK + 46, Y + 256], [xs.QK + 46, Y + 210]]); txt(g, xs.QK + 66, Y + 232, 'Q K', 'big', 'start');
  arrow(g, [[xs.V + 46, Y + 303], [xs.V + 46, Y + 210]]); txt(g, xs.V + 62, Y + 262, 'V', 'big');
  arrow(g, [[xs.AB + 38, Y + 414], [xs.AB + 38, Y + 210]]); arrow(g, [[xs.AB + 54, Y + 414], [xs.AB + 54, Y + 210]]); txt(g, xs.AB + 26, Y + 300, 'α', 'big'); txt(g, xs.AB + 68, Y + 300, 'β', 'big');
  box(g, 40, Y + 170, 340, 40, kda ? 'Delta rule with channel-wise decay (state S)' : 'Gated delta rule (state S)', { fill: P.dnT2,
    info: kda ? 'KDA: like the gated delta rule, but the forgetting factor α is a vector (one value per channel) instead of one scalar per head.' : 'Gated delta rule: S ← α·S·(I − β k kᵀ) + β v kᵀ. Decay the state, erase what the key pointed to, write the new value.' });
  arrow(g, [[210, Y + 170], [210, Y + 152]]); box(g, 164, Y + 120, 92, 32, 'RMSNorm', { info: I.norm, cls: 'ts' });
  arrow(g, [[210, Y + 120], [210, Y + 97]]); opNode(g, 210, Y + 84, 'x', I.gate);
  arrow(g, [[xs.G + 46, Y + 414], [xs.G + 46, Y + 263]]); opNode(g, xs.G + 46, Y + 250, 'σ', 'Output gate.');
  txt(g, xs.G + 66, Y + 222, kda ? 'Sigmoid' : 'SiLU', 'ts', 'start'); txt(g, xs.G + 66, Y + 238, 'gate', 'ts', 'start');
  arrow(g, [[xs.G + 46, Y + 237], [xs.G + 46, Y + 84], [223, Y + 84]]);
  arrow(g, [[210, Y + 71], [210, Y + 50]]); L(g, 164, Y + 14); arrow(g, [[210, Y + 14], [210, Y + 4]]);
  return total;
}

/* ---------- state-space: mamba, mamba2 ---------- */
export function ssm(g, m, mx, type) {
  const cap = [`No attention and no KV cache: a fixed state of size ${mx.stateDim || 'N'} per channel${mx.heads ? ` · ${mx.heads} heads` : ''}`, mx.note].filter(Boolean).join('\n');
  const { Y, total } = frame(g, mx.label || (type === 'mamba2' ? 'Mamba-2 block' : 'Mamba block (selective SSM)'), 420, cap);
  box(g, 40, Y + 354, 400, 36, `Linear in-projection${mx.expand ? ` (×${mx.expand})` : ''}`, { fill: P.lin, info: 'Expands the input and splits it into the SSM branch x and the gate branch z.' });
  arrow(g, [[150, Y + 354], [150, Y + 330]]); box(g, 104, Y + 298, 92, 32, 'Conv', { fill: P.ssmT, info: 'Short causal convolution (width 4).' });
  arrow(g, [[150, Y + 298], [150, Y + 274]]); opNode(g, 150, Y + 261, 'σ', 'SiLU activation.');
  arrow(g, [[150, Y + 248], [150, Y + 222]]);
  box(g, 40, Y + 176, 300, 46, 'Selective SSM scan\nΔ, B, C computed from the input', { fill: P.ssmT, info: 'h_t = Ā h_{t−1} + B̄ x_t, y_t = C h_t. Because Δ, B and C depend on the token, the model chooses what to keep and what to forget.', lh: 16, cls: 'ts' });
  arrow(g, [[380, Y + 354], [380, Y + 274]]); opNode(g, 380, Y + 261, 'σ', 'SiLU on the gate branch z.'); txt(g, 400, Y + 232, 'gate z', 'ts', 'start');
  arrow(g, [[380, Y + 248], [380, Y + 128], [203, Y + 128]]);
  arrow(g, [[190, Y + 176], [190, Y + 141]]); opNode(g, 190, Y + 128, 'x', I.gate);
  let top = Y + 115;
  if (type === 'mamba2') { arrow(g, [[190, top], [190, Y + 98]]); box(g, 144, Y + 66, 92, 32, 'RMSNorm', { info: I.norm, cls: 'ts' }); top = Y + 66; }
  arrow(g, [[190, top], [190, Y + 50]]); box(g, 110, Y + 14, 160, 36, 'Linear out-projection', { fill: P.lin, info: I.linear, cls: 'ts' });
  arrow(g, [[190, Y + 14], [190, Y + 4]]);
  arrow(g, [[260, Y + 420], [260, Y + 390]]);
  return total;
}

/* ---------- other fixed-state mixers: lightning, mlstm, conv ---------- */
export function recurrent(g, m, mx, type) {
  const spec = {
    lightning: { title: 'Lightning attention (“linear attention”)', core: 'Linear attention with decay\n(blockwise, no softmax)', info: 'Linear attention: the softmax is dropped so KᵀV can be accumulated into a fixed-size state; lightning attention computes it block by block for speed.', ins: ['Q', 'K', 'V'] },
    mlstm: { title: 'mLSTM block', core: 'C ← f·C + i·k vᵀ\nNormalised read from C with q', info: `A key with ${mx.qkHeadDim} coordinates and a value with ${mx.headDim} coordinates write a matrix by outer product. The query reads that matrix using the normaliser state.`, ins: ['q', 'k', 'v', 'i f'] },
    conv: { title: 'Short-convolution block', core: 'Gated short convolution', info: 'A causal convolution over a few neighbouring tokens, with input-dependent gates.', ins: ['B', 'C', 'x'] },
  }[type] || { title: MIX[type]?.name || type, core: 'Recurrent state update', info: '', ins: ['in'] };
  const cap = ['No KV cache: a fixed-size state carries the past', mx.note].filter(Boolean).join('\n');
  const { Y, total } = frame(g, mx.label || spec.title, 360, cap);
  const n = spec.ins.length, dx = 360 / n;
  const inputs = spec.ins.map((_, i) => 40 + (i + .5) * dx);
  inputs.forEach((x, i) => { L(g, x - 43, Y + 300, 'Linear', I.linear, 86); arrow(g, [[x, Y + 300], [x, Y + 216]]); txt(g, x + 16, Y + 258, spec.ins[i], 'big', 'start'); });
  box(g, 40, Y + 166, 360, 50, spec.core, { fill: P.dnT2, info: spec.info, cls: 'ts', lh: 16 });
  L(g, 432, Y + 300); arrow(g, [[478, Y + 300], [478, Y + 235]]); opNode(g, 478, Y + 222, 'σ', 'Output gate.');
  splitInput(g, 220, Y + 360, Y + 348, [...inputs, 478], Y + 336);
  arrow(g, [[478, Y + 209], [478, Y + 90], [233, Y + 90]]);
  if (type === 'mlstm') {
    arrow(g, [[220, Y + 166], [220, Y + 149]]);
    box(g, 157, Y + 121, 126, 28, 'Multi-head norm', { cls: 'ts', info: 'Normalise each head output before applying the output gate.' });
    arrow(g, [[220, Y + 121], [220, Y + 103]]);
  } else arrow(g, [[220, Y + 166], [220, Y + 103]]);
  opNode(g, 220, Y + 90, 'x', I.gate);
  arrow(g, [[220, Y + 77], [220, Y + 56]]); L(g, 174, Y + 20); arrow(g, [[220, Y + 20], [220, Y + 4]]);
  return total;
}

/* ---------- feed-forward ---------- */
export function moe(g, m) {
  const f = m.arch.ffn.moe, d = m.arch.d, dense = m.L.filter(l => l.ffn === 'dense').length;
  const idx = m.arch.ffn.moe.identity ? ` + ${f.identity} identity (“zero”) experts` : '';
  const cap = [`${fmtInt(f.experts)} routed experts${f.shared ? ` + ${f.shared} shared` : ''}${idx} · ${f.active} routed experts run per token`,
    `${f.sharedHidden ? 'Routed expert' : 'Each expert'}: ${actName(f.act || 'swiglu')} ${fmtInt(f.latent || d)} → ${fmtInt(f.expertHidden)} → ${fmtInt(f.latent || d)}${m.params.active ? ` · active parameters: ${m.params.active} of ${m.params.total}` : ''}`,
    f.sharedHidden && `Shared expert: ${fmtInt(d)} → ${fmtInt(f.sharedHidden)} → ${fmtInt(d)}`,
    f.expertNorm && `Every expert's output passes through its own RMSNorm`,
    f.routerBias && `A balancing bias changes which experts are picked, not their weights${f.routedScale ? `; the weights are scaled by ${f.routedScale}` : ''}`,
    dense && !f.placement ? `${dense} layer${dense > 1 ? 's use' : ' uses'} a dense FFN instead` : '', f.note].filter(Boolean).join('\n');
  const latent = !!f.latent;
  const extra = latent ? 32 : 0;
  const { Y, total } = frame(g, f.label || 'Mixture of experts', 300 + extra, cap);
  const routerTop = Y + 226 + extra, inputY = Y + 287 + extra;
  if (f.shared) {
    arrow(g, [[270, Y + 300 + extra], [270, inputY]], { head: false });
    arrow(g, [[270, inputY], [270, routerTop + 36]]);
  } else arrow(g, [[270, Y + 300 + extra], [270, routerTop + 36]]);
  box(g, 150, routerTop, 240, 36, `${(f.router || 'softmax') === 'hash' ? 'Hash router' : f.router === 'sigmoid' ? 'Sigmoid router' : 'Router'} · top-${f.active} of ${fmtInt(f.experts + (f.identity || 0))}`, { fill: P.moeT,
    info: f.router === 'hash' ? 'Hash routing: the expert is chosen by a fixed hash of the token id rather than a learned score.' : f.router === 'sigmoid' ? 'Router: sigmoid scores for every expert; the top-k are kept and renormalised.' : 'Router: scores every expert for this token and keeps the top-k.' });
  if (latent) {
    pill(g, 205, Y + 218, 130, `↓ latent ${fmtInt(f.latent)}`, '#fff', 'Latent MoE: tokens are projected into a smaller space before the experts and back afterwards, so each expert is cheaper.');
    arrow(g, [[270, routerTop], [270, Y + 240]]);
  }
  const n = Math.min(20, f.experts), x0 = 34, dx = 406 / n, k = Math.min(f.active, n), on = new Set();
  for (let i = 0; i < k; i++) on.add(Math.floor((i + .5) * n / k));
  for (let i = 0; i < n; i++) {
    const x = x0 + i * dx, a = on.has(i);
    if (a) { arrow(g, [[270, latent ? Y + 218 : routerTop], [x + 7, Y + 174]], { head: false, stroke: P.moe, sw: 1.1, op: .8 }); arrow(g, [[x + 7, f.expertNorm ? Y + 112 : Y + 120], [270, Y + 75]], { head: false, stroke: P.moe, sw: 1.1, op: .8 }); }
    box(g, x, Y + 120, 14, 54, '', { fill: a ? P.moe : P.box, rx: 4, sw: 1.1, info: a ? 'An expert chosen for this token: a small feed-forward network.' : 'An idle expert: its weights are not used for this token.' });
    if (f.expertNorm) box(g, x, Y + 112, 14, 6, '', { fill: P.ink, rx: 2, sw: 0, info: 'RMSNorm on this expert’s output.' });
  }
  if (n < f.experts) txt(g, 452, Y + 147, '…', 'big');
  if (f.shared) {
    box(g, 468, Y + 112, 54, 70, 'shared', { fill: P.shared, rx: 6, cls: 'tiny', info: 'Shared expert: runs for every token, alongside the routed ones.' });
    if (f.expertNorm) box(g, 468, Y + 104, 54, 6, '', { fill: P.ink, rx: 2, sw: 0, info: 'RMSNorm on the shared expert’s output.' });
    arrow(g, [[270, inputY], [495, inputY], [495, Y + 182]], { stroke: P.muted });
    arrow(g, [[495, f.expertNorm ? Y + 104 : Y + 112], [495, Y + 62], [283, Y + 62]], { stroke: P.muted });
  }
  opNode(g, 270, Y + 62, '+', 'Weighted sum of the chosen experts (router scores as weights).'); arrow(g, [[270, Y + 49], [270, Y + 10]]);
  return total;
}
export function dense(g, m) {
  const f = m.arch.ffn.dense || {}, d = fmtInt(m.arch.d), h = fmtInt(f.hidden), act = (f.act || m.arch.act || 'gelu').toLowerCase();
  const swiglu = act.includes('glu');
  const { Y, total } = frame(g, 'Feed-forward', 250, [`${d} → ${h} → ${d} · ${actName(act)} · every weight is used for every token`, f.note].filter(Boolean).join('\n'));
  if (swiglu) {
    splitInput(g, 270, Y + 250, Y + 234, [155, 385], Y + 212);
    box(g, 60, Y + 176, 190, 36, `Linear (gate) ${d}→${h}`, { fill: P.lin, info: I.linear, cls: 'ts' }); box(g, 290, Y + 176, 190, 36, `Linear (up) ${d}→${h}`, { fill: P.lin, info: I.linear, cls: 'ts' });
    arrow(g, [[155, Y + 176], [155, Y + 146]]); opNode(g, 155, Y + 133, 'σ', act === 'geglu' ? 'GELU on the gate branch.' : 'SiLU on the gate branch.');
    arrow(g, [[155, Y + 120], [155, Y + 100], [257, Y + 100]]); arrow(g, [[385, Y + 176], [385, Y + 100], [283, Y + 100]]); opNode(g, 270, Y + 100, 'x', 'Element-wise product of the two branches.');
    arrow(g, [[270, Y + 87], [270, Y + 70]]);
  } else {
    arrow(g, [[270, Y + 250], [270, Y + 212]]);
    box(g, 160, Y + 176, 220, 36, `Linear ${d} → ${h}`, { fill: P.lin, info: I.linear });
    arrow(g, [[270, Y + 176], [270, Y + 146]]); box(g, 220, Y + 112, 100, 34, actName(act), { rx: 17, info: 'Non-linearity.' }); arrow(g, [[270, Y + 112], [270, Y + 70]]);
  }
  box(g, 160, Y + 34, 220, 36, `Linear ${h} → ${d}`, { fill: P.lin, info: I.linear }); arrow(g, [[270, Y + 34], [270, Y + 10]]);
  return total;
}

/* ---------- residual stream variants ---------- */
export function residual(g, m) {
  const a = m.arch, n = a.residualStreams || 4, kind = a.residual;
  if (kind === 'learned blend') {
    // One stream; the branch output b and the incoming stream h are weighted per hidden dimension.
    const { Y, total } = frame(g, 'Learned residual blend', 300, [
      'A learned weight s per hidden dimension gives g = σ(s)',
      'New stream = g × b + √(1 − g²) × h, with b the normalised branch output and h the incoming stream',
      a.residualFP32 && 'The residual stream is kept in FP32'].filter(Boolean).join('\n'));
    arrow(g, [[120, Y + 290], [120, Y + 163]]);
    txt(g, 132, Y + 272, 'incoming stream h', 'ts', 'start');
    opNode(g, 120, Y + 150, 'x', 'The incoming stream is scaled by √(1 − g²), per hidden dimension.');
    txt(g, 103, Y + 154, '√(1 − g²)', 'ts', 'end');
    arrow(g, [[440, Y + 290], [440, Y + 270]]);
    box(g, 360, Y + 234, 160, 36, 'Attention or FFN', { fill: P.attnT, cls: 'ts', info: 'The sub-layer, with RMSNorm on its input.' });
    arrow(g, [[440, Y + 234], [440, Y + 214]]);
    box(g, 385, Y + 186, 110, 28, 'RMSNorm', { cls: 'ts', info: 'Normalises the branch output before it is blended in.' });
    arrow(g, [[440, Y + 186], [440, Y + 163]]);
    txt(g, 452, Y + 176, 'b', 'ts', 'start');
    opNode(g, 440, Y + 150, 'x', 'The normalised branch output is scaled by g, per hidden dimension.');
    txt(g, 457, Y + 154, 'g', 'ts', 'start');
    box(g, 200, Y + 130, 140, 40, 'g = σ(s)\nper dimension', { fill: P.cacheT, cls: 'ts', lh: 16, info: a.residualNote || 'One learned gate value per hidden dimension.' });
    arrow(g, [[200, Y + 150], [133, Y + 150]], { dash: '4 4', stroke: P.muted });
    arrow(g, [[340, Y + 150], [427, Y + 150]], { dash: '4 4', stroke: P.muted });
    arrow(g, [[120, Y + 137], [120, Y + 70], [257, Y + 70]]);
    arrow(g, [[440, Y + 137], [440, Y + 70], [283, Y + 70]]);
    opNode(g, 270, Y + 70, '+', 'The two weighted terms are added to form the new stream.');
    arrow(g, [[270, Y + 57], [270, Y + 12]]);
    txt(g, 282, Y + 34, a.residualFP32 ? 'new stream · FP32' : 'new stream', 'ts', 'start');
    return total;
  }
  if (kind === 'geodesic' || kind === 'ngpt' || kind === 'scaled') {
    const spec = {
      geodesic: { title: 'GeoNorm spherical update', op: 'Geodesic step\non the sphere', left: 'incoming vector h\n(unit sphere)', right: 'sub-layer update' },
      ngpt: { title: 'nGPT spherical interpolation', op: 'Learned step α\ntoward branch', left: 'incoming vector h\n(L2 normalised)', right: 'L2-normalised\nbranch output' },
      scaled: { title: 'Learned affine residual scaling', op: 'Scaled carry\n+ scaled branch', left: 'per-channel\naffine carry', right: 'per-channel\naffine branch' },
    }[kind];
    const { Y, total } = frame(g, a.residualLabel || spec.title, 220, a.residualNote || spec.title);
    box(g, 40, Y + 150, 175, 42, spec.left, { fill: P.lin, cls: 'ts', lh: 15, info: a.residualNote });
    box(g, 325, Y + 150, 175, 42, spec.right, { fill: P.attnT, cls: 'ts', lh: 15, info: a.residualNote });
    arrow(g, [[127, Y + 150], [127, Y + 98], [180, Y + 98]]);
    arrow(g, [[412, Y + 150], [412, Y + 98], [360, Y + 98]]);
    box(g, 180, Y + 76, 180, 44, spec.op, { fill: P.cacheT, cls: 'ts', lh: 16, info: a.residualNote });
    arrow(g, [[270, Y + 76], [270, Y + 16]]);
    txt(g, 282, Y + 42, 'updated stream', 'ts', 'start');
    return total;
  }
  if (kind === 'attnres') {
    const groups = a.residualGroups || 8;
    const { Y, total } = frame(g, 'Block attention residuals', 300, [`The plain “x + f(x)” skip is replaced: each block reads a learned, attention-weighted mix`, `of the outputs of earlier block groups (${groups} groups)`, a.residualNote].filter(Boolean).join('\n'));
    for (let i = 0; i < groups; i++) { const y = Y + 250 - i * 26; box(g, 40, y, 150, 20, `group ${i + 1}`, { fill: i === groups - 1 ? P.attnT : P.lin, rx: 5, cls: 'tiny', sw: 1 }); arrow(g, [[190, y + 10], [300, Y + 140]], { head: false, stroke: P.accent, sw: .9 + (i / groups) * 1.4, op: .35 + .6 * (i / groups) }); }
    box(g, 300, Y + 118, 200, 44, 'Attention over\nearlier block outputs', { fill: P.attnT, cls: 'ts', lh: 16, info: 'A small attention step chooses how much of each earlier block output to carry forward, instead of always adding everything.' });
    arrow(g, [[400, Y + 118], [400, Y + 40]]); txt(g, 410, Y + 70, 'input to next block', 'ts', 'start');
    return total;
  }
  const { Y, total } = frame(g, kind === 'ihc' ? 'Identity Hyper-Connections' : kind === 'mhc' ? 'Manifold-constrained hyper-connections (mHC)' : kind === 'gated' ? 'Gated residual branches' : 'Hyper-connections', 300,
    [kind === 'ihc' ? `${n} residual streams carry forward independently` : kind === 'gated' ? `${n} parallel residual branches; a learned gate reads from them and writes back` : `${n} parallel residual streams instead of one; learned matrices read from, write to and mix them`, kind === 'mhc' ? 'Each row and column sums to one. The mixing step takes a weighted average of the streams.' : '', a.residualNote].filter(Boolean).join('\n'));
  const w = 62 + (n - 1) * Math.min(34, 170 / Math.max(1, n - 1));
  const right = 40 + w, parts = kind === 'gated' ? [150, 70] : [214, 150, 70];
  for (let i = 0; i < n; i++) {
    const x = 70 + i * (w - 62) / Math.max(1, n - 1);
    let from = Y + 290;
    for (const top of parts) {
      arrow(g, [[x, from], [x, Y + top + 30]], { stroke: P.muted, head: false });
      from = Y + top;
    }
    arrow(g, [[x, from], [x, Y + 14]], { stroke: P.muted });
  }
  if (kind !== 'gated') box(g, 40, Y + 214, w, 30, kind === 'ihc' ? 'H_res · identity' : 'H_res · mix streams', { fill: P.cacheT, cls: 'tiny', info: kind === 'ihc' ? a.residualNote : 'Stream-mixing matrix applied to the residual streams.' });
  box(g, 40, Y + 150, w, 30, kind === 'gated' ? 'gated read' : 'H_pre · read', { fill: P.lin, cls: 'tiny', info: 'Combines the streams into one input for the sub-layer.' });
  box(g, 330, Y + 132, 160, 66, 'Attention\nor FFN', { fill: P.attnT, info: 'The usual sub-layer.', lh: 17 });
  arrow(g, [[right, Y + 165], [330, Y + 165]]);
  box(g, 40, Y + 70, w, 30, kind === 'gated' ? 'scalar writes' : 'H_post · write', { fill: P.lin, cls: 'tiny', info: 'Spreads the sub-layer output back over the streams.' });
  arrow(g, [[410, Y + 132], [410, Y + 85], [right, Y + 85]]);
  return total;
}

/* ---------- looped depth ---------- */
export function loop(g, m) {
  const lp = m.arch.loop, sp = loopSpan(m), N = m.nLayers;
  if (!sp.whole) {
    // Only a range of layers repeats: the layers before and after it run once.
    const { Y, total } = frame(g, 'Looped depth', 280, [`Layers ${sp.start + 1}–${sp.end} are applied ${times(sp.passes)} and the others once: ${sp.apps} block applications, ${N} sets of weights`, lp.note].filter(Boolean).join('\n'));
    const rows = [...(sp.start ? [0, 0] : []), 1, 1, 1, ...(sp.end < N ? [2, 2] : [])], y = i => Y + 206 - i * 24;
    rows.forEach((kind, i) => box(g, 190, y(i), 180, 18, '', { fill: kind === 1 ? P.attnT : P.lin, rx: 4, sw: 1 }));
    const mid = kind => { const ix = rows.map((k, i) => k === kind ? i : -1).filter(i => i >= 0); return (y(ix[0]) + y(ix.at(-1)) + 18) / 2 + 5; };
    if (sp.start) txt(g, 178, mid(0), `layers 1–${sp.start} · once`, 'ts', 'end');
    txt(g, 178, mid(1), `layers ${sp.start + 1}–${sp.end}`, 'ts', 'end');
    if (sp.end < N) txt(g, 178, mid(2), `layers ${sp.end + 1}–${N} · once`, 'ts', 'end');
    const top = y(rows.lastIndexOf(1)) + 9, bottom = y(rows.indexOf(1)) + 9;
    arrow(g, [[280, Y + 262], [280, y(0) + 18]]);
    arrow(g, [[280, y(rows.length - 1)], [280, Y + 26]]);
    pathArrow(g, `M 370 ${top} C 440 ${top}, 440 ${bottom}, 370 ${bottom}`, { stroke: P.accent, sw: 2 });
    txt(g, 432, (top + bottom) / 2 + 7, `× ${sp.passes}`, 'big', 'start');
    return total;
  }
  const { Y, total } = frame(g, 'Looped depth', 280, [`The same ${N}-layer stack is applied ${lp.passes} times (${N * lp.passes} block applications, ${N} sets of weights)`, lp.note].filter(Boolean).join('\n'));
  for (let i = 0; i < 5; i++) box(g, 150, Y + 190 - i * 24, 180, 18, '', { fill: P.attnT, rx: 4, sw: 1 });
  txt(g, 140, Y + 150, `${N} shared layers`, 'ts', 'end');
  arrow(g, [[240, Y + 262], [240, Y + 208]]);
  pathArrow(g, `M 330 ${Y + 103} C 420 ${Y + 103}, 420 ${Y + 199}, 330 ${Y + 199}`, { stroke: P.accent, sw: 2 });
  txt(g, 412, Y + 150, `× ${lp.passes} passes`, 'big', 'start');
  if (lp.exitGate) { box(g, 190, Y + 40, 100, 34, 'exit gate', { fill: P.cacheT, rx: 17, info: 'A learned gate decides after each pass whether to stop early.' }); arrow(g, [[240, Y + 94], [240, Y + 74]]); }
  arrow(g, [[240, Y + (lp.exitGate ? 40 : 94)], [240, Y + 26]]);
  return total;
}

/* ---------- compressed attention (DeepSeek V4 CSA / HCA) ---------- */
function sharedEncoderAttention(g, m, mx, type) {
  const { full, reindex } = mx.encoderKV;
  const top = `top-${fmtInt(mx.topk)}`;
  const { Y, total } = frame(g, 'CSA2 · shared global KV', 300,
    'Decoder block numbers start at 1. All blocks use the same global KV and keep their own local window.');
  box(g, 30, Y + 38, 480, 42, `Sparse attention · ${top} + last ${mx.swa} tokens`, { fill: mixTint(type), info: I.sdpa });
  const modes = [
    { label: 'Full\nProject KV + indexer K', blocks: `Block ${full}`, info: `Projects shared global KV and indexer K from the final encoder states, then selects the initial ${top} and builds the candidate pool.` },
    { label: `Reindex\nSelect a new ${top}`, blocks: `Blocks ${reindex.join(', ')}`, info: `Reads shared global KV and indexer K. Scores the shared candidate pool with a new indexer query and selects a new ${top}.` },
    { label: `Reuse\nRead the latest ${top}`, blocks: 'All other blocks', info: `Reads shared global KV and the latest ${top} selection from a Full or Reindex block.` },
  ];
  modes.forEach(({ label, blocks, info }, i) => {
    const x = 30 + 164 * i, center = x + 76;
    arrow(g, [[center, Y + 140], [center, Y + 80]]);
    box(g, x, Y + 140, 152, 70, `${label}\n${blocks}`, { fill: P.sparseT, cls: 'ts', info });
  });
  arrow(g, [[106, Y + 252], [106, Y + 210]]);
  box(g, 30, Y + 252, 152, 32, 'Final encoder states', { fill: P.encT, cls: 'ts', info: `The last of the ${m.arch.encoder.layers} causal encoder blocks supplies the states for the Full block's global KV projection.` });
  return total;
}

export function compressed(g, m, mx, type) {
  if (mx.encoderKV) return sharedEncoderAttention(g, m, mx, type);
  const sparse = !!mx.topk;
  const cap = [`One cached entry of ${mx.headDim} values per ${mx.compress} tokens (shared K/V, ${mx.kvHeads || 1} head) · ${mx.heads} query heads`,
    sparse ? `An indexer scores the compressed blocks; each query reads the top-${fmtInt(mx.topk)}` : 'Every query reads all compressed entries',
    mx.swa ? `Plus an uncompressed branch over the last ${mx.swa} tokens` : '', mx.note].filter(Boolean).join('\n');
  const { Y, total } = frame(g, mx.label || 'Compressed attention', 400, cap);
  const perTile = Math.max(1, mx.compress / 16);
  for (let i = 0; i < 16; i++) box(g, 30 + i * 22, Y + 352, 18, 26, '', { fill: P.lin, rx: 3, sw: 1, info: `Each tile represents ${perTile} input position${perTile === 1 ? '' : 's'}.` });
  txt(g, 390, Y + 365, perTile > 1 ? `${perTile} tokens per tile` : 'past tokens', 'ts', 'start');
  const per = Math.min(16, mx.compress), groups = Math.max(1, Math.round(16 / per));
  for (let k = 0; k < groups; k++) {
    const first = 39 + k * per * 22, last = first + (per - 1) * 22, center = (first + last) / 2;
    if (per > 1) {
      for (let i = 0; i < per; i++) {
        const x = first + i * 22;
        arrow(g, [[x, Y + 352], [x, Y + 340]], { head: false, sw: 1 });
      }
      arrow(g, [[first, Y + 340], [last, Y + 340]], { head: false });
    }
    arrow(g, [[center, Y + (per > 1 ? 340 : 352)], [center, Y + 300]]);
  }
  box(g, 30, Y + 262, 352, 38, `Compressor · one entry every ${mx.compress} tokens`, { fill: P.mlaT, cls: 'ts', info: 'Learned weights merge a block of consecutive key/value vectors into one entry.' });
  const entryWidth = 352 / groups;
  for (let k = 0; k < groups; k++) {
    const x = 30 + k * entryWidth, center = x + entryWidth / 2;
    box(g, x + 6, Y + 214, entryWidth - 12, 26, '', { fill: P.mla, rx: 4, info: 'Compressed KV entry: this is what is cached.' });
    arrow(g, [[center, Y + 262], [center, Y + 240]]);
    if (groups > 1 || sparse) arrow(g, [[center, Y + 214], [center, Y + 197]], { head: false, sw: 1 });
  }
  pill(g, 392, Y + 216, 60, 'cached');
  if (groups > 1 || sparse) arrow(g, [[30 + entryWidth / 2, Y + 197], [sparse ? 467 : 382 - entryWidth / 2, Y + 197]], { head: false });
  if (sparse) {
    box(g, 402, Y + 150, 130, 36, `Indexer → top-${fmtInt(mx.topk)}`, { fill: P.sparseT, cls: 'ts', info: 'A cheap scoring pass picks which compressed blocks each query reads.' });
    arrow(g, [[467, Y + 197], [467, Y + 186]]);
    arrow(g, [[402, Y + 158], [382, Y + 158]]);
  }
  arrow(g, [[206, Y + (groups > 1 || sparse ? 197 : 214)], [206, Y + 166]]);
  if (mx.swa) {
    box(g, 402, Y + 98, 120, 32, `+ last ${mx.swa} tokens`, { fill: P.winT, cls: 'ts', info: 'An uncompressed sliding window keeps exact detail for recent tokens.' });
    arrow(g, [[402, Y + 114], [382, Y + 138]], { stroke: P.win });
  }
  box(g, 30, Y + 126, 352, 40, `Attention · ${mx.heads} heads`, { fill: mixTint(type), info: I.sdpa });
  arrow(g, [[206, Y + 126], [206, Y + 70]]); L(g, 160, Y + 34); arrow(g, [[206, Y + 34], [206, Y + 10]]);
  return total;
}

export const MIXER_PANEL = { mha: attention, mqa: attention, gqa: attention, gated: attention, swa: attention, xsa: attention, sparse: attention,
  cca: attention, chunk: attention, dtpa: attention, mla, dsa: mla, csa: compressed, deltanet: delta, kda: delta, mamba: ssm, mamba2: ssm, mamba3: ssm, lightning: recurrent, mlstm: recurrent, conv: recurrent, liv: recurrent, enc: attention };
