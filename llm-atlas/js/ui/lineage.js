// Lineage figure above the gallery: the models by family (rows) and year (columns),
// with one line for every `flag.adoptedBy` link recorded in the model sheets.
// Drawn like the 2D diagrams: plain labels, thin rules, no boxes. Laid out from measured text, at 1:1 scale.
import { esc, h, $ } from './common.js';
import { MIX, ARCH_FAMILY, hex, fmtDate } from '../data.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};

// Short labels: the full names carry sizes that the cards already show.
const SHORT = {
  'transformer': 'Transformer', 'gpt2-xl': 'GPT-2 XL', 'gpt3': 'GPT-3', 'llama': 'LLaMA', 'mistral-7b': 'Mistral 7B',
  'mamba': 'Mamba', 'mixtral': 'Mixtral', 'jamba': 'Jamba', 'llama3-8b': 'Llama 3', 'deepseek-v2': 'DeepSeek-V2',
  'olmo2-7b': 'OLMo 2', 'deepseek-v3': 'DeepSeek-V3', 'minimax-01': 'MiniMax-01', 'gemma3-27b': 'Gemma 3',
  'xlstm-7b': 'xLSTM 7B', 'qwen3-235b': 'Qwen3', 'kimi-k2': 'Kimi K2', 'gpt-oss-120b': 'gpt-oss',
  'qwen3-next': 'Qwen3-Next', 'ouro': 'Ouro', 'kimi-linear': 'Kimi Linear', 'deepseek-v3.2': 'DeepSeek-V3.2',
  'longcat-flash-lite': 'LongCat-Flash-Lite', 'nemotron3-super': 'Nemotron 3 Super', 'gemma4-31b': 'Gemma 4',
  'deepseek-v4': 'DeepSeek-V4', 'glm-5.2': 'GLM-5.2', 'kimi-k3': 'Kimi K3', 'qwen3.8-flash-next': 'Qwen3.8-Flash',
  'deepseek-v4.1-flash': 'DeepSeek-V4.1-Flash', 'marin-mochi': 'Marin Mochi',
  'inkling2-mini': 'Inkling 2 Mini', 'glm-5.4': 'GLM-5.4', 'amazon-ergo': 'Amazon Ergo',
  'gemma4-e2b': 'Gemma 4 E2B', 'lfm2.5-1.2b-base': 'LFM2.5', 'dory1-4b': 'Dory1',
  'zaya1-8b': 'ZAYA1', 'llama4-maverick': 'Llama 4 Maverick', 'olala-mini-7a1b': 'Olala Mini',
  'mistral-large4': 'Mistral Large 4', 'olmicro-2.7b': 'Olmicro', 'hy4': 'Hy4',
  'mimo-v2.6-flash-rl': 'MiMo-V2.6',
};

const ROWS = ['encdec', 'dense', 'moe', 'hybrid', 'recurrent', 'looped'];   // same families as the gallery filter
const LINE = 26, ROW_PAD = 14, TOP = 34, GAP = 14, COL_PAD = 14, STEP = 26, DOT = 13;
const colKey = m => m.year <= 2020 ? 'early' : String(m.year);

