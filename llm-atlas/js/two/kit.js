// Minimal SVG drawing kit shared by the diagram composer and the mechanism panels.
import { MIX, COLORS, hex } from '../data.js';

let svgId = 0;
const arrowMarkers = new WeakMap();
export const NS = 'http://www.w3.org/2000/svg';
export const P = {
  ink: '#1d1d22', muted: '#6b6b76', frame: '#f4f5f9', frameS: '#cfd2de', box: '#ffffff', lin: '#eceef4',
  attn: hex(MIX.mha.color), attnT: '#e2e8fd', win: hex(MIX.swa.color), winT: '#def0fd',
  mla: hex(MIX.mla.color), mlaT: '#ece5fe', sparse: hex(MIX.dsa.color), sparseT: '#e6e2fb',
  dn: hex(MIX.deltanet.color), dnT: '#d7f1e6', dnT2: '#b9e6d3', ssm: hex(MIX.mamba.color), ssmT: '#e7f0d6',
  moe: hex(COLORS.expertOn), moeT: '#ffe2da', shared: hex(COLORS.shared), cache: hex(COLORS.cache), cacheT: '#fbefc6',
  gate: '#f59f00', hyb: '#2a2a33', accent: '#2f55e4', enc: hex(MIX.enc.color), encT: '#e4e8f2',
};
export const famTint = { attn: P.attnT, window: P.winT, latent: P.mlaT, sparse: P.sparseT, linear: P.dnT, enc: P.encT };
export const mixColor = t => hex(MIX[t]?.color ?? 0x4361ee);
export const mixTint = t => famTint[MIX[t]?.fam] || P.attnT;

export const el = (tag, a = {}, p) => {
  const e = document.createElementNS(NS, tag);
  for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]);
  if (p) p.appendChild(e);
  return e;
};
const d = pts => 'M' + pts.map(q => q.join(',')).join(' L');

export function txt(p, x, y, s, cls = 't', anchor = 'middle') {
  const t = el('text', { x, y, class: cls, 'text-anchor': anchor, 'dominant-baseline': 'central' }, p);
  t.textContent = s;
  return t;
}
// Multi-line text where *segments* are drawn in the accent colour.
export function rich(p, x, y, s, cls, anchor = 'start', lh = 26) {
  s.split('\n').forEach((ln, i) => {
    const t = el('text', { x, y: y + i * lh, class: cls, 'text-anchor': anchor, 'dominant-baseline': 'central' }, p);
    ln.split(/(\*[^*]+\*)/).forEach(seg => {
      if (!seg) return;
      const ts = el('tspan', { class: seg.startsWith('*') ? 'acc' : null }, t);
      ts.textContent = seg.replace(/\*/g, '');
    });
  });
}
export function infoAttrs(info, label = '') {
  if (!info) return {};
  return { 'data-info': info, tabindex: 0, role: 'group', 'aria-label': label?.replace(/\n/g, ' ') || info, 'aria-description': label ? info : null };
}
export function box(p, x, y, w, h, label, o = {}) {
  const g = el('g', { ...infoAttrs(o.info, label), 'data-part': o.part || null }, p);
  el('rect', { x, y, width: w, height: h, rx: o.rx ?? 9, fill: o.fill || P.box, stroke: o.stroke || P.ink, 'stroke-width': o.sw || 1.3, 'stroke-dasharray': o.dash }, g);
  if (label) {
    const L = label.split('\n');
    L.forEach((s, i) => { txt(g, x + w / 2, y + h / 2 + (i - (L.length - 1) / 2) * (o.lh || 17), s, o.cls || 't').style.fill = o.color || P.ink; });
  }
  return g;
}
export function arrow(p, pts, o = {}) {
  return pathArrow(p, d(pts), o);
}
export function pathArrow(p, path, o = {}) {
  const stroke = o.stroke || P.ink;
  let head = null;
  if (o.head !== false) {
    const { defs, id, colors } = arrowMarkers.get(p.ownerSVGElement || p);
    if (!colors.has(stroke)) {
      const key = `atlas-arrow-${id}-${colors.size}`;
      const marker = el('marker', { id: key, viewBox: '0 0 8 8', refX: 8, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' }, defs);
      el('path', { d: 'M0,0 L8,4 L0,8 Z', fill: stroke }, marker);
      colors.set(stroke, key);
    }
    head = `url(#${colors.get(stroke)})`;
  }
  return el('path', { d: path, fill: 'none', stroke, 'stroke-width': o.sw || 1.6, 'marker-end': head,
    'stroke-dasharray': o.dash, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: o.op }, p);
}
export function opNode(p, x, y, kind, info) {
  const g = el('g', infoAttrs(info, kind === '+' ? 'Add' : kind === 'x' ? 'Multiply' : kind), p);
  el('circle', { cx: x, cy: y, r: 13, fill: '#fff', stroke: P.ink, 'stroke-width': 1.5 }, g);
  if (kind === '+') { arrow(g, [[x - 7, y], [x + 7, y]], { head: false }); arrow(g, [[x, y - 7], [x, y + 7]], { head: false }); }
  else if (kind === 'x') { arrow(g, [[x - 5, y - 5], [x + 5, y + 5]], { head: false }); arrow(g, [[x - 5, y + 5], [x + 5, y - 5]], { head: false }); }
  else txt(g, x, y + 1, kind, 'sym');
  return g;
}
export const dotted = (p, pts) => el('path', { d: d(pts), fill: 'none', stroke: P.ink, 'stroke-width': 2, 'stroke-dasharray': '0.5 6', 'stroke-linecap': 'round' }, p);
export const pill = (p, x, y, w, label, fill = P.cacheT, info = null, extra = {}) => box(p, x, y, w, 22, label, { fill, rx: 11, cls: 'tiny', sw: 1, info, ...extra });

export function svgRoot(w, h) {
  const svg = el('svg', { xmlns: NS, viewBox: `0 0 ${w} ${h}`, class: 'diagram', role: 'img' });
  el('style', {}, svg).textContent = `
    text{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Helvetica Neue",Arial,sans-serif;fill:${P.ink}}
    .t{font-size:15px}.ts{font-size:13px}.tiny{font-size:11px}.big{font-size:20px}.sym{font-size:17px;font-style:italic}
    .title{font-size:44px;font-weight:700;letter-spacing:-.02em}.subtitle{font-size:17px;fill:${P.muted}}
    .call{font-size:19px;font-weight:650}.acc{fill:${P.accent}}.ptitle{font-size:20px;font-weight:650}.cap{font-size:13px;fill:${P.muted}}
    .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14.5px}.nx{font-size:30px;fill:${P.accent};font-weight:600}
    [data-info]{cursor:help}[data-info]:is(:hover,:focus-visible)>:is(rect,circle){stroke:${P.accent};stroke-width:2.2}`;
  const defs = el('defs', {}, svg);
  arrowMarkers.set(svg, { defs, id: ++svgId, colors: new Map() });
  return { svg, defs };
}
