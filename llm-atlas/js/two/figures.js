// 2D figures for the story chapters. Most reuse the mechanism panels; a few are dedicated figures.
import { P, el, txt, box, arrow, svgRoot } from './kit.js';
import { PW, withCaptionSink, mla, delta, moe, residual, loop } from './panels.js';
import { maskFigure } from './masks.js';

function formatCaption(raw) {
  const p = document.createElement('p');
  p.className = 'fig-cap';
  const lines = raw.split('\n').filter(Boolean);
  lines.forEach((line, idx) => {
    if (idx) p.appendChild(document.createElement('br'));
    for (const seg of line.split(/(\*[^*]+\*)/)) {
      if (!seg) continue;
      if (seg.startsWith('*') && seg.endsWith('*')) {
        const b = document.createElement('b');
        b.textContent = seg.slice(1, -1);
        p.appendChild(b);
      } else {
        p.appendChild(document.createTextNode(seg));
      }
    }
  });
  return p;
}

function wrap(drawFn, w = PW + 20, h = 600, extraCap = '') {
  const { svg } = svgRoot(w, h);
  const g = el('g', { transform: 'translate(10,6)' }, svg);
  const caps = [];
  const used = withCaptionSink(caps, () => drawFn(g)) || h;
  if (extraCap) caps.push(extraCap);
  svg.setAttribute('viewBox', `0 0 ${w} ${used + 16}`);
  if (g.querySelector('[data-info]')) svg.setAttribute('role', 'group');
  if (!caps.length) return svg;
  const host = document.createElement('div');
  host.className = 'fig2d-wrap';
  host.append(svg, ...caps.map(formatCaption));
  return host;
}
const firstKey = (m, types) => m && m.mixKeys.find(k => types.includes(m.arch.mixers[k]?.type || k));
function panelFor(m, types, fn) {
  if (!m) return null;
  const k = firstKey(m, types); if (!k) return null;
  const mx = m.arch.mixers[k], t = mx.type || k;
  return wrap(g => fn(g, m, mx, t));
}

