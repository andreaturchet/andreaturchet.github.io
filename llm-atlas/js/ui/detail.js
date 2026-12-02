// Model detail sheet: 3D (tower / one block / running) or the full 2D diagram, facts, cited text, sources.
import { esc, h, $, $$, citer, mixChip, flagBadge, mode, setMode, syncMode, three, webglOK } from './common.js';
import { MIX, ARCH_FAMILY, NORM_PLACE, fmtBytes, fmtInt, fmtCtx, fmtDate, cacheEstimate, kvPerTokenText, chaptersForModel, layerCount, contextText, cacheScope, layoutText, actName, normName, normPlace, csa2Mode } from '../data.js';
import { diagram } from '../two/diagram.js';

let stage = null, stageWrap = null, cur = null, tab = 'tower', drawId = 0;
let opener = null, returnTitle = '', dismissing = false;
const atlasTitle = document.title;
const sheet = () => $('#sheet');

function setBackgroundCovered(covered) {
  // The header stays interactive because it carries the 2D/3D switch.
  for (const el of $$('main, body > footer')) el.inert = covered;
  dispatchEvent(new CustomEvent('atlas:sheet', { detail: covered }));
}

function releaseStage() {
  stage?.dispose();
  stage = null;
  stageWrap = null;
}

function facts(m) {
  const a = m.arch, rows = [];
  const r = (k, v) => v != null && v !== '' && rows.push(`<tr><th>${k}</th><td>${v}</td></tr>`);
  r('Released', fmtDate(m.date));
  r('Organisation', esc(m.org));
  r('Family', esc(ARCH_FAMILY[m.family] || m.family));
  r('Parameters', esc(m.params.active ? `${m.params.total} total · ${m.params.active} active` : m.params.total));
  r('Layers', esc(layerCount(m)));
  r('Width (d)', fmtInt(a.d));
  r('Vocabulary', fmtInt(a.vocab));
  r('Context', esc(contextText(m)));
  r('Layer layout', esc(layoutText(m)));
  for (const k of m.mixKeys) {
    const mx = a.mixers[k] || {}, t = mx.type || k;
    const bits = [mx.heads && `${mx.heads} heads`, mx.kvHeads != null && mx.kvHeads !== mx.heads && `${mx.kvHeads} KV heads`, mx.qkHeads && `${mx.qkHeads} Q/K heads`, mx.vHeads && `${mx.vHeads} V heads`, mx.qkHeadDim ? `Q/K width ${mx.qkHeadDim} · V width ${mx.headDim}` : mx.vHeadDim && mx.headDim && mx.vHeadDim !== mx.headDim ? `Q/K width ${mx.headDim} · V width ${mx.vHeadDim}` : mx.headDim && `head dim ${mx.headDim}`, mx.stateDim && `state dim ${mx.stateDim}`, mx.latent && `latent ${mx.latent}`, mx.window && `window ${fmtInt(mx.window)}`, mx.topk && `top-${fmtInt(mx.topk)}`].filter(Boolean).join(' · ');
    r(esc(mx.label || MIX[t]?.name || t), esc(bits) || '–');
  }
  if (a.ffn.moe) { const f = a.ffn.moe; r('Experts', `${fmtInt(f.experts)} learned${f.identity ? ` + ${f.identity} identity` : ''}${f.shared ? ` + ${f.shared} shared` : ''} · ${f.active} routed per token`); }
  if (a.ffn.dense?.hidden) r('Dense FFN', `${fmtInt(a.d)} → ${fmtInt(a.ffn.dense.hidden)}${a.ffn.dense.wideHidden ? ` / ${fmtInt(a.ffn.dense.wideHidden)} from block ${a.ffn.dense.wideFrom}` : ''} · ${esc(actName(a.ffn.dense.act || a.act))}`);
  r('Position', esc(a.posLabel ? a.posLabel.replace(/\*/g, '').replace(/\n/g, ' ') : a.pos));
  r('Normalisation', esc(`${normName(a)} · ${NORM_PLACE[normPlace(a)]}${a.finalNorm === false ? ' · no final norm' : ''}${a.normNote ? ` (${a.normNote})` : ''}`));
  const T = Math.min(a.ctx || 131072, 131072);
  if (a.kvNote) r('KV cache', esc(a.kvNote));
  else { r('KV cache / token', esc(kvPerTokenText(m))); if (a.ctx) r(`KV cache at ${fmtCtx(T)}`, cacheEstimate(m, T)); }
  if (a.residual && a.residual !== 'standard') r('Residual', esc({ mhc: `mHC · ${a.residualStreams || 4} streams`, gated: `Gated residual · ${a.residualStreams || 4} branches`, hc: `Hyper-connections · ${a.residualStreams || 4} streams`, attnres: `Block attention residuals · ${a.residualGroups || 8} groups` }[a.residual] || a.residualLabel || a.residual));
  r('Multi-token prediction', esc(!a.drafter && a.mtpNote ? a.mtpNote : a.mtp ? `${a.mtp} module${a.mtp > 1 ? 's' : ''}` : 'no'));
  if (a.drafter) r('Speculative drafter', esc(a.mtpNote || `${a.drafter}${a.draftLayers ? ` (${a.draftLayers} draft layers)` : ''}`));
  r('Tied embeddings', a.tied == null ? 'not reported' : a.tied ? 'yes' : 'no');
  return `<table class="facts"><tbody>${rows.join('')}</tbody></table><p class="note" style="margin-top:10px">${cacheScope}</p>`;
}

