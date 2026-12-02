// Data layer: loading, layer expansion and derived numbers shared by the 2D and 3D views.

export const MIX = {
  mha:       { name: 'Multi-head attention',        short: 'MHA',      fam: 'attn',   color: 0x4361ee },
  mqa:       { name: 'Multi-query attention',       short: 'MQA',      fam: 'attn',   color: 0x4361ee },
  gqa:       { name: 'Grouped-query attention',     short: 'GQA',      fam: 'attn',   color: 0x4361ee },
  gated:     { name: 'Gated attention',             short: 'Gated',    fam: 'attn',   color: 0x4361ee },
  xsa:       { name: 'Exclusive self-attention',    short: 'XSA',      fam: 'attn',   color: 0x4361ee },
  swa:       { name: 'Sliding-window attention',    short: 'SWA',      fam: 'window', color: 0x45a6f0 },
  mla:       { name: 'Multi-head latent attention', short: 'MLA',      fam: 'latent', color: 0x8a5cf6 },
  dsa:       { name: 'MLA + sparse attention',      short: 'MLA·DSA',  fam: 'sparse', color: 0x6a4ee0 },
  sparse:    { name: 'Sparse attention',            short: 'Sparse',   fam: 'sparse', color: 0x6a4ee0 },
  csa:       { name: 'Compressed attention',        short: 'CSA',      fam: 'latent', color: 0xa86cf2 },
  deltanet:  { name: 'Gated DeltaNet',              short: 'DeltaNet', fam: 'linear', color: 0x1f9d72 },
  kda:       { name: 'Kimi Delta Attention',        short: 'KDA',      fam: 'linear', color: 0x13a89b },
  lightning: { name: 'Lightning attention',         short: 'Lightning',fam: 'linear', color: 0x2fae6a },
  mamba:     { name: 'Selective SSM (Mamba)',       short: 'Mamba',    fam: 'linear', color: 0x77a63a },
  mamba2:    { name: 'Mamba-2',                     short: 'Mamba-2',  fam: 'linear', color: 0x77a63a },
  mlstm:     { name: 'mLSTM',                       short: 'mLSTM',    fam: 'linear', color: 0x5a9a62 },
  conv:      { name: 'Short convolution block',     short: 'Conv',     fam: 'linear', color: 0x8fb04a },
  liv:       { name: 'Double-gated LIV convolution', short: 'LIV', fam: 'linear', color: 0x8fb04a },
  cca:       { name: 'Compressed convolutional attention', short: 'CCA', fam: 'attn', color: 0x6554c4 },
  chunk:     { name: 'Chunked attention', short: 'Chunked', fam: 'window', color: 0x45a6f0 },
  mamba3:    { name: 'Mamba-3', short: 'Mamba-3', fam: 'linear', color: 0x77a63a },
  dtpa:      { name: 'Differential tensor-product attention', short: 'Diff. TPA', fam: 'attn', color: 0x635cc9 },
  enc:       { name: 'Encoder layer',               short: 'Encoder',  fam: 'enc',    color: 0x7d8bb0 },
};

export const FAMILY_LABEL = { attn: 'Full attention', window: 'Sliding window', latent: 'Latent / compressed', sparse: 'Sparse attention', linear: 'Fixed-state (linear / SSM)', enc: 'Encoder' };
export const ARCH_FAMILY = { dense: 'Dense', moe: 'Mixture of experts', hybrid: 'Hybrid', recurrent: 'Recurrent', looped: 'Looped', encdec: 'Encoder-decoder' };

