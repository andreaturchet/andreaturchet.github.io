// Compact 2D counterpart of the tower: one bar per layer, coloured by mixer, with feed-forward and cache marks.
import { P, el, txt, svgRoot, pathArrow } from './kit.js';
import { MIX, COLORS, hex, kvBytes, loopSpan } from '../data.js';

export function strip(m, o = {}) {
  const W = 300, H = o.h || 300, { svg } = svgRoot(W, H);
  svg.classList.add('strip');
  const bottom = H - 34, n = m.nLayers, lh = (H - 68) / (o.scaleLayers || n), top = bottom - n * lh, x0 = 70, bw = 110;
  el('rect', { x: x0 - 10, y: bottom + 4, width: bw + 20, height: 14, rx: 4, fill: P.ink }, svg);
  el('rect', { x: x0 - 6, y: top - 18, width: bw + 12, height: 12, rx: 4, fill: P.ink }, svg);
  m.L.forEach((l, i) => {
    const y = bottom - (i + 1) * lh, h = Math.max(.6, lh - (lh > 3 ? 1 : 0));
    el('rect', { x: x0, y, width: l.ffn === 'none' ? bw : bw * .52, height: h, fill: hex(MIX[l.type]?.color ?? 0x4361ee) }, svg);
    if (l.ffn !== 'none') el('rect', { x: x0 + bw * .54, y, width: bw * .46, height: h, fill: l.ffn === 'moe' ? P.moe : hex(COLORS.ffn) }, svg);

    if (l.shortcut === 'start') {
      el('rect', { x: x0 - 18, y: y - lh, width: 10, height: 2 * lh - 1, rx: 2, fill: P.moe }, svg);
    }
    const kv = kvBytes(l.mixer, l.type);
    if (kv) el('rect', { x: x0 + bw + 6, y: y + h * .25, width: kv / 1024 * 1.8, height: Math.max(.5, h * .5), fill: l.mixer.window ? '#9fd0f7' : P.cache }, svg);
    else if (MIX[l.type]?.fam === 'linear') el('rect', { x: x0 + bw + 6, y: y + h * .15, width: 5, height: Math.max(.6, h * .7), fill: hex(COLORS.state) }, svg);
  });
  const sp = loopSpan(m);   // the arc covers only the layers that repeat
  if (sp) {
    const y1 = bottom - (sp.end - .5) * lh, y2 = bottom - (sp.start + .5) * lh;
    pathArrow(svg, `M ${x0} ${y1} C ${x0 - 38} ${y1}, ${x0 - 38} ${y2}, ${x0} ${y2}`, { stroke: P.accent, sw: 2 });
  }
  if (m.arch.encoder) {
    const count = m.arch.encoder.layers;
    for (let i = 0; i < count; i++) {
      el('rect', { x: 15, y: bottom - (i + 1) * lh, width: 36, height: lh * .85, fill: P.enc }, svg);
    }
    txt(svg, 33, bottom - count * lh - 8, 'encoder', 'tiny');
  }
  if (!o.bare) {
    txt(svg, x0 + bw / 2, H - 8, sp && !sp.whole ? `${n} blocks, ${sp.n} of them × ${sp.passes}` : `${n}${sp ? ` × ${sp.passes}` : ''} ${m.arch.encoder ? 'decoder blocks' : 'blocks'}`, 'ts');
    txt(svg, x0 + bw + 14, top - 12, m.kvPerToken ? 'KV cache' : m.arch.kvNote ? 'KV from encoder' : 'no KV cache', 'tiny', 'start');
  }
  svg.setAttribute('aria-label', `Layer stack of ${m.name}`);
  return svg;
}
