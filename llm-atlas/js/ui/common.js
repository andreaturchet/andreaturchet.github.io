// Shared UI helpers: escaping, citations, chips, flags, the hover tooltip and the 2D/3D mode.
import { MIX, hex } from '../data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// A `.pick` is a native select laid invisibly over its own words. When the words wrap over two lines the
// select no longer covers all of them, so a click on the words opens its menu as well.
export function pickFallback(root) {
  root.addEventListener('click', e => {
    const el = e.target.closest('.pick'); if (!el || e.target.tagName === 'SELECT') return;
    const sel = el.querySelector('select'); sel.focus(); try { sel.showPicker(); } catch { /* older browsers: focused, arrow keys work */ }
  });
}
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

export const mode = () => document.documentElement.dataset.mode || '3d';
export function setMode(v, persist = true) {
  if (v === '3d' && !webglOK) v = '2d';
  document.documentElement.dataset.mode = v;
  syncMode();
  try { if (persist) localStorage.setItem('atlas-mode', v); } catch (e) { /* storage unavailable */ }
  dispatchEvent(new CustomEvent('atlas:mode', { detail: v }));
}

// Numbered citations: the order of first use inside one owner (model or chapter).
export function citer(sources, prefix) {
  const order = [];
  const n = id => { let i = order.indexOf(id); if (i < 0) { order.push(id); i = order.length - 1; } return i + 1; };
  const one = id => {
    const s = sources?.[id]; if (!s) return '';
    return `<sup class="cite"><a href="#${prefix}-${id}" data-tip="${esc(s.title)}${s.loc ? ' · ' + esc(s.loc) : ''}" data-q="${esc(s.quote || '')}">${n(id)}</a></sup>`;
  };
  const cite = ids => (Array.isArray(ids) ? ids : ids ? [ids] : []).map(one).join('');
  const list = () => order.map((id, i) => { const s = sources[id]; return `<li id="${prefix}-${id}"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>${s.loc ? `, ${esc(s.loc)}` : ''}${s.type && s.type !== 'paper' ? `<span class="tag">${esc(s.type.replace('-', ' '))}</span>` : ''}${s.quote ? `<q>${esc(s.quote)}</q>` : ''}</li>`; }).join('');
  return { cite, list, order };
}

// Chapters cite many passages of the same paper. Their notes are numbered by document, in order of first use, and a note
// carries the passages it stands for (`loc<TAB>quote`, one per line) for the tooltip. The list groups passages under their document.
export function docCiter(sources, prefix) {
  const docs = [], byUrl = new Map();
  const docOf = s => { let d = byUrl.get(s.url); if (!d) { d = { n: docs.length + 1, s, keys: [] }; byUrl.set(s.url, d); docs.push(d); } return d; };
  const cite = ids => {
    const hit = new Map();
    for (const id of Array.isArray(ids) ? ids : ids ? [ids] : []) {
      const s = sources?.[id]; if (!s) continue;
      const d = docOf(s); if (!d.keys.includes(id)) d.keys.push(id);
      hit.set(d, [...(hit.get(d) || []), id]);
    }
    return [...hit].sort((x, y) => x[0].n - y[0].n).map(([d, keys]) => `<sup class="cite"><a href="#${prefix}-${keys[0]}" data-tip="${esc(d.s.title)}" data-q="${esc(keys.map(k => `${sources[k].loc || ''}\t${sources[k].quote || ''}`).join('\n'))}">${d.n}</a></sup>`).join('');
  };
  const list = () => docs.map(d => `<li><a href="${esc(d.s.url)}" target="_blank" rel="noopener">${esc(d.s.title)}</a>${d.s.type && d.s.type !== 'paper' ? `<span class="tag">${esc(d.s.type.replace('-', ' '))}</span>` : ''}<ul>${d.keys.map(k => {
    const x = sources[k]; return `<li id="${prefix}-${k}">${x.loc ? `<span class="loc">${esc(x.loc)}</span> ` : ''}${x.quote ? `<q>${esc(x.quote)}</q>` : ''}</li>`; }).join('')}</ul></li>`).join('');
  return { cite, list };
}