export const COLORS = {
  ffn: 0xddd6c6, expert: 0xf2efe8, expertOn: 0xff5a36, shared: 0xb2a487, embed: 0x23232b,
  cache: 0xe9b949, state: 0x13734f, mtp: 0xff9f80, token: 0xff5a36, proj: 0xb8c2dc, gate: 0xf59f00, white: 0xffffff,
};
export const actName = a => ({ geglu: 'GeGLU', swiglu: 'SwiGLU', 'situ-glu': 'SiTU-GLU', relu2: 'ReLU²', gelu: 'GELU', relu: 'ReLU', silu: 'SiLU' }[(a || '').toLowerCase()] || (a || '').toUpperCase());
export const multiStream = a => ['mhc', 'hc', 'ihc', 'gated'].includes(a.residual);
export const normName = a => a.norm === 'l2' ? 'L2 norm' : a.norm === 'geonorm' ? 'GeoNorm' : (a.norm || 'rmsnorm').toLowerCase().includes('layer') ? 'LayerNorm' : 'RMSNorm';
// Where the normalisation sits: pre = on the sub-layer input; reordered = on the sub-layer output, before the add;
// post = on the stream, after the add; sandwich = on both the input and the output of each sub-layer.
export const NORM_PLACE = { geodesic: 'geodesic update at each residual merge', gatedRead: 'normalisation within the gated residual read', pre: 'pre-norm', reordered: 'on each sub-layer output, before the add', post: 'post-norm, after the residual add', sandwich: 'before and after each sub-layer' };
export const normPlace = a => NORM_PLACE[a.normPlacement] ? a.normPlacement : 'pre';
// Short name of one of a model's mixers; `tag` tells apart two mixers of the same type (CSA / HCA).
export const mixTag = (m, key) => { const mx = m.arch.mixers[key] || {}; return mx.tag || MIX[mx.type || key]?.short || key; };

// CSA2 uses one-based block numbers within the decoder.
export function csa2Mode(mixer, block) {
  const { full, reindex } = mixer.encoderKV;
  if (block === full) return 'Full';
  return reindex.includes(block) ? 'Reindex' : 'Reuse';
}
// 3D length of a KV-cache rod: one scene unit per 8 KiB cached per token, the same in every view of every model.
export const KV_UNIT = 1 / 8192, kvLen = bytes => bytes * KV_UNIT;
export const hex = n => '#' + n.toString(16).padStart(6, '0');

let cache = null;
export async function loadData() {
  if (cache) return cache;
  const [models, chapters] = await Promise.all([
    fetch('data/models.json?v=20261202f').then(r => r.json()),
    fetch('data/chapters.json?v=20261202f').then(r => r.json()),
  ]);
  models.sort((a, b) => a.date.localeCompare(b.date));
  for (const m of models) prepare(m);
  cache = { models, chapters, byId: Object.fromEntries(models.map(m => [m.id, m])) };
  return cache;
}

// Expand the run-length layer description into one entry per layer and cache derived values.
export function prepare(m) {
  const a = m.arch, out = [];
  const push = seg => { for (let k = 0; k < (seg.n || 1); k++) out.push({ mix: seg.mix, ffn: seg.ffn || 'dense', shortcut: seg.shortcut }); };
  for (const seg of a.layers) {
    if (seg.unit) for (let r = 0; r < seg.repeat; r++) seg.unit.forEach(push);
    else push(seg);
  }
  out.forEach((l, i) => { l.i = i; l.mixer = a.mixers[l.mix] || { type: l.mix }; l.type = l.mixer.type || l.mix; });
  let sourceLayer = 1;
  for (const l of out) {
    l.sourceStart = sourceLayer;
    l.sourceEnd = sourceLayer + (a.separateFfnLayers && l.ffn === 'moe' ? 1 : 0);
    sourceLayer = l.sourceEnd + 1;
  }
  m.L = out;
  m.nLayers = out.length;
  const sp = loopSpan(m);
  for (const l of out) l.visits = sp && l.i >= sp.start && l.i < sp.end ? sp.passes : 1;
  m.mixTypes = [...new Set(out.map(l => l.type))];
  m.mixKeys = [...new Set(out.map(l => l.mix))];
  m.ffnTypes = [...new Set(out.map(l => l.ffn))];
  // A pass that keeps its own cache counts in full; with `kvWindow` the later passes cache only their last tokens.
  m.kvPerToken = out.reduce((s, l) => s + kvBytes(l.mixer, l.type) * (a.loop?.kvWindow ? 1 : l.visits), 0);
  m.year = +m.date.slice(0, 4);
  return m;
}