function text(m, data) {
  const { byId, chapters } = data;
  const C = citer(m.sources, `src-${m.id}`);
  const li = arr => (arr || []).map(x => `<li>${esc(x.text)}${C.cite(x.cite)}${x.origin === 'later-work' ? '<span class="origin">later work</span>' : x.origin === 'paper-limitations' ? '<span class="origin">from the paper</span>' : ''}</li>`).join('');
  const expl = (m.explanation || []).map(x => `<p>${esc(x.text)}${C.cite(x.cite)}</p>`).join('');
  const flag = m.flag?.kind ? `<div class="discovery"><b>${m.flag.kind === 'introduced' ? 'Introduced here' : 'Made mainstream here'}</b><p>${esc(m.flag.what)}${C.cite(m.flag.cite)}</p>${m.flag.adoptedBy?.length ? `<p class="adopted">Adopted by ${m.flag.adoptedBy.map(id => byId[id] ? `<a href="#/model/${id}">${esc(byId[id].name)}</a>` : esc(id)).join(', ')}.</p>` : ''}</div>` : '';
  const relChapters = chaptersForModel(m, chapters || []);
  const learn = relChapters.length ? `<h3>Explained in</h3><ul class="d-mech">${relChapters.map(c => `<li><a href="#/chapter/${c.id}">${esc(c.title)}</a></li>`).join('')}</ul>` : '';
  return `${flag}
    <h3>How it works</h3>${expl}
    <h3>Strengths</h3><ul>${li(m.strengths)}</ul>
    <h3>Weaknesses</h3><ul>${li(m.weaknesses)}</ul>
    ${learn}
    <h3>Sources</h3><ol class="srcs">${C.list()}</ol>
    <div class="d-actions">${m.links?.paper ? `<a class="btn" href="${esc(m.links.paper)}" target="_blank" rel="noopener">Read the ${m.sources && Object.values(m.sources).some(s => s.type === 'official-doc') && !Object.values(m.sources).some(s => s.type === 'paper') ? 'official doc' : 'paper'}</a>` : ''}
      ${m.links?.config ? `<a class="btn ghost" href="${esc(m.links.config)}" target="_blank" rel="noopener">config.json</a>` : ''}
      ${m.links?.implementation ? `<a class="btn ghost" href="${esc(m.links.implementation)}" target="_blank" rel="noopener">Block code</a>` : ''}
      <label class="btn ghost" style="display:inline-flex;gap:8px;align-items:center">Compare with <select data-cmp style="border:0;font:inherit;background:none"><option value="">…</option>${Object.values(byId).filter(x => x.id !== m.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label></div>`;
}

