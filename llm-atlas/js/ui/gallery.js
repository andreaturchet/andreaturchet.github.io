// Model gallery: search, filters, sort; thumbnails are tower renders (3D) or layer strips (2D).
// The home page keeps a compact teaser — the latest arrivals and an arrow; the full atlas
// (lineage, filters, every card) lives on its own page at #/models, like the chapters.
import { esc, h, $, $$, mixChip, flagBadge, paramsNum, mode, three, webglOK, pickFallback } from './common.js';
import { MIX, ARCH_FAMILY, FAMILY_LABEL, fmtDate } from '../data.js';
import { strip } from '../two/strip.js';
import { renderLineage } from './lineage.js';

const thumbs = new Map();
let queue = [], busy = false, pumpGen = 0, releaseTimer = null, threeMod = null;
function scheduleRelease() {
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => { if (!busy && !queue.length) threeMod?.releaseSnapshot?.(); }, 1500);
}
async function pump() {
  if (busy) return;
  busy = true;
  clearTimeout(releaseTimer);
  const gen = pumpGen;
  const T = await three();
  threeMod = T;
  if (!T || gen !== pumpGen) { busy = false; if (queue.length && mode() === '3d') pump(); return; }
  while (queue.length && mode() === '3d' && gen === pumpGen) {
    const { m, img } = queue.shift();
    if (!thumbs.has(m.id)) thumbs.set(m.id, T.snapshot(T.buildTower(m, { thumb: true }), 520, 416));
    img.src = thumbs.get(m.id);
    await new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 120 }) : setTimeout(r, 16));
  }
  busy = false;
  if (queue.length && mode() === '3d') pump();
  else scheduleRelease();
}