export const mixChip = (t, extra = '') => `<span class="key" style="--c:${hex(MIX[t]?.color ?? 0x999999)}" ${extra}>${esc(MIX[t]?.short || t)}</span>`;
export const flagBadge = f => !f || !f.kind ? '' : `<span class="flag ${f.kind}">${f.kind === 'introduced' ? 'Introduced here' : 'Made mainstream'}</span>`;

export function paramsNum(s) {
  if (!s) return 0; const m = String(s).match(/([\d.]+)\s*([KMBT])?/i); if (!m) return 0;
  return parseFloat(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] || 'B').toUpperCase()]);
}

// One tooltip for citations ([data-tip]) and SVG parts ([data-info]).
export function initTip() {
  const tip = $('#tip');
  const target = '[data-tip], svg [data-info]';
  let shown = null, focused = null;
  // A note holds one passage (the quote alone) or several (`loc<TAB>quote` on separate lines).
  const citeTip = c => esc(c.dataset.tip) + (c.dataset.q || '').split('\n').filter(x => x.trim()).map(x => {
    const [loc, quote] = x.includes('\t') ? x.split('\t') : ['', x];
    return `${loc ? `<span class="tip-loc">${esc(loc)}</span>` : ''}${quote ? `<q>${esc(quote)}</q>` : ''}`; }).join('');
  const hide = () => {
    if (shown?.dataset.tip) shown.removeAttribute('aria-describedby');
    shown = null;
    tip.style.opacity = 0;
    tip.setAttribute('aria-hidden', 'true');
  };
  const show = (part, x, y) => {
    if (shown !== part) {
      hide();
      shown = part;
      tip.innerHTML = part.dataset.tip ? citeTip(part) : esc(part.dataset.info);
      if (part.dataset.tip) part.setAttribute('aria-describedby', tip.id);
    }
    tip.style.opacity = 1;
    tip.setAttribute('aria-hidden', 'false');
    tip.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - tip.offsetHeight - 8))}px`;
  };
  const showFocused = () => {
    if (!focused.isConnected) { focused = null; hide(); return; }
    const r = focused.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) hide();
    else show(focused, r.left, r.bottom);
  };
  addEventListener('focusin', e => {
    if (!e.target.matches?.(target)) return;
    focused = e.target;
    showFocused();
  });
  addEventListener('focusout', e => {
    if (e.target !== focused) return;
    if (shown === focused) hide();
    focused = null;
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !shown) return;
    e.preventDefault();
    focused = null;
    hide();
  });
  addEventListener('pointerdown', e => {
    const part = e.target.closest?.(target);
    if (part) show(part, e.clientX, e.clientY);
    else hide();
  });
  document.addEventListener('scroll', () => { if (focused) showFocused(); else hide(); }, true);
  addEventListener('mousemove', e => {
    const part = e.target.closest?.(target);
    if (part) show(part, e.clientX, e.clientY);
    else if (focused) showFocused();
    else hide();
  }, { passive: true });
}

// Lazy access to the 3D modules, so 2D-only visitors never download Three.js.
let threeP = null;
export const three = () => (threeP ||= Promise.all([
  import('../three/stage.js'), import('../three/tower.js'), import('../three/anatomy.js'), import('../three/field.js'), import('../three/scenes.js'),
]).then(([stage, tower, anatomy, field, scenes]) => ({ ...stage, ...tower, ...anatomy, ...field, ...scenes })).catch(() => {
  webglOK = false;
  setMode('2d', false);
  $('#mode-status').textContent = '3D could not be loaded. Showing 2D diagrams.';
  return null;
}));

export let webglOK = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
})();
export function syncMode() {
  if (!webglOK) document.documentElement.dataset.mode = '2d';
  $$('.mode button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode()));
    if (b.dataset.mode === '3d' && !webglOK) {
      b.disabled = true;
      b.title = '3D unavailable. Flat diagrams are available.';
    }
  });
}