// A looped model applies layers [start, end) of its stack `passes` times; with no range the whole stack loops.
// Positions are zero-based and `end` is exclusive, as in the released configurations.
export function loopSpan(m) {
  const lp = m.arch.loop;
  if (!lp) return null;
  const start = lp.start ?? 0, end = lp.end ?? m.nLayers, n = end - start;
  return { start, end, n, passes: lp.passes, whole: n === m.nLayers, apps: m.nLayers + n * (lp.passes - 1) };
}

export function denseWidth(m, layerIndex) {
  const f = m.arch.ffn.dense;
  return f?.wideFrom && layerIndex + 1 >= f.wideFrom ? f.wideHidden : f?.hidden;
}

export function kvBytes(mx, type = mx.type) {
  if (mx.sourceBlock != null) return 0;
  if (mx.kvBytes != null) return mx.kvBytes;
  const fam = MIX[type]?.fam;
  if (fam === 'linear') return 0;
  if (type === 'mla' || type === 'dsa' || type === 'csa') return ((mx.latent || 0) + (mx.ropeDim || 0)) * 2;
  const kvh = mx.kvHeads ?? mx.heads ?? 1, hd = mx.headDim || 64;
  return 2 * kvh * hd * 2;
}

// Total KV cache (bytes, bf16) after `tokens` tokens; window layers stop growing at their window.
export function cacheAt(m, tokens) {
  let s = 0;
  for (const l of m.L) {
    const b = kvBytes(l.mixer, l.type);
    const group = l.mixer.compress || 1;
    const span = l.type === 'chunk' && tokens > 0 ? (tokens - 1) % l.mixer.window + 1 : Math.min(tokens, l.mixer.window || tokens);
    const stored = Math.floor(span / group) * group;
    const kvWindow = m.arch.loop?.kvWindow;
    s += stored * b + ((l.visits || 1) - 1) * (kvWindow ? Math.min(span, kvWindow) : stored) * b;
  }
  return s;
}

export function cacheEstimate(m, tokens) {
  const upperBound = m.L.some(l => l.type === 'swa' && !l.mixer.window);
  return (upperBound ? '≤ ' : '') + fmtBytes(cacheAt(m, tokens));
}

export function kvPerTokenText(m) {
  if (m.arch.kvNote) return m.arch.kvNote;
  const lin = m.mixTypes.some(t => MIX[t]?.fam === 'linear');
  if (m.kvPerToken === 0 && lin) return '0 B (fixed-size state only)';
  const allWin = m.L.length > 0 && m.L.every(l => l.mixer.window);
  const someWin = !allWin && m.L.some(l => l.mixer.window);
  let s = fmtBytes(m.kvPerToken);
  if (lin) s += ' + fixed state';
  if (allWin) s += ` (capped at ${fmtInt(Math.max(...m.L.map(l => l.mixer.window)))} tokens)`;
  else if (someWin) s += ' (before local windows cap)';
  const lp = m.arch.loop;
  if (lp?.kvWindow) s += ` + a ${fmtInt(lp.kvWindow)}-token window for ${lp.passes > 2 ? 'each later pass' : 'the second pass'}`;
  return s;
}

export function chaptersForModel(m, chapters) {
  const a = m.arch;
  const match = {
    'self-attention': m.mixTypes.includes('mha'),
    'position': a.pos === 'nope' || a.pos?.includes('partial') || a.pos === 'sinusoidal' || a.pos === 'learned-absolute' || /NoPE/.test(a.posLabel || '') || m.L.some(l => l.mixer.pos === 'NoPE'),
    'kv-sharing': m.mixTypes.some(t => ['gqa', 'mqa'].includes(t)) || m.L.some(l => l.mixer.kvHeads && l.mixer.kvHeads < l.mixer.heads),
    'mla': m.mixTypes.some(t => ['mla', 'dsa'].includes(t)),
    'sliding-window': m.mixTypes.includes('swa') || m.L.some(l => l.mixer.window),
    'moe': !!a.ffn.moe,
    'linear-hybrid': m.mixTypes.some(t => MIX[t]?.fam === 'linear'),
    'mtp': !!a.mtp || !!a.drafterMTP,
    'sparse-attention': m.mixTypes.some(t => ['sparse', 'dsa'].includes(t)) || m.L.some(l => l.mixer.topk),
    'residual-stream': !!(a.residual && a.residual !== 'standard'),
    'looped': !!a.loop,
    'compressed-memory': m.mixTypes.includes('csa') || !!a.encoder,
  };
  return chapters.filter(c => c.models?.includes(m.id) || match[c.id]);
}

