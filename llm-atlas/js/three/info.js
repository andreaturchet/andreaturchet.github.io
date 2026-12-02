// Hover texts for the 3D views, derived from the model data.
import { MIX, kvBytes, fmtBytes, fmtInt, actName, denseWidth, csa2Mode } from '../data.js';

function heads(mx) {
  const h = mx.heads, kv = mx.kvHeads ?? h;
  if (!h) return '';
  if (kv === h) return `${h} heads, each with its own keys and values.`;
  if (kv === 1) return `${h} query heads share a single key/value head (MQA).`;
  return `${h} query heads share ${kv} key/value heads (GQA).`;
}

export function mixerInfo(m, l) {
  const mx = l.mixer, t = l.type, fam = MIX[t]?.fam, kv = kvBytes(mx, t);
  const title = `Layer ${l.sourceStart ?? l.i + 1} · ${mx.label || MIX[t]?.name || t}`;
  if (mx.encoderKV) {
    const mode = csa2Mode(mx, l.i + 1), top = `top-${fmtInt(mx.topk)}`;
    const text = {
      Full: `Projects global KV and indexer K from the final encoder states, then selects the initial ${top} and builds the shared candidate pool.`,
      Reindex: `Reads shared global KV and indexer K, then scores the shared candidate pool to select a new ${top}.`,
      Reuse: `Reads shared global KV and the latest ${top} selection without running the indexer.`,
    };
    return { t: `Decoder block ${l.i + 1} · CSA2 ${mode}`, b: `${text[mode]} This block also keeps a ${mx.swa}-token local window.` };
  }
  if (mx.steps) {
    return { t: title, b: mx.steps.join(' → ') + '. ' + (mx.note || '') };
  }
  let b = '';
  if (fam === 'linear') b = `No growing cache: a fixed-size state carries the past, so this layer costs the same at token 10 or 200,000.`;
  else if (t === 'csa') b = `Keys and values of every ${mx.compress} tokens are merged into one ${mx.headDim}-value entry, which is what gets cached (≈${fmtBytes(kv)} per token).` + (mx.topk ? ` An indexer picks the top-${fmtInt(mx.topk)} blocks to read.` : ' All compressed entries are read.') + (mx.swa ? ` A ${mx.swa}-token uncompressed window keeps recent detail.` : '');
  else if (t === 'mla' || t === 'dsa') b = `${mx.heads ? mx.heads + ' query heads, but k' : 'K'}eys and values are rebuilt from a ${mx.latent}-dim latent${mx.ropeDim ? ` (+ a ${mx.ropeDim}-dim RoPE key)` : ''}: ${fmtBytes(kv)} cached per token.` + (t === 'dsa' ? ` An indexer picks the top-${fmtInt(mx.topk || 2048)} past tokens to read.` : '');
  else b = `${heads(mx)} Caches ${fmtBytes(kv)} per token${mx.window ? `, but only for the last ${fmtInt(mx.window)} tokens` : ''}.` + (t === 'sparse' ? ` All of it is kept, but each query reads only the top ${fmtInt(mx.topk || 2048)} tokens picked by an indexer.` : '') + (mx.gate ? ' A sigmoid gate scales the output.' : '') + (mx.sink ? ' Learned attention sinks.' : '');
  if (mx.reuseIndex) b = `This block reuses the previous indexer's chosen positions and computes its own attention weights. Its per-token MLA payload is ${fmtBytes(kv)}.`;
  if (mx.note) b += ' ' + mx.note;
  if (mx.blurb) b += ' ' + mx.blurb;
  return { t: title, b };
}
export function ffnInfo(m, l) {
  if (l.ffn === 'moe') {
    const f = m.arch.ffn.moe;
    return { t: `Layer ${l.sourceEnd ?? l.i + 1} · Mixture of experts`, b: `${fmtInt(f.experts)} experts${f.shared ? ` + ${f.shared} shared (darker strip)` : ''}. The router sends each token to ${f.active}; lit tiles show one example selection.` };
  }
  const f = m.arch.ffn.dense || {};
  return { t: `Layer ${l.i + 1} · Feed-forward`, b: `${fmtInt(m.arch.d)} → ${fmtInt(denseWidth(m, l.i))} → ${fmtInt(m.arch.d)}, ${actName(f.act || m.arch.act || 'gelu')}. Every weight runs for every token.` };
}
export const cacheInfo = (l, b) => ({ t: 'KV cache per token', b: `This layer stores ${fmtBytes(b)} for every token${l.mixer.window ? ` (only the last ${fmtInt(l.mixer.window)})` : ''}. Rod length is to scale in every model: one grid unit per 8 KiB.` });
export const stateInfo = () => ({ t: 'Fixed-size state', b: 'This mixer updates recurrent state of fixed dimensions as tokens arrive.' });
export const embedInfo = m => ({ t: 'Token embedding', b: `Each token id becomes a ${fmtInt(m.arch.d)}-dim vector (vocabulary ${fmtInt(m.arch.vocab)}).` + (m.arch.pos === 'learned-absolute' ? ' A learned position vector is added (white notches).' : m.arch.pos === 'sinusoidal' ? ' A sinusoidal position encoding is added (white notches).' : '') });
export const headInfo = m => ({ t: 'Output layer', b: `${m.arch.finalNorm === false ? 'A' : 'Final normalisation, then a'} ${fmtInt(m.arch.d)} → ${fmtInt(m.arch.vocab)} projection to next-token scores.` + (m.arch.tied ? ' Tied to the embedding table (dashed line).' : '') });
export const mtpInfo = () => ({ t: 'Multi-token prediction', b: 'Extra module(s) predicting tokens further ahead: a denser training signal, and drafts for speculative decoding.' });
