// Boot: load data, render every section, wire the 2D/3D switch and the hash router.
import { loadData } from './data.js';
import { $, $$, esc, setMode, syncMode, initTip } from './ui/common.js';
import { renderStory } from './ui/story.js';
import { renderGallery } from './ui/gallery.js';
import { openDetail, closeDetail, initDetail } from './ui/detail.js';
import { renderCompare, setCompare } from './ui/compare.js';

function renderSources(data, root) {
  // The same document is often cited through two addresses (arXiv abstract and HTML, or two views of one file):
  // list it once, under its arXiv id, its file path or its title.
  const arxiv = u => u.match(/arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})/)?.[1];
  const keyOf = s => arxiv(s.url) || s.url.replace(/\/(?:blob|resolve|raw)\//, '/');
  const all = new Map(), byTitle = new Map();
  for (const owner of [...data.models, ...data.chapters]) for (const s of Object.values(owner.sources || {})) {
    if (!s.url) continue;
    const t = s.title.trim().toLowerCase(), k = byTitle.get(t) || keyOf(s), prev = all.get(k);
    byTitle.set(t, k);
    const url = arxiv(s.url) ? `https://arxiv.org/abs/${arxiv(s.url)}` : s.url;
    if (!prev || (!/\(\d{4}\)$/.test(prev.title) && /\(\d{4}\)$/.test(s.title))) all.set(k, { ...s, url });   // keep the dated title
  }
  const list = [...all.values()].sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  $('.src-cols', root).innerHTML = list.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>${s.type && s.type !== 'paper' ? `<span class="tag">${esc(s.type.replace('-', ' '))}</span>` : ''}</li>`).join('');
  $('.src-count', root).textContent = list.length;
}

// Addresses: #/model/<id> opens a sheet over whatever is on screen; #/chapter/<id> replaces the home page with
// one chapter; #/models replaces it with the full model atlas; anything else is the home page.
let homeHash = '';
let homePosition = null;
function route(data, story, gallery) {
  let h = location.hash, m;
  if ((m = h.match(/^#ch-([\w-]+)$/)) && data.chapters.some(c => c.id === m[1])) {   // links from before chapters had their own view
    h = `#/chapter/${m[1]}`;
    history.replaceState(null, '', location.pathname + location.search + h);
  }
  if ((m = h.match(/^#\/model\/([\w.-]+)$/)) && Object.hasOwn(data.byId, m[1])) { openDetail(data.byId[m[1]], data); return; }
  closeDetail();
  const chapterId = h.match(/^#\/chapter\/([\w-]+)/)?.[1];
  const chapter = chapterId && data.chapters.find(c => c.id === chapterId);
  const models = h === '#/models';
  // Keep the original home position while switching between full views.
  if (chapter || models) homePosition ??= { hash: homeHash, y: scrollY };
  if (!chapter) story.close();
  if (!models) gallery.close();
  if (chapter) { story.open(chapter); return; }
  if (models) { gallery.open(); return; }

  const syncScroll = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
  const was = homePosition;
  homePosition = null;
  homeHash = h;
  if ((m = h.match(/^#\/compare\/([\w.-]+)\/([\w.-]+)/))) setCompare(m[1], m[2]);
  else if (h === '#top') scrollTo({ top: 0, behavior: 'instant' });
  else if (was) {
    // Leaving a full page: back where the reader was, or at the section they asked for (it was hidden until now).
    if (h === was.hash) scrollTo({ top: was.y, behavior: 'instant' });
    else if (/^#[\w-]+$/.test(h)) document.getElementById(h.slice(1))?.scrollIntoView({ behavior: 'instant' });
    else scrollTo({ top: 0, behavior: 'instant' });
  }
  syncScroll();
}

async function boot() {
  const syncScroll = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', syncScroll, { passive: true });
  syncScroll();
  syncMode();
  initTip();
  $$('.mode button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const data = await loadData();
  $('#n-models').textContent = data.models.length;
  const story = renderStory(data, $('#story'), $('#chapter-view'), $('#toc'));
  const gallery = renderGallery(data, $('#gallery'), $('#models-view'));
  renderCompare(data, $('#compare'));
  renderSources(data, $('#sources'));
  const navigate = () => route(data, story, gallery);
  initDetail(data, navigate);
  addEventListener('hashchange', navigate);
  navigate();
}
boot().catch(err => { console.error(err); const el = document.querySelector('#story .grid'); if (el) el.innerHTML = `<p class="prose note">The data could not be loaded (${esc(err.message)}).</p>`; });