export function renderGallery(data, home, view) {
  const { models } = data;
  const root = document.documentElement, homeTitle = document.title;
  // The full atlas is a page of its own: the chapter's head, then the lineage, the filters and every card.
  view.innerHTML = `
    <header class="ch-head mv-head">
      <p class="ch-back"><a href="#top">Atlas home</a></p>
      <h2 tabindex="-1">The models</h2>
      <p class="mv-desc">All ${models.length} documented architectures, from the 2017 Transformer to ${fmtDate(models.reduce((d, m) => m.date > d ? m.date : d, ''))}. Open a card for the full figure, the facts and the sources.</p>
    </header>
    <div class="lineage-host"></div>
    <div class="filters"></div>
    <div class="grid"></div>`;
  const lineage = renderLineage(data, $('.lineage-host', view));
  // The filters are one sentence. Its underlined words are native selects laid invisibly over the text,
  // so the browser supplies the menus, the keyboard handling and the phone pickers.
  const famOrder = ['encdec', 'dense', 'moe', 'hybrid', 'recurrent', 'looped'];   // same order as the lineage rows
  const fams = [...new Set(models.map(m => m.family))].sort((x, y) => famOrder.indexOf(x) - famOrder.indexOf(y));
  const attnFams = [...new Set(models.flatMap(m => m.mixTypes.map(t => MIX[t]?.fam)).filter(Boolean))];
  const attnSay = { attn: 'full attention', window: 'a sliding window', linear: 'a fixed-size state', latent: 'latent attention', sparse: 'sparse attention', enc: 'an encoder' };
  const st = { q: '', fam: '', attn: '', year: '', flag: '', sort: 'new' };
  // each option: [value, words used in the sentence, label in the menu]
  const picks = {
    fam: { label: 'Family', opts: [['', 'every family', 'Every family'], ...fams.map(f => [f, `the ${(ARCH_FAMILY[f] || f).toLowerCase()} family`, ARCH_FAMILY[f] || f])] },
    attn: { label: 'Attention', opts: [['', 'any attention', 'Any attention'], ...attnFams.map(f => [f, attnSay[f] || (FAMILY_LABEL[f] || f).toLowerCase(), FAMILY_LABEL[f] || f])] },
    year: { label: 'Year', opts: [['', 'any year', 'Any year'], ['old', '2017–2023', '2017–2023'], ['2024', '2024', '2024'], ['2025', '2025', '2025'], ['2026', '2026', '2026']] },
    flag: { label: 'Milestone', opts: [['', 'all of them', 'All of them'], ['introduced', 'only those that introduced a mechanism', 'Introduced a mechanism'], ['mainstream', 'only those that made one mainstream', 'Made one mainstream']] },
    sort: { label: 'Order', opts: [['new', 'newest first', 'Newest first'], ['old', 'oldest first', 'Oldest first'], ['size', 'largest first', 'Largest first'], ['az', 'from A to Z', 'A to Z']] },
  };
  const pick = k => `<span class="pick" data-k="${k}"><span class="pick-t">${esc(picks[k].opts[0][1])}</span><select aria-label="${picks[k].label}">${picks[k].opts.map(([v, , t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></span>`;
  $('.filters', view).innerHTML = `
    <p class="f-say">Models from ${pick('fam')} with ${pick('attn')}, released in ${pick('year')}. Show ${pick('flag')}, ${pick('sort')}.</p>
    <div class="f-foot">
      <input type="search" placeholder="Search by name, lab or mechanism" aria-label="Search models">
      <span class="count" aria-live="polite"></span>
      <button type="button" class="f-clear" hidden>Clear filters</button>
    </div>`;
  const grid = $('.grid', view);
  const cards = new Map(models.map(m => {
    const c = h(`<a class="card" href="#/model/${m.id}" data-id="${m.id}">
      <div class="thumb"></div>
      <div class="body">
        <div class="top"><span>${fmtDate(m.date)}</span>${flagBadge(m.flag)}</div>
        <h3>${esc(m.name)}</h3>
        <p class="org">${esc(m.org)} · ${esc(m.params.active ? `${m.params.total} total, ${m.params.active} active` : m.params.total)}</p>
        <p class="sum">${esc(m.summary)}</p>
        <div class="keys">${m.mixTypes.map(t => mixChip(t)).join('')}${m.arch.ffn.moe ? `<span class="key" style="--c:#ff5a36">MoE</span>` : ''}</div>
      </div></a>`);
    return [m.id, c];
  }));
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } }, { rootMargin: '300px' });
  function fill(card) {
    const m = data.byId[card.dataset.id], th = $('.thumb', card); th.innerHTML = '';
    if (mode() === '3d' && webglOK) { const img = new Image(); img.alt = `3D layer stack of ${m.name}`; th.appendChild(img); if (thumbs.has(m.id)) img.src = thumbs.get(m.id); else { queue.push({ m, img }); pump(); } }
    else th.appendChild(strip(m));
  }
  const empty = h('<p class="grid-empty">No model matches these filters.</p>');
  function apply() {
    const q = st.q.trim().toLowerCase();
    let list = models.filter(m => {
      if (q && !(m.name + ' ' + m.org + ' ' + m.summary + ' ' + m.mixTypes.map(t => MIX[t]?.name).join(' ') + ' ' + (m.flag?.what || '')).toLowerCase().includes(q)) return false;
      if (st.year === 'old' && m.year > 2023) return false;
      if (st.year && st.year !== 'old' && m.year !== +st.year) return false;
      if (st.fam && m.family !== st.fam) return false;
      if (st.attn && !m.mixTypes.some(t => MIX[t]?.fam === st.attn)) return false;
      if (st.flag && m.flag?.kind !== st.flag) return false;
      return true;
    });
    const s = { new: (a, b) => b.date.localeCompare(a.date), old: (a, b) => a.date.localeCompare(b.date), size: (a, b) => paramsNum(b.params.total) - paramsNum(a.params.total), az: (a, b) => a.name.localeCompare(b.name) }[st.sort];
    list = list.sort(s);
    grid.replaceChildren(...(list.length ? list.map(m => cards.get(m.id)) : [empty]));
    const filtering = Boolean(q || st.fam || st.attn || st.year || st.flag);
    $('.count', view).textContent = filtering ? `${list.length} of ${models.length} models` : `${models.length} models`;
    $('.f-clear', view).hidden = !filtering;
    lineage.setFilter(list.map(m => m.id), filtering);
  }
  const filters = $('.filters', view), search = $('input[type=search]', filters);
  const sync = () => $$('.pick', filters).forEach(el => {     // the sentence always says what the grid shows
    const k = el.dataset.k, o = picks[k].opts.find(x => x[0] === st[k]) || picks[k].opts[0];
    $('select', el).value = o[0]; $('.pick-t', el).textContent = o[1];
    el.classList.toggle('set', o !== picks[k].opts[0]);
  });
  search.addEventListener('input', () => { st.q = search.value; apply(); });
  filters.addEventListener('change', e => { const el = e.target.closest('.pick'); if (!el) return; st[el.dataset.k] = e.target.value; sync(); apply(); });
  pickFallback(filters);
  $('.f-clear', filters).addEventListener('click', () => { Object.assign(st, { q: '', fam: '', attn: '', year: '', flag: '' }); search.value = ''; sync(); apply(); });
  cards.forEach(c => io.observe(c));
  // The home page keeps a teaser: the latest arrivals, and an arrow to the full atlas.
  const teaserGrid = $('.teaser-grid', home);
  const teaserIds = [...models].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map(m => m.id);
  const applyTeaser = () => teaserGrid.replaceChildren(...teaserIds.map(id => cards.get(id)));
  $('.more-t', home).textContent = `All ${models.length} models`;
  apply();
  applyTeaser();
  addEventListener('atlas:mode', () => {
    pumpGen++;
    queue = [];
    if (mode() !== '3d') { clearTimeout(releaseTimer); threeMod?.releaseSnapshot?.(); }
    cards.forEach(c => { $('.thumb', c).innerHTML = ''; io.observe(c); });
  });

  let current = false;
  return {
    open() {
      if (current) return;
      current = true;
      root.dataset.view = 'models';
      document.title = `The models · ${homeTitle}`;
      apply();
      lineage.relayout();
      scrollTo({ top: 0, behavior: 'instant' });
      $('h2', view).focus({ preventScroll: true });
    },
    close() {
      if (!current) return;
      current = false;
      delete root.dataset.view;
      document.title = homeTitle;
      applyTeaser();
    },
  };
}
