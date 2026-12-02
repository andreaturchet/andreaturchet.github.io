// A causal mask describes eligible keys. A learned attention weight would require an actual model run.
import { el, txt, svgRoot, P } from './kit.js';

import { exampleKeys } from '../data.js';

const size = 8;
function grid(title, kind) {
  const panel = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = title;
  const { svg } = svgRoot(192, 194);
  svg.setAttribute('aria-label', title + '. Rows are queries. Columns are keys.');
  const rows = [];
  const pigment = { full: P.attn, window: P.win, sparse: P.sparse }[kind];
  for (let i = 0; i < size; i++) {
    const y = 28 + i * 20;
    txt(svg, 32 + i * 20, 13, String(i + 1), 'ts');
    txt(svg, 10, y + 9, String(i + 1), 'ts');
    const row = el('g', {}, svg);
    const allowed = exampleKeys(i, kind);
    for (let j = 0; j < size; j++) {
      el('rect', { x: 23 + 20 * j, y, width: 18, height: 18, rx: 3, fill: allowed.includes(j) ? pigment : '#edeff4' }, row);
    }
    rows.push(row);
  }
  const outline = el('rect', { x: 20, width: 164, height: 22, rx: 4, fill: 'none', stroke: P.ink, 'stroke-width': 2 }, svg);
  panel.append(heading, svg);
  return { panel, select(row) {
    rows.forEach((g, i) => g.setAttribute('opacity', i === row ? 1 : .48));
    outline.setAttribute('y', 26 + row * 20);
    return exampleKeys(row, kind).map(k => k + 1).join(', ');
  } };
}

export function maskFigure(id) {
  const figure = document.createElement('div');
  figure.className = 'mask-figure';
  const grids = [grid('Full causal attention', 'full')];
  if (id === 'sliding-window') grids.push(grid('Window of four', 'window'));
  if (id === 'sparse-attention') grids.push(grid('Three selected keys', 'sparse'));
  const charts = document.createElement('div');
  charts.className = 'mask-grids';
  charts.append(...grids.map(g => g.panel));
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'range'; input.min = 1; input.max = size; input.value = 6;
  input.setAttribute('aria-label', 'Query position');
  const current = document.createElement('strong');
  label.append(current, input);
  const result = document.createElement('p');
  result.setAttribute('aria-live', 'polite');
  function select() {
    const row = Number(input.value) - 1;
    current.textContent = 'Query position ' + input.value;
    const lists = grids.map(g => g.select(row));
    result.textContent = grids.length === 1 ? 'Keys this query can read: ' + lists[0] + '.' : 'Full attention reads ' + lists[0] + '. The ' + (id === 'sliding-window' ? 'window' : 'sparse selection') + ' reads ' + lists[1] + '.';
  }
  input.addEventListener('input', select);
  figure.append(charts, label, result);
  select();
  return figure;
}