export function modelsForChapter(c, models) {
  const byId = Object.fromEntries(models.map(m => [m.id, m]));
  const curated = (c.models || []).map(id => byId[id]).filter(Boolean);
  const seen = new Set(curated.map(m => m.id));
  const extra = models.filter(m => !seen.has(m.id) && chaptersForModel(m, [c]).length > 0);
  return [...curated, ...extra];
}

export function fmtBytes(b) {
  if (b >= 1024 ** 3) return (b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 0 : 1) + ' GiB';
  if (b >= 1024 ** 2) return (b / 1024 ** 2).toFixed(b >= 10 * 1024 ** 2 ? 0 : 1) + ' MiB';
  if (b >= 1024) return (b / 1024).toFixed(b % 1024 ? 1 : 0) + ' KiB';
  return b + ' B';
}
export const fmtInt = n => n == null ? '–' : Number(n).toLocaleString('en-US');
export function fmtCtx(n) {
  if (!n) return '–';
  if (n >= 1048576 && n % 1048576 === 0) return (n / 1048576) + 'M';
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 ? 1 : 0) + 'M';
  if (n >= 1024 && n % 1024 === 0) return (n / 1024) + 'K';
  return fmtInt(n);
}
export const fmtDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

// A short, human description of the layer layout, e.g. "12 × [3 DeltaNet + 1 Gated]".
export function layoutText(m) {
  if (m.arch.ffn.moe?.placement === 'shortcut') return `${m.nLayers / 2} × [MLA + dense FFN, MLA + dense FFN], with one parallel MoE per pair`;
  return m.arch.layers.map(seg => {
    const one = s => `${s.n > 1 ? s.n + ' ' : ''}${mixTag(m, s.mix)}${s.ffn === 'moe' ? '·MoE' : ''}`;
    return seg.unit ? `${seg.repeat} × [${seg.unit.map(one).join(' + ')}]` : one(seg);
  }).join(', then ');
}

export function layerCount(m) {
  const a = m.arch;
  if (a.layersNote) return a.layersNote;
  if (a.encoder) return `${m.nLayers} decoder + ${a.encoder.layers} encoder`;
  const sp = loopSpan(m);
  if (sp) return sp.whole ? `${m.nLayers} layers × ${sp.passes} passes` : `${m.nLayers} layers; ${loopRange(sp)} run ${times(sp.passes)} (${sp.apps} applications)`;
  return String(m.nLayers);
}
// Layer numbers are shown one-based, as in the layer pattern of the 2D figure.
export const loopRange = sp => `${sp.start + 1}–${sp.end}`;
export const times = n => n === 2 ? 'twice' : `${n} times`;
export const contextText = m => m.arch.ctxLabel?.replace(/\*/g, '').replace(/\n/g, ' ') || fmtCtx(m.arch.ctx) + ' tokens';
export const cacheScope = 'Estimated main decoder KV payload in bf16, per sequence. Window layers saturate at their stated span. Looped layers count every pass that keeps its own cache. Figures exclude recurrent state, cross-attention, indexers and auxiliary local buffers.';

// Zero-based positions in the chapter examples, including the current query.
export function exampleKeys(row, kind) {
  const keys = Array.from({ length: row + 1 }, (_, i) => i);
  if (kind === 'window') return keys.slice(-4);
  if (kind === 'sparse' && keys.length > 3) return [0, Math.floor(row / 2), row];
  return keys;
}
