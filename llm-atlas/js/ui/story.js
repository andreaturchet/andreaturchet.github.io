// The mechanisms: twelve cards on the home page, and one chapter at a time at #/chapter/<id>.
// The SVG and the shared WebGL scene each have their own reading guide.
import { esc, h, $, docCiter, mode, three, webglOK } from './common.js';
import { chapterFigure } from '../two/figures.js';
import { MIX, hex, modelsForChapter } from '../data.js';

export const chapterHref = id => `#/chapter/${id}`;

export function renderStory(data, home, view, toc) {
  const { chapters, byId } = data;
  const meta = c => `${c.n} of ${chapters.length}${c.tag ? ` · ${esc(c.tag)}` : ''}`;
  toc.innerHTML = chapters.map(c => `<li><a href="${chapterHref(c.id)}">${esc(c.title)}</a></li>`).join('');
  // The photograph is decorative here: the title next to it names the chapter.
  $('.grid', home).innerHTML = chapters.map(c => `<a class="card ch-card" href="${chapterHref(c.id)}">
      <div class="thumb"><img src="${esc(c.plate)}" alt="" loading="lazy" width="1600" height="900"></div>
      <div class="body"><div class="top"><span>${meta(c)}</span></div><h3>${esc(c.title)}</h3><p class="sum">${esc(c.caption)}</p></div>
    </a>`).join('');

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const playLabel = paused => paused ? 'Resume animation' : 'Pause animation';
  const built = new Map();
  function build(c) {
    const C = docCiter(c.sources, `src-${c.id}`);
    const idea = c.idea ? `<p class="ch-idea">${esc(c.idea)}</p>` : '';
    const para = p => `<p>${esc(p.text)}${C.cite(p.cite)}</p>`;
    // A chapter has either the short body or the long explanation, written as titled sections.
    const body = c.explain?.length ? c.explain.map((s, i) => `<h3 tabindex="-1" data-sec="${i}">${esc(s.h)}</h3>${s.paras.map(para).join('')}`).join('') : (c.body || []).map(para).join('');
    // Contents of the page: the sections of the explanation, then the two study blocks every chapter has.
    const jump = (to, label) => `<li><a href="${chapterHref(c.id)}" data-jump="${to}">${esc(label)}</a></li>`;
    const toc = c.explain?.length ? `<nav class="ch-toc" aria-label="Sections of this chapter"><ol>${c.explain.map((s, i) => jump(i, s.h)).join('')}${jump('steps', 'Step by step')}${jump('check', 'Check your understanding')}</ol></nav>` : '';
    const pitfall = c.pitfall ? `<h3>Easy to get wrong</h3><p>${esc(c.pitfall)}</p>` : '';
    // Optional study blocks: a worked example in plain view, and a longer explanation behind a disclosure.
    const example = c.example ? `<h3>With numbers</h3>${c.example.text.map((t, i, a) => `<p>${esc(t)}${i === a.length - 1 ? C.cite(c.example.cite) : ''}</p>`).join('')}` : '';
    const deeper = c.deeper?.length ? `<details class="ch-more"><summary>Going deeper</summary>${c.deeper.map(p => `<p>${esc(p.text)}${C.cite(p.cite)}</p>`).join('')}</details>` : '';
    // Optional code sketch behind a disclosure; comments are set in a lighter colour.
    const k = c.code, code = k ? `<details class="ch-more ch-code"><summary>${esc(k.summary)}</summary><p>${esc(k.intro)}</p>
      <pre><code>${k.text.trimEnd().split('\n').map(l => { const i = l.indexOf('#'); return i < 0 ? esc(l) : `${esc(l.slice(0, i))}<span class="code-note">${esc(l.slice(i))}</span>`; }).join('\n')}</code></pre>
      <p>${esc(k.note.text)}${C.cite(k.note.cite)}</p>${k.link ? `<p><a href="${esc(k.link.url)}" target="_blank" rel="noopener">${esc(k.link.label)}</a></p>` : ''}</details>` : '';
    const evidence = c.evidence ? `<h3>What the study found</h3><p>${esc(c.evidence.text)}${C.cite(c.evidence.cite)}</p>` : '';
    const models = modelsForChapter(c, data.models).map(m =>
      `<a class="key" style="--c:${hex(MIX[m.mixTypes[0]]?.color ?? 0x999999)}" href="#/model/${m.id}">${esc(m.name)}</a>`).join('');
    const i = chapters.indexOf(c), prev = chapters[i - 1], next = chapters[i + 1];
    const step = (x, cls, label) => x ? `<a class="${cls}" href="${chapterHref(x.id)}"><span>${label}</span>${x.n}. ${esc(x.title)}</a>` : `<span class="${cls}"></span>`;
    const el = h(`<article class="chapter" id="ch-${c.id}" data-ch="${c.id}">
      <header class="ch-head"><p class="ch-back"><a href="#story">All mechanisms</a></p><p class="ch-num">${meta(c)}</p><h2 tabindex="-1">${esc(c.title)}</h2></header>
      <figure class="plate"><img src="${esc(c.plate)}" alt="${esc(c.plateAlt)}" width="1600" height="900"><figcaption>${esc(c.caption)}</figcaption></figure>
      <div class="ch-grid">
        ${idea}<div class="ch-text">${toc}${body}</div>
        <figure class="ch-stage">
          <div class="stage-box"><div class="fig2d"></div><div class="slot3d only3d"></div><span class="stage-hint only3d">Drag to rotate</span><button class="scene-play only3d" type="button">${playLabel(reducedMotion.matches)}</button></div>
          <figcaption><p class="guide2d">${esc(c.guide)}</p><p class="guide3d">${esc(c.stageNote)}</p><div class="stage-info"></div></figcaption>
        </figure>
        <div class="ch-study">
          <h3 tabindex="-1" data-sec="steps">Step by step</h3><ol class="ch-steps">${c.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
          ${code}${example}${deeper}
          ${pitfall}
          <div class="check"><h3 tabindex="-1" data-sec="check">Check your understanding</h3><p>${esc(c.question)}</p><details><summary>Show the answer</summary><p>${esc(c.answer)}</p></details></div>
          ${evidence}
          <div class="ch-models"><span>Models that use it</span><div class="keys">${models}</div></div>
          <details class="ch-refs"><summary>Sources and passages</summary><ol class="refs">${C.list()}</ol></details>
        </div>
      </div>
      <nav class="ch-pager" aria-label="Other chapters">${step(prev, 'prev', 'Previous')}<a class="all" href="#story">All mechanisms</a>${step(next, 'next', 'Next')}</nav>
    </article>`);
    const fig = chapterFigure(c.id, data);
    const figSvg = fig.tagName.toLowerCase() === 'svg' ? fig : fig.querySelector('svg');
    if (figSvg) figSvg.setAttribute('aria-label', c.guide);
    $('.fig2d', el).appendChild(fig);
    built.set(c.id, el);
    return el;
  }

  // One WebGL stage serves every chapter: its canvas moves into the chapter on screen.
  let stage = null, active = null, holder = null, generation = 0;
  async function activate(el) {
    const request = ++generation;
    active?.classList.remove('has-scene');
    if (active) $('.stage-info', active).textContent = '';
    active = el;
    if (!el || mode() !== '3d' || !webglOK || view.closest('[inert]')) return;
    const T = await three();
    if (!T || request !== generation || mode() !== '3d' || view.closest('[inert]')) return;
    holder ||= document.createElement('div');
    $('.slot3d', el).appendChild(holder);
    el.classList.add('has-scene');
    if (!stage) stage = new T.Stage(holder, {
      onInfo: i => { if (active) $('.stage-info', active).textContent = i ? `${i.t}: ${i.b}` : ''; },
      onPauseChange: paused => { if (active?.classList.contains('has-scene')) $('.scene-play', active).textContent = playLabel(paused); },
    });
    const manualPause = el.dataset.manual ? $('.scene-play', el).textContent === playLabel(true) : null;
    stage.show(T.chapterScene(el.dataset.ch, data));
    if (manualPause !== null) stage.paused = manualPause;
    stage.resize();
    rest();
  }
  addEventListener('atlas:mode', () => activate(active));
  addEventListener('atlas:sheet', e => {
    if (!e.detail && mode() === '3d' && active && !active.classList.contains('has-scene')) activate(active);
  });
  // The animation runs while the reader is at the top of the chapter and rests once they are into the long text,
  // where the figure stays beside it. After the reader has used the button, the choice is theirs.
  function rest() {
    if (!stage || !active?.classList.contains('has-scene') || active.dataset.manual) return;
    const mark = active.querySelector('.ch-text h3[data-sec="1"]');
    const far = !!mark && mark.getBoundingClientRect().top < innerHeight * .4;
    stage.paused = far ? true : null;
  }
  addEventListener('scroll', rest, { passive: true });
  view.addEventListener('click', e => {
    const el = e.target.closest('.chapter');
    if (e.target.matches('.scene-play') && stage) { el.dataset.manual = '1'; stage.paused = !stage.paused; }
    // Notes and the contents list move inside the page. Their links must not change the address, which the router reads.
    const note = e.target.closest('.cite a'), to = e.target.closest('[data-jump]');
    if (note) {
      e.preventDefault();
      $('.ch-refs', el).open = true;
      const ref = document.getElementById(note.getAttribute('href').slice(1));
      el.querySelectorAll('.refs .hit').forEach(x => x.classList.remove('hit'));
      ref?.classList.add('hit');
      ref?.scrollIntoView({ block: 'center' });
      ref?.closest('.refs > li')?.querySelector('a')?.focus({ preventScroll: true });
    } else if (to) {
      e.preventDefault();
      const target = el.querySelector(`[data-sec="${to.dataset.jump}"]`);
      target?.scrollIntoView({ block: 'start' });
      target?.focus({ preventScroll: true });
    }
  });

  const root = document.documentElement, homeTitle = document.title;
  let current = null;
  return {
    open(c) {
      if (current === c.id) return;
      const el = built.get(c.id) || build(c);
      if (!el.dataset.manual) $('.scene-play', el).textContent = playLabel(reducedMotion.matches);   // an automatic rest does not carry over
      view.replaceChildren(el);
      current = c.id;
      root.dataset.view = 'chapter';
      document.title = `${c.title} · ${homeTitle}`;
      scrollTo({ top: 0, behavior: 'instant' });
      $('h2', el).focus({ preventScroll: true });
      activate(el);
    },
    close() {
      if (!current) return;
      current = null;
      delete root.dataset.view;
      document.title = homeTitle;
      activate(null);
    },
  };
}