export function renderLineage(data, host) {
  const { models, byId } = data;
  const edges = [];
  for (const m of models) for (const to of m.flag?.adoptedBy || []) if (byId[to]) edges.push({ from: m.id, to });
  const out = new Map(models.map(m => [m.id, []])), inn = new Map(models.map(m => [m.id, []]));
  for (const e of edges) { out.get(e.from).push(e); inn.get(e.to).push(e); }

  const idle = matchMedia('(hover: hover)').matches ? 'Point at a model to follow its lines. Select it to open its sheet.'
    : 'Swipe across to reach the later years. Select a model to open its sheet.';
  const wrap = h(`<figure class="lineage">
    <div class="ln-head">
      <h3>What each model passed on</h3>
      <p>The models by family and year. A line links a model to a later one that adopted the mechanism it introduced or made mainstream, as recorded in the sheets. Names in bold introduced one.</p>
    </div>
    <div class="ln-frame"><div class="ln-fams"></div><div class="ln-scroll"></div></div>
    <figcaption class="ln-info" aria-live="polite">${idle}</figcaption>
  </figure>`);
  host.appendChild(wrap);
  const frame = $('.ln-frame', wrap), famsEl = $('.ln-fams', wrap), scroll = $('.ln-scroll', wrap), info = $('.ln-info', wrap);
  const svg = el('svg', { role: 'group', 'aria-label': `Lineage of ${models.length} model architectures by family and year` }, scroll);
  const gRules = el('g', {}, svg), gEdges = el('g', {}, svg), gNodes = el('g', {}, svg);

  // Columns (years) and rows (families) that actually occur.
  const cols = [...new Set(models.map(colKey))].sort((a, b) => (a === 'early' ? 0 : +a) - (b === 'early' ? 0 : +b));
  const early = models.filter(m => colKey(m) === 'early').map(m => m.year);
  const colLabel = k => k === 'early' ? `${Math.min(...early)}–${Math.max(...early)}` : k;
  const rows = ROWS.filter(f => models.some(m => m.family === f));

  // Build every label once so it can be measured.
  const nodes = new Map();
  for (const m of [...models].sort((a, b) => a.date.localeCompare(b.date))) {
    const a = el('a', { href: `#/model/${m.id}`, class: `ln-node ${m.flag?.kind || ''}`, 'data-id': m.id, 'aria-label': `${m.name}, ${fmtDate(m.date)}` }, gNodes);
    const bg = el('rect', { class: 'ln-bg', y: -10, height: 20, rx: 3 }, a);
    el('circle', { cx: 4, cy: 0, r: 3.5, fill: hex(MIX[m.mixTypes[0]]?.color ?? 0x9a9aa5) }, a);
    const t = el('text', { x: DOT, y: 4.5 }, a); t.textContent = SHORT[m.id] || m.name;
    nodes.set(m.id, { m, a, bg, t, col: colKey(m), row: m.family });
  }
  const famRows = new Map(rows.map(f => {
    const rowEl = h(`<div class="ln-fam-row">${esc(ARCH_FAMILY[f] || f)}</div>`);
    famsEl.appendChild(rowEl);
    return [f, rowEl];
  }));
  const yearText = new Map(cols.map(k => { const t = el('text', { class: 'ln-year' }, gRules); t.textContent = colLabel(k); return [k, t]; }));
  const rules = rows.map(() => el('line', { class: 'ln-rule' }, gRules));
  const paths = edges.map(e => ({ e, p: el('path', { class: 'ln-edge' }, gEdges) }));

  function syncScrollShadow() {
    frame.classList.toggle('is-scrolled', scroll.scrollLeft > 4);
    frame.classList.toggle('can-scroll', scroll.scrollWidth - scroll.clientWidth - scroll.scrollLeft > 4);
  }
  scroll.addEventListener('scroll', syncScrollShadow, { passive: true });

  function layout() {
    if (!scroll.clientWidth) return;
    for (const n of nodes.values()) n.w = Math.ceil(n.t.getComputedTextLength()) + DOT + 4;
    // A crowded cell is staggered over two or three lines, in date order, so the columns stay narrow.
    const cell = (k, f) => [...nodes.values()].filter(n => n.col === k && n.row === f);
    const want = n => n >= 4 ? 3 : n === 3 ? 2 : 1;
    const lines = new Map(rows.map(f => [f, Math.max(...cols.map(k => want(cell(k, f).length)))]));
    const place = (ns, f) => {         // sets n.dx (offset inside the column), n.line and n.of; returns the extent
      const L = ns.length < 2 ? 1 : Math.max(want(ns.length), Math.min(ns.length, lines.get(f)));
      const x = Array.from({ length: L }, (_, l) => l * STEP);
      ns.forEach((n, i) => { const l = i % L; n.dx = x[l]; n.line = l; n.of = L; x[l] += n.w + GAP; });
      return ns.length ? Math.max(...x) - GAP : 0;
    };
    const need = new Map(cols.map(k => [k, Math.max(yearText.get(k).getComputedTextLength(), ...rows.map(f => place(cell(k, f), f))) + COL_PAD * 2]));
    const total = [...need.values()].reduce((a, b) => a + b, 0);
    const slack = Math.max(0, Math.floor((scroll.clientWidth - total) / cols.length));
    let x = 0; const colX = new Map();
    for (const k of cols) { colX.set(k, x); x += need.get(k) + slack; }
    const W = Math.ceil(x);
    let y = TOP; const rowY = new Map();
    famsEl.style.paddingTop = `${TOP}px`;
    rows.forEach((f, i) => {
      const hRow = lines.get(f) * LINE + ROW_PAD * 2;
      rowY.set(f, y);
      famRows.get(f).style.height = `${hRow}px`;
      for (const [k, v] of [['x1', 0], ['x2', W], ['y1', y], ['y2', y]]) rules[i].setAttribute(k, v);
      y += hRow;
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${y}`); svg.setAttribute('width', W); svg.setAttribute('height', y);
    for (const k of cols) { yearText.get(k).setAttribute('x', colX.get(k) + COL_PAD); yearText.get(k).setAttribute('y', 20); }
    for (const n of nodes.values()) {
      n.x = colX.get(n.col) + COL_PAD + n.dx;
      n.y = rowY.get(n.row) + ROW_PAD + LINE / 2 + (n.line + (lines.get(n.row) - n.of) / 2) * LINE;   // centred in a taller row
      n.a.setAttribute('transform', `translate(${n.x},${n.y})`);
      n.bg.setAttribute('x', -5); n.bg.setAttribute('width', n.w + 8);
    }
    const f = v => v.toFixed(1);
    for (const { e, p } of paths) {
      const u = nodes.get(e.from), v = nodes.get(e.to), x1 = u.x + u.w, x2 = v.x - 5;
      let d;
      if (x2 - x1 < 14) {              // target sits above or below the source: leave from its top or bottom edge
        const s = v.y > u.y ? 1 : -1, ax = u.x + u.w / 2, bx = v.x + Math.min(v.w / 2, 24), ay = u.y + s * 9, by = v.y - s * 9;
        d = `M${f(ax)},${f(ay)} C${f(ax)},${f((ay + by) / 2)} ${f(bx)},${f((ay + by) / 2)} ${f(bx)},${f(by)}`;
      } else if (u.y === v.y) {
        const between = [...nodes.values()].some(n => n !== u && n !== v && n.y === u.y && n.x > u.x && n.x < v.x);
        d = between ? `M${f(x1)},${f(u.y - 6)} C${f(x1 + 24)},${f(u.y - 20)} ${f(x2 - 24)},${f(u.y - 20)} ${f(x2)},${f(v.y - 6)}` : `M${f(x1)},${f(u.y)} L${f(x2)},${f(v.y)}`;
      } else {
        const dx = Math.max(24, (x2 - x1) * .5);
        d = `M${f(x1)},${f(u.y)} C${f(x1 + dx)},${f(u.y)} ${f(x2 - dx)},${f(v.y)} ${f(x2)},${f(v.y)}`;
      }
      p.setAttribute('d', d);
    }
    syncScrollShadow();
  }
  layout();
  let lastW = scroll.clientWidth, raf = 0;
  new ResizeObserver(() => {
    if (scroll.clientWidth !== lastW && !raf) raf = requestAnimationFrame(() => { raf = 0; lastW = scroll.clientWidth; layout(); });
  }).observe(scroll);

  // A hovered or focused model lights its whole line, upstream and downstream.
  let current = null, filter = null;
  const walk = (start, adj, key) => {
    const seenN = new Set(), seenE = new Set(), q = [start];
    while (q.length) for (const e of adj.get(q.shift())) { seenE.add(e); if (!seenN.has(e[key])) { seenN.add(e[key]); q.push(e[key]); } }
    return { n: seenN, e: seenE };
  };
  const names = ids => ids.map(id => byId[id].name).join(', ');
  function refresh() {
    for (const n of nodes.values()) n.a.classList.remove('on', 'rel', 'dim');
    for (const { p } of paths) p.classList.remove('on', 'dim');
    if (current) {
      const up = walk(current, inn, 'from'), dn = walk(current, out, 'to');
      for (const [id, n] of nodes) n.a.classList.add(id === current ? 'on' : up.n.has(id) || dn.n.has(id) ? 'rel' : 'dim');
      for (const { e, p } of paths) p.classList.add(up.e.has(e) || dn.e.has(e) ? 'on' : 'dim');
      const m = byId[current], k = m.flag?.kind;
      const what = k && m.flag.what ? `${k === 'introduced' ? 'Introduced' : 'Made mainstream'}: ${m.flag.what}` : m.summary;
      const from = inn.get(current).map(e => e.from), to = out.get(current).map(e => e.to);
      info.innerHTML = `<b>${esc(m.name)}</b>, ${esc(fmtDate(m.date))}, ${esc(m.org)}. ${esc(what)}${/[.!?]$/.test(what) ? '' : '.'}`
        + (from.length ? ` Builds on ${esc(names(from))}.` : '') + (to.length ? ` Adopted by ${esc(names(to))}.` : '');
      return;
    }
    if (filter) {
      for (const [id, n] of nodes) if (!filter.has(id)) n.a.classList.add('dim');
      for (const { e, p } of paths) if (!filter.has(e.from) || !filter.has(e.to)) p.classList.add('dim');
    }
    info.textContent = idle;
  }
  const idOf = e => e.target.closest?.('.ln-node')?.dataset.id || null;
  svg.addEventListener('pointerover', e => { const id = idOf(e); if (id !== current) { current = id; refresh(); } });
  svg.addEventListener('pointerleave', () => { if (current) { current = null; refresh(); } });
  svg.addEventListener('focusin', e => { current = idOf(e); refresh(); });
  svg.addEventListener('focusout', () => { current = null; refresh(); });

  return { setFilter(ids, active) { filter = active ? new Set(ids) : null; if (!current) refresh(); }, relayout: layout };
}
