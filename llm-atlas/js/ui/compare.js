// Compare two models: towers side by side (3D) or layer strips (2D), plus a table of differences.
import { esc, h, $, $$, mode, three, webglOK, pickFallback } from './common.js';
import { MIX, fmtInt, fmtCtx, fmtDate, cacheEstimate, kvPerTokenText, layerCount, contextText, cacheScope, layoutText, ARCH_FAMILY } from '../data.js';
import { strip } from '../two/strip.js';

let stage = null, stageObserver = null, A = null, B = null, D = null, root = null, drawId = 0, drawPending = false;

function rows(a, b) {
  const T = 131072;
  const R = [
    ['Released', m => fmtDate(m.date)],
    ['Family', m => ARCH_FAMILY[m.family] || m.family],
    ['Parameters', m => m.params.active ? `${m.params.total} / ${m.params.active} active` : m.params.total],
    ...(a.arch.compareNote || b.arch.compareNote ? [['About these figures', m => m.arch.compareNote || '–']] : []),
    ['Layers', layerCount],
    ['Width (d)', m => fmtInt(m.arch.d)],
    ['Vocabulary', m => fmtInt(m.arch.vocab)],
    ['Context', contextText],
    ['Token mixing', m => m.mixTypes.map(t => MIX[t]?.short || t).join(' + ')],
    ['Layer layout', m => layoutText(m)],
    ['Feed-forward', m => m.arch.ffn.moe ? `MoE · ${m.arch.ffn.moe.active} of ${fmtInt(m.arch.ffn.moe.experts + (m.arch.ffn.moe.identity || 0))}${m.arch.ffn.moe.shared ? ` + ${m.arch.ffn.moe.shared} shared` : ''}` : m.ffnTypes.includes('dense') ? 'dense' : 'no separate feed-forward network'],
    ['Position', m => (m.arch.posLabel || m.arch.pos || '').replace(/\*/g, '').replace(/\n/g, ' ')],
    ['KV cache / token', m => m.arch.kvNote ? 'not comparable (shared encoder KV)' : kvPerTokenText(m)],
    ['KV at 128K or context limit', m => m.arch.kvNote ? 'not comparable' : !m.arch.ctx ? '–' : cacheEstimate(m, Math.min(T, m.arch.ctx)) + (m.arch.ctx < T ? ` (max ${fmtCtx(m.arch.ctx)})` : '')],
    ['Residual', m => m.arch.residualLabel || m.arch.residual || 'standard'],
    ['Multi-token prediction', m => !m.arch.drafter && m.arch.mtpNote ? m.arch.mtpNote : m.arch.mtp ? `${m.arch.mtp} module${m.arch.mtp > 1 ? 's' : ''}` : 'no'],
    ...(a.arch.drafter || b.arch.drafter ? [['Speculative drafter', m => m.arch.drafter ? (m.arch.mtpNote || `${m.arch.drafter}${m.arch.draftLayers ? ` (${m.arch.draftLayers} draft layers)` : ''}`) : 'no']] : []),
    ['Milestone', m => m.flag?.kind ? m.flag.what : '–'],
  ];
  return R.map(([k, f]) => { const x = f(a), y = f(b); return `<tr class="${x !== y ? 'changed' : ''}"><th>${k}</th><td>${esc(x)}</td><td>${esc(y)}</td></tr>`; }).join('');
}

function draw() {
  drawId++;
  drawPending = false;
  stage?.dispose(); stage = null;
  stageObserver.disconnect();
  const box = $('.cmp-stage', root); box.replaceChildren();
  $('.diff', root).innerHTML = `<thead><tr><th></th><th>${esc(A.name)}</th><th>${esc(B.name)}</th></tr></thead><tbody>${rows(A, B)}</tbody>`;
  if (mode() === '2d' || !webglOK) {
    const g = h('<div class="cmp-2d"><div></div><div></div></div>');
    const opts = { h: 420, scaleLayers: Math.max(A.nLayers, B.nLayers) };
    g.children[0].append(h(`<b>${esc(A.name)}</b>`), strip(A, opts)); g.children[1].append(h(`<b>${esc(B.name)}</b>`), strip(B, opts));
    box.appendChild(g); return;
  }
  const wrap = h(`<div><div class="cmp-model-names"><b>${esc(A.name)}</b><b>${esc(B.name)}</b></div><div class="stage-box"><span class="stage-hint">drag to turn · hover or tap a part</span></div><div class="stage-info"></div></div>`);
  box.appendChild(wrap);
  stageObserver.observe($('.stage-box', wrap));
  draw3D();
}

function stageInView() {
  const r = $('.cmp-stage .stage-box', root)?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && !root.closest('[inert]');
}