const FIG = {
  'self-attention': () => maskFigure('self-attention'),
  mla: d => panelFor(d.byId['deepseek-v3'] || d.byId['deepseek-v2'], ['mla'], mla),
  moe: d => { const m = d.byId['deepseek-v3'] || d.models.find(x => x.arch.ffn.moe); return m && wrap(g => moe(g, m)); },
  'linear-hybrid': d => panelFor(d.byId['qwen3-next'] || d.models.find(x => x.mixTypes.includes('deltanet')), ['deltanet', 'kda'], delta),
  'residual-stream': d => { const m = d.models.find(x => x.arch.residual === 'mhc') || d.models.find(x => x.arch.residual && x.arch.residual !== 'standard'); return m && wrap(g => residual(g, m)); },
  looped: d => { const m = d.byId['inkling2-mini'] || d.models.find(x => x.arch.loop); return m && wrap(g => loop(g, m)); },

  position: () => wrap(g => {
    const rows = [['Learned absolute (GPT-2)', 'add'], ['Sinusoidal (Transformer)', 'add'], ['RoPE: rotate q and k', 'rot'], ['NoPE: no explicit position encoding', 'none'], ['Partial RoPE: rotate only a slice', 'part']];
    rows.forEach(([label, kind], r) => {
      const y = r * 112 + 30; txt(g, 0, y, label, 'ptitle', 'start');
      for (let i = 0; i < 8; i++) {
        const x = 10 + i * 64, cy = y + 50;
        el('rect', { x, y: cy - 22, width: 48, height: 44, rx: 8, fill: '#fff', stroke: P.ink, 'stroke-width': 1.2 }, g);
        if (kind === 'add') el('rect', { x: x + 6, y: cy + 10, width: 36, height: 6, rx: 3, fill: `hsl(${200 + i * 18} 70% 60%)` }, g);
        if (kind === 'rot' || kind === 'part') {
          const a = -Math.PI / 2 + i * 0.55, len = 16;
          el('line', { x1: x + 24, y1: cy, x2: x + 24 + len * Math.cos(a), y2: cy + len * Math.sin(a), stroke: P.accent, 'stroke-width': 2.4, 'stroke-linecap': 'round' }, g);
          if (kind === 'part') el('line', { x1: x + 24, y1: cy, x2: x + 24, y2: cy - 16, stroke: P.muted, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: .6 }, g);
        }
        txt(g, x + 24, cy + 32, `${i + 1}`, 'tiny');
      }
    });
    return 580;
  }),

  'kv-sharing': () => wrap(g => {
    const groups = [['MHA', 8], ['GQA', 2], ['MQA', 1]];
    groups.forEach(([name, kv], c) => {
      const x0 = c * 182; txt(g, x0 + 80, 14, name, 'ptitle');
      for (let h = 0; h < 8; h++) {
        const x = x0 + 4 + h * 20;
        box(g, x, 170, 16, 52, '', { fill: P.attnT, rx: 4, sw: 1, info: 'Query head' });
        const k = Math.floor(h / (8 / kv)), kx = x0 + 4 + (k + .5) * (160 / kv);
        arrow(g, [[x + 8, 170], [kx, 112]], { head: false, stroke: P.muted, sw: 1 });
      }
      for (let k = 0; k < kv; k++) { const w = 14; box(g, x0 + 4 + (k + .5) * (160 / kv) - w / 2, 60, w, 52, '', { fill: P.attn, rx: 4, sw: 1, info: 'Key/value head: this is what is cached for every token.' }); }
      txt(g, x0 + 84, 248, 'query heads', 'ts'); txt(g, x0 + 84, 40, 'K/V heads (cached)', 'ts');
      const bar = 160 * kv / 8; el('rect', { x: x0 + 4, y: 280, width: bar, height: 14, rx: 4, fill: P.cache }, g);
      txt(g, x0 + 4, 312, `cache: ${kv}/8`, 'ts', 'start');
    });
    return 332;
  }, PW + 20, 340, 'Cache per token per layer = 2 × *KV heads* × head dim × bytes'),

  'sliding-window': () => maskFigure('sliding-window'),
  'sparse-attention': () => maskFigure('sparse-attention'),

  mtp: () => wrap(g => {
    const toks = ['The', 'cat', 'sat', 'on', 'the'];
    toks.forEach((t, i) => box(g, 10 + i * 100, 316, 84, 36, t, { fill: '#fff', info: 'Input token' }));
    box(g, 10, 214, 484, 50, 'Main model (all layers)', { fill: P.attnT, info: 'The full transformer stack.' });
    toks.forEach((_, i) => arrow(g, [[52 + i * 100, 316], [52 + i * 100, 264]]));
    const heads = [['Main head', 'mat', P.box], ['MTP module 1', '.', '#fff3ec'], ['MTP module 2', 'It', '#fff3ec']];
    heads.forEach(([name, out, fill], k) => {
      const y = 142 - k * 56; box(g, 330, y, 164, 36, name, { fill, dash: k ? '5 4' : null, cls: 'ts', info: k ? 'Extra module that predicts one more token ahead, reusing the main model’s last hidden state.' : 'Normal next-token prediction.' });
      arrow(g, [[494, y + 18], [528, y + 18]]); box(g, 528, y, 50, 36, out, { fill: k ? P.cacheT : '#fff', info: k ? 'Drafted token: checked by the main model in the next step (speculative decoding).' : 'Predicted next token.' });
    });
    // The first MTP module reads the main model's hidden state (not the head's output); each later module reads the one before it.
    arrow(g, [[412, 214], [412, 178]]); arrow(g, [[312, 214], [312, 104], [330, 104]]); arrow(g, [[412, 86], [412, 66]]);
    arrow(g, [[553, 142], [553, 132], [470, 132], [470, 122]], { stroke: P.muted });
    arrow(g, [[553, 86], [553, 76], [470, 76], [470, 66]], { stroke: P.muted });
    txt(g, 330, 10, 'predicts t+1, t+2, t+3', 'ts', 'start');
    return 366;
  }, 600),

  'compressed-memory': () => wrap(g => {
    for (let i = 0; i < 16; i++) box(g, 10 + i * 33, 300, 27, 30, '', { fill: i >= 12 ? P.winT : P.lin, rx: 4, sw: 1, info: i >= 12 ? 'Recent token also read through the local window.' : 'Past token' });
    txt(g, 10, 350, '16 past tokens · 4 per compressed entry', 'ts', 'start');
    box(g, 10, 220, 528, 44, 'Encoder / compressor', { fill: P.encT, info: 'Turns blocks of past tokens into a much smaller set of memory entries.' });
    for (let k = 0; k < 4; k++) {
      const x = 23.5 + k * 132;
      for (let i = 0; i < 4; i++) arrow(g, [[x + i * 33, 300], [x + i * 33, 288]], { head: false, sw: 1 });
      arrow(g, [[x, 288], [x + 99, 288]], { head: false });
      arrow(g, [[x + 49.5, 288], [x + 49.5, 264]]);
    }
    for (let i = 0; i < 4; i++) box(g, 120 + i * 80, 150, 60, 34, `m${i + 1}`, { fill: P.mla, color: '#fff', rx: 6, cls: 'ts', info: 'Compressed memory entry: what the decoder reads instead of every past token.' });
    for (let i = 0; i < 4; i++) arrow(g, [[150 + i * 80, 220], [150 + i * 80, 184]]);
    box(g, 10, 60, 528, 50, 'Decoder: reads compressed memory + a local window', { fill: P.attnT, info: 'Global context comes from the compressed memory; exact recent detail from a short sliding window.' });
    for (let i = 0; i < 4; i++) arrow(g, [[150 + i * 80, 150], [150 + i * 80, 110]]);
    for (let i = 12; i < 16; i++) {
      const x = 23.5 + i * 33;
      arrow(g, [[x, 330], [x, 342]], { head: false, stroke: P.win });
    }
    arrow(g, [[419.5, 342], [554, 342], [554, 85], [538, 85]], { stroke: P.win });
    return 362;
  }, 580, 370, 'Violet: one entry per block. Blue: recent tokens kept individually.'),
};

export function chapterFigure(id, data) {
  const f = FIG[id];
  return f ? f(data) : null;
}