async function renderStage(m) {
  const id = ++drawId;
  const box = $('.d-viz', sheet()), tabs = $('.d-tabs', sheet());
  const links = [['paper', 'Report'], ['config', 'Configuration'], ['implementation', 'Block implementation']]
    .filter(([key]) => m.links?.[key])
    .map(([key, label]) => `<a href="${esc(m.links[key])}" target="_blank" rel="noopener">${label}</a>`).join(' · ');
  const evidence = `${m.arch.viewNote ? `<p>${esc(m.arch.viewNote)}</p>` : ''}${links}`;
  if (mode() === '2d' || !webglOK) {
    releaseStage();
    tabs.textContent = 'Read the diagram from bottom to top. Hover, tap, or use Tab to read details.';
    const d = h('<div class="d-diagram"></div>'); d.appendChild(diagram(m)); box.replaceChildren(d);
    if (evidence) box.appendChild(h(`<div class="d-stage" style="margin-top:12px"><div class="view-evidence">${evidence}</div></div>`));
    return;
  }
  if (!tabs.firstElementChild) tabs.innerHTML = '<button data-tab="tower">Whole model</button><button data-tab="block">Open one block</button><button data-tab="run">Watch it run</button>';
  for (const button of $$('[data-tab]', tabs)) {
    const selected = button.dataset.tab === tab;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  const wrap = stageWrap ??= h('<div class="d-stage"><div class="block-controls"></div><div class="stage-box"><span class="stage-hint">drag to turn · hover or tap a part</span></div><div class="stage-info"></div><div class="view-evidence"></div></div>');
  if (wrap.parentElement !== box) box.replaceChildren(wrap);
  $('.view-evidence', wrap).innerHTML = evidence;
  const T = await three();
  if (!T || cur !== m || id !== drawId) return;
  const infoEl = $('.stage-info', wrap), blockControls = $('.block-controls', wrap);
  wrap.classList.toggle('block-view', tab === 'block');
  blockControls.replaceChildren();
  const message = tab === 'block' ? 'Select a block to inspect its operations. Hover or tap a part to read what it does.' :
    tab === 'run' ? 'An illustrative pass over 12 tokens. Follow the orange token up through the blocks; arcs lead to the earlier tokens it may read. Windows are drawn 4 positions wide and sparse layers pick 3, so the patterns can be told apart.' :
    'Read the stack from the embeddings at the bottom to the output layer at the top. Hover or tap a part for its dimensions.';
  const activeStage = stage ??= new T.Stage($('.stage-box', wrap));
  activeStage.opts.onInfo = i => { infoEl.innerHTML = i ? `<b>${esc(i.t)}</b>: ${esc(i.b)}` : `<span class="note">${message}</span>`; };
  activeStage.opts.onPauseChange = null;
  if (tab === 'block') {
    const label = h('<label>Inspect block <select></select></label>');
    const picker = $('select', label);
    for (const l of m.L) {
      if (l.shortcut === 'merge') continue;
      const index = l.i + 1;
      const name = l.mixer.encoderKV ? `${index} · CSA2 ${csa2Mode(l.mixer, index)}` :
        l.shortcut ? `Shortcut layer ${l.i / 2 + 1} · two MLA and dense FFNs` :
        m.arch.separateFfnLayers ? `Block ${index} · source ${l.sourceStart === l.sourceEnd ? 'layer ' + l.sourceStart : 'layers ' + l.sourceStart + '–' + l.sourceEnd} · ${MIX[l.type].short}${l.ffn === 'moe' ? ' + MoE' : ''}` :
        `${index} · ${l.mixer.label || MIX[l.type].name}${l.ffn === 'moe' ? ' + MoE' : ''}`;
      picker.add(new Option(name, String(l.i)));
    }
    blockControls.appendChild(label);
    const block = T.buildAnatomy(m, { onLayer: i => { picker.value = String(i); } });
    picker.addEventListener('change', () => block.select(Number(picker.value)));
    activeStage.show(block);
  } else if (tab === 'run') {
    const controls = h('<div class="run-controls"><button type="button">Pause animation</button><button type="button">Next block</button><span></span></div>');
    blockControls.appendChild(controls);
    const [play, next] = controls.querySelectorAll('button'), caption = $('span', controls);
    const run = T.buildField(m, { onStep(token, word, layer) {
      caption.textContent = `Token ${token + 1} “${word}” · block ${layer.i + 1} of ${m.nLayers} · ${layer.mixer.label || MIX[layer.type].name}`;
    } });
    activeStage.opts.onPauseChange = paused => { play.textContent = paused ? 'Resume animation' : 'Pause animation'; };
    play.addEventListener('click', () => { activeStage.paused = !activeStage.paused; });
    next.addEventListener('click', () => {
      activeStage.paused = true;
      run.step(activeStage.t, activeStage.pulse);
      activeStage.invalidate();
    });
    activeStage.show(run);
  } else {
    activeStage.show(T.buildTower(m));
  }
}

export function openDetail(m, data) {
  if (cur === m) return;
  const s = sheet(), opening = s.hidden;
  if (opening) {
    opener ??= document.activeElement;
    returnTitle = document.title;
  }
  document.title = `${m.name} · ${atlasTitle}`;
  cur = m;
  s.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(m.name)}">
    <div class="sheet-head"><span class="note">${esc(m.org)} · ${fmtDate(m.date)} · ${esc(ARCH_FAMILY[m.family] || '')}</span><button class="close" aria-label="Close">×</button></div>
    <div class="d-hero"><h2>${esc(m.name)}</h2><div class="keys">${flagBadge(m.flag)}${m.mixTypes.map(t => mixChip(t)).join('')}</div><p class="summary">${esc(m.summary)}</p></div>
    <div class="d-tabs"></div><div class="d-viz"></div>
    <div class="d-body"><div>${facts(m)}</div><div class="d-text">${text(m, data)}</div></div></div>`;
  s.hidden = false; document.body.style.overflow = 'hidden';
  if (opening) setBackgroundCovered(true);
  syncMode();
  $('.close', s).focus({ preventScroll: true });
  renderStage(m);
  $('.sheet-panel', s).scrollTop = 0;
}
export function closeDetail() {
  const s = sheet(); if (s.hidden) return;
  s.hidden = true; document.body.style.overflow = '';
  releaseStage();
  cur = null;
  dismissing = false;
  document.title = returnTitle;
  setBackgroundCovered(false);
  if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
  opener = null;
}
export function initDetail(data, navigate) {
  const s = sheet();
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href^="#/model/"]');
    const hash = link?.getAttribute('href');
    if (!hash || !Object.hasOwn(data.byId, hash.slice('#/model/'.length)) || link.getAttribute('target')) return;
    e.preventDefault();
    if (s.hidden) {
      opener = link;
      history.pushState({ atlasModelSheet: true }, '', hash);
    } else {
      history.replaceState(history.state, '', hash);
    }
    navigate();
  });
  function dismiss() {
    if (dismissing) return;
    if (history.state?.atlasModelSheet) {
      dismissing = true;
      history.back();
      return;
    }
    history.replaceState(history.state, '', '#gallery');
    navigate();
    const heading = $('#gallery h2');
    heading.scrollIntoView({ block: 'center', behavior: 'instant' });
    heading.focus({ preventScroll: true });
  }
  s.addEventListener('click', e => {
    const citation = e.target.closest('.cite a');
    if (citation) {
      e.preventDefault();
      const ref = document.getElementById(citation.hash.slice(1));
      ref?.scrollIntoView({block:'center'});
      ref?.querySelector('a')?.focus({preventScroll:true});
      return;
    }
    const modeButton = e.target.closest('.mode button');
    if (modeButton) { setMode(modeButton.dataset.mode); return; }
    if (e.target === s || e.target.closest('.close')) { dismiss(); return; }
    const b = e.target.closest('[data-tab]'); if (b && cur && tab !== b.dataset.tab) { tab = b.dataset.tab; renderStage(cur); }
  });
  s.addEventListener('change', e => { if (e.target.dataset.cmp !== undefined && e.target.value && cur) location.hash = `#/compare/${cur.id}/${e.target.value}`; });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !s.hidden) dismiss(); });
  addEventListener('atlas:mode', () => { if (cur) renderStage(cur); });
}