async function draw3D() {
  if (stage || drawPending || mode() !== '3d' || !webglOK || !stageInView()) return;
  const id = drawId;
  drawPending = true;
  const T = await three();
  if (id !== drawId) return;
  if (!T) { drawPending = false; return; }
  const [{ lab, at }, THREE] = await Promise.all([import('../three/kit3.js'), import('three')]);
  if (id !== drawId) return;
  drawPending = false;
  if (!stageInView()) return;
  const wrap = $('.cmp-stage > div', root);
  const info = $('.stage-info', wrap);
  const st = stage = new T.Stage($('.stage-box', wrap), { onInfo: i => { info.innerHTML = i ? `<b>${esc(i.t)}</b>: ${esc(i.b)}` : '<span class="note">Both stacks share one scale: one row per drawn block. Width varies logarithmically with embedding dimension. Rods show the estimated KV payload per token and block.</span>'; } });
  const ta = T.buildTower(A), tb = T.buildTower(B);
  const na = at(lab(A.name, ''), 0, -.52, .7), nb = at(lab(B.name, ''), 0, -.52, .7);
  na.element.style.fontWeight = nb.element.style.fontWeight = '600';
  ta.group.add(na); tb.group.add(nb);
  const g = new THREE.Group();
  const ba = new THREE.Box3().setFromObject(ta.group), bb = new THREE.Box3().setFromObject(tb.group), gap = 1.6;
  ta.group.position.x = -ba.max.x - gap / 2; tb.group.position.x = -bb.min.x + gap / 2;
  g.add(ta.group, tb.group);
  st.show({ group: g, picks: [...ta.picks, ...tb.picks], dir: [.15, .25, 1], update(t, dt, pulse) { ta.update(t, dt, pulse); tb.update(t, dt, pulse); } });
  // Labels are HTML, so the two stacks' labels can meet in the gap. Push the stacks apart until
  // no label of the left stack crowds one of the right stack, re-framing after every move.
  const rects = grp => { const out = []; grp.traverse(o => { if (o.isCSS2DObject && o.element.style.display !== 'none') { const r = (o.element.firstElementChild || o.element).getBoundingClientRect(); if (r.width) out.push(r); } }); return out; };
  for (let k = 0; k < 7; k++) {
    let need = 0;
    for (const a of rects(ta.group)) for (const b of rects(tb.group)) if (a.bottom > b.top - 28 && b.bottom > a.top - 28 && a.right > b.left - 26 && a.left < b.right) need = Math.max(need, a.right + 26 - b.left);
    if (need <= 0) break;
    const p0 = new THREE.Vector3(0, st.controls.target.y, 0).project(st.camera), p1 = new THREE.Vector3(1, st.controls.target.y, 0).project(st.camera);
    const pxPerUnit = Math.abs(p1.x - p0.x) * st.el.clientWidth / 2;
    if (!(pxPerUnit > 1)) break;
    const move = need / pxPerUnit / 2 + .08;
    ta.group.position.x -= move; tb.group.position.x += move;
    g.updateMatrixWorld(true); st.bounds = new THREE.Box3().setFromObject(g); st.fit(); st.renderOnce();
  }
  info.innerHTML = '<span class="note">Both stacks share one scale: one row per drawn block. Width varies logarithmically with embedding dimension. Rods show the estimated KV payload per token and block.</span>';
}

export function renderCompare(data, el) {
  root = el; D = data;
  stageObserver = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) draw3D(); });
  $('.diff', el).after(h(`<p class="cache-note note">${cacheScope}</p>`));
  const opts = data.models.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  const pick = (side, label) => `<span class="pick"><span class="pick-t"></span><select data-side="${side}" aria-label="${label}">${opts}</select></span>`;
  $('.cmp-pick', el).innerHTML = `<p class="f-say">Compare ${pick('a', 'First model')} with ${pick('b', 'Second model')}.</p>`;
  pickFallback($('.cmp-pick', el));
  setCompare(data.byId['gpt2-xl'] ? 'gpt2-xl' : data.models[0].id, data.models.at(-1).id, false);
  el.addEventListener('change', e => { const s = e.target.dataset.side; if (!s) return; const a = $('[data-side=a]', el).value, b = $('[data-side=b]', el).value; history.replaceState(null, '', `#/compare/${a}/${b}`); setCompare(a, b, false); });
  addEventListener('atlas:mode', () => A && draw());
  addEventListener('atlas:sheet', e => { if (!e.detail) draw3D(); });
}
export function setCompare(a, b, scroll = true) {
  if (!D.byId[a] || !D.byId[b]) return;
  A = D.byId[a]; B = D.byId[b];
  $('[data-side=a]', root).value = a; $('[data-side=b]', root).value = b;
  for (const p of $$('.cmp-pick .pick', root)) $('.pick-t', p).textContent = D.byId[$('select', p).value].name;
  draw();
  if (scroll) root.scrollIntoView();
}
