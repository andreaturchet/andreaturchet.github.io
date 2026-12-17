"use strict";
// Lot flow view for the fab-baselines page.
// A toy two-tool line. It shows how lots move under two decision orders.
// It is not PySCFabSim and it produces no SMT2020 result.
(function (root) {
  // ---------------------------------------------------------------- engine
  const PARAMS = {
    clean: 5,                         // minutes per lot at wet clean
    implant: {X: 12, Y: 16, Z: 20},   // minutes per lot at implant, by setup
    change: {X: 6, Y: 10, Z: 14},     // minutes to change the implant setup, by target
    minRun: 3,                        // lots per setup before a change is preferred
    startSetup: "X"
  };
  const KEY_NAMES = {
    minrun: "Minimum run", cqt: "Active CQT", prio: "Lot priority", match: "Setup match",
    setupTime: "Least setup time", fifo: "FIFO", cr: "CR", edd: "Earliest due date",
    srpt: "Shortest remaining", spt: "Shortest operation", qtslack: "CQT time left (simplified QTS)",
    release: "Earlier release"
  };
  // Page layer name -> ranking keys. A layer with alternatives lets the reader pick one.
  const LAYERS = {
    "Minimum run": ["minrun"], "Active CQT": ["cqt"], "Lot priority": ["prio"],
    "Setup match": ["match"], "Least setup time": ["setupTime"],
    "FIFO or CR": {alt: ["fifo", "cr"]}, "CR or FIFO": {alt: ["cr", "fifo"]},
    // The pilot code breaks equal FIFO arrival by due date. "then" adds keys after one alternative.
    "FIFO + due date, or CR": {alt: ["fifo", "cr"], then: {fifo: ["edd"]}},
    "Five tie-breaks": {alt: ["fifo", "cr", "edd", "srpt", "spt"]},
    "QTCR or slack": ["qtslack"], "CR": ["cr"], "FIFO": ["fifo"],
    "Earlier release": ["release"], "Shortest remaining": ["srpt"],
    "FIFO or EDD": {alt: ["fifo", "edd"]}
  };

  function resolveRule(layers, choice) {
    const keys = [];
    let alts = null;
    for (const layer of layers) {
      const entry = LAYERS[layer];
      if (!entry) return {keys: [], alts: null, unsupported: layer};
      if (Array.isArray(entry)) keys.push(...entry);
      else {
        alts = entry.alt;
        const pick = alts.includes(choice) ? choice : alts[0];
        keys.push(pick, ...((entry.then && entry.then[pick]) || []));
      }
    }
    return {keys, alts, unsupported: null};
  }
  // The alternative a rule uses, or null when its order has no alternatives.
  function pickedKey(rule) {
    return rule.alts ? rule.keys.find(k => rule.alts.includes(k)) || null : null;
  }
  // Losers of one decision, grouped by the key each lost on, in ranking order. "tie" comes last.
  function groupLosers(decision, keys) {
    const groups = [];
    for (const key of keys.concat("tie")) {
      const lots = decision.over.filter(id => decision.lostOn[id] === key);
      if (lots.length && !groups.some(g => g.key === key)) groups.push({key, lots});
    }
    return groups;
  }

  // Deterministic, non-delay simulation of release -> wet clean -> implant.
  function simulate(lotsIn, keys, params) {
    const p = Object.assign({}, PARAMS, params);
    const lots = lotsIn.map(l => Object.assign({}, l, {
      cleanStart: null, cleanEnd: null, pick: null, implantStart: null, implantEnd: null,
      cqtDeadline: null, cqtMissed: false
    }));
    const pending = lots.slice().sort((a, b) => a.release - b.release || a.id - b.id);
    const queue = {clean: [], implant: []};
    const tool = {clean: {lot: null, freeAt: 0}, implant: {lot: null, freeAt: 0, setup: p.startSetup, run: 0}};
    const blocks = [], decisions = [];
    const work = (l, t) => (t === "clean" ? p.clean : 0) + p.implant[l.setup];
    const differs = (l, t) => t === "implant" && l.setup !== tool.implant.setup;
    // Lower value wins for every key.
    const measure = {
      minrun: (l, t) => differs(l, t) && tool.implant.run > 0 && tool.implant.run < p.minRun ? 1 : 0,
      cqt: (l, t) => t === "implant" && l.cqt ? 0 : 1,
      prio: l => l.priority,
      match: (l, t) => differs(l, t) ? 1 : 0,
      setupTime: (l, t) => differs(l, t) ? p.change[l.setup] : 0,
      fifo: (l, t) => t === "clean" ? l.release : l.cleanEnd,
      cr: (l, t, now) => (l.due - now) / work(l, t),
      edd: l => l.due,
      srpt: (l, t) => work(l, t),
      spt: (l, t) => t === "clean" ? p.clean : p.implant[l.setup],
      qtslack: (l, t, now) => t === "implant" && l.cqt ? l.cqtDeadline - now : Infinity,
      release: l => l.release
    };
    function choose(t, now) {
      const scored = queue[t].map(l => ({l, v: keys.map(k => measure[k](l, t, now))}));
      scored.sort((a, b) => {
        for (let i = 0; i < keys.length; i++) if (a.v[i] !== b.v[i]) return a.v[i] < b.v[i] ? -1 : 1;
        return a.l.id - b.l.id;
      });
      const best = scored[0];
      // First key on which each waiting lot lost to the winner, or "tie".
      const lostOn = {};
      for (const other of scored.slice(1)) {
        const i = keys.findIndex((k, j) => best.v[j] !== other.v[j]);
        lostOn[other.l.id] = i < 0 ? "tie" : keys[i];
      }
      // by: the key that separated the winner from the runner-up. null: only one lot was waiting.
      const by = scored.length > 1 ? lostOn[scored[1].l.id] : null;
      decisions.push({t: now, tool: t, picked: best.l.id, over: scored.slice(1).map(s => s.l.id), by, lostOn});
      queue[t].splice(queue[t].indexOf(best.l), 1);
      return best.l;
    }
    let now = 0;
    for (;;) {
      const times = [];
      if (pending.length) times.push(pending[0].release);
      if (tool.clean.lot) times.push(tool.clean.freeAt);
      if (tool.implant.lot) times.push(tool.implant.freeAt);
      if (!times.length) break;
      now = Math.min(...times);
      if (tool.clean.lot && tool.clean.freeAt <= now) {
        const l = tool.clean.lot;
        l.cleanEnd = now;
        if (l.cqt) l.cqtDeadline = now + l.cqt;     // l.cqt: minutes allowed from clean end to implant start
        queue.implant.push(l);
        tool.clean.lot = null;
      }
      if (tool.implant.lot && tool.implant.freeAt <= now) {
        tool.implant.lot.implantEnd = now;
        tool.implant.lot = null;
      }
      while (pending.length && pending[0].release <= now) queue.clean.push(pending.shift());
      if (!tool.clean.lot && queue.clean.length) {
        const l = choose("clean", now);
        l.cleanStart = now;
        tool.clean.lot = l;
        tool.clean.freeAt = now + p.clean;
        blocks.push({tool: "clean", kind: "run", from: now, to: tool.clean.freeAt, lot: l.id, setup: l.setup});
      }
      if (!tool.implant.lot && queue.implant.length) {
        const l = choose("implant", now), m = tool.implant;
        let start = now;
        l.pick = now;
        if (l.setup !== m.setup) {
          start = now + p.change[l.setup];
          blocks.push({tool: "implant", kind: "setup", from: now, to: start, lot: l.id, setup: l.setup});
          m.setup = l.setup;
          m.run = 1;
        } else m.run++;
        l.implantStart = start;
        l.cqtMissed = Boolean(l.cqt) && start > l.cqtDeadline;
        m.lot = l;
        m.freeAt = start + p.implant[l.setup];
        blocks.push({tool: "implant", kind: "run", from: start, to: m.freeAt, lot: l.id, setup: l.setup});
      }
    }
    return {lots, blocks, decisions, end: now, params: p};
  }

  // Counts for everything that happened up to time t.
  function statsAt(sim, t) {
    const p = sim.params;
    const done = sim.lots.filter(l => l.implantEnd <= t);
    const ratios = done.map(l => (l.implantEnd - l.release) / (p.clean + p.implant[l.setup]));
    return {
      total: sim.lots.length,
      finished: done.length,
      setupChanges: sim.blocks.filter(b => b.kind === "setup" && b.from <= t).length,
      cqtMissed: sim.lots.filter(l => l.cqt && l.cleanEnd !== null && l.cqtDeadline < Math.min(t, l.implantStart)).length,
      late: done.filter(l => l.implantEnd > l.due).length,
      flowFactor: ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null
    };
  }

  // Due date = release + raw processing time x a factor by priority class x a tightness.
  // cqt is the window in minutes from clean end to implant start, or 0 for no window.
  const DUE_FACTOR = [3, 4, 6];
  function lot(id, release, setup, priority, cqt, tight) {
    const raw = PARAMS.clean + PARAMS.implant[setup];
    return {id, release, setup, priority, cqt: cqt || 0, due: Math.round(release + raw * DUE_FACTOR[priority] * (tight || 1))};
  }
  function randomLots(seed, count) {
    let s = (seed >>> 0) || 1;
    const rnd = () => {                     // mulberry32
      s = (s + 0x6D2B79F5) >>> 0;
      let x = Math.imul(s ^ (s >>> 15), 1 | s);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    const lots = [];
    let release = 0;
    for (let id = 1; id <= (count || 12); id++) {
      const a = rnd(), b = rnd(), c = rnd(), d = rnd(), e = rnd();
      lots.push(lot(id, release, a < .45 ? "X" : a < .8 ? "Y" : "Z", b < .1 ? 0 : b < .3 ? 1 : 2,
        c < .15 ? 25 : c < .3 ? 40 : c < .45 ? 60 : 0, .6 + .8 * e));
      release += 4 + Math.floor(d * 13);
    }
    return lots;
  }
  const SCENARIOS = {
    mixed: {
      name: "Mixed queue",
      lots: [
        lot(1, 0, "X", 2, 0), lot(2, 4, "X", 2, 40), lot(3, 9, "Y", 2, 0, .7), lot(4, 15, "X", 2, 0),
        lot(5, 22, "Y", 1, 40), lot(6, 30, "Z", 2, 0, .6), lot(7, 39, "X", 2, 25), lot(8, 47, "Y", 2, 0),
        lot(9, 58, "X", 0, 0), lot(10, 66, "Z", 1, 60), lot(11, 77, "Y", 2, 0, .7), lot(12, 88, "X", 2, 40)
      ]
    },
    hot: {
      name: "Hot lot behind a matching run",
      lots: [
        lot(1, 0, "X", 2, 0), lot(2, 2, "X", 2, 0), lot(3, 4, "X", 2, 0), lot(4, 6, "X", 2, 0),
        lot(5, 8, "Y", 1, 0), lot(6, 12, "X", 2, 0), lot(7, 18, "X", 2, 0), lot(8, 26, "Y", 2, 0)
      ]
    },
    windows: {
      name: "Two windows, one about to close",
      lots: [
        lot(1, 0, "X", 2, 0), lot(2, 2, "X", 2, 0), lot(3, 4, "X", 2, 60), lot(4, 6, "X", 2, 60),
        lot(5, 8, "X", 2, 60), lot(6, 10, "X", 2, 60), lot(7, 12, "X", 2, 25), lot(8, 18, "Y", 2, 0),
        lot(9, 26, "X", 2, 25), lot(10, 36, "Y", 2, 40)
      ]
    }
  };

  const api = {PARAMS, KEY_NAMES, LAYERS, SCENARIOS, DUE_FACTOR, resolveRule, pickedKey, groupLosers, simulate, statsAt, randomLots};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LotFlow = api;
  if (typeof document === "undefined") return;

  // -------------------------------------------------------------------- view
  // Drawn in the manner of the LLM Atlas 2D figures: thin ink strokes, flat tints, plain labels.
  const doc = document;
  const NS = "http://www.w3.org/2000/svg";
  const PRIORITY = ["Super-hot", "Hot", "Regular"];
  const FALLBACK = [
    {label: "Paper order", layers: ["Active CQT", "Lot priority", "Setup match", "FIFO or CR"]},
    {label: "Setup first", layers: ["Minimum run", "Active CQT", "Least setup time", "Lot priority", "FIFO or CR"]}
  ];
  // Slot geometry in SVG units. A lot is 36 x 24.
  const G = {
    next: {x: 8, cols: 2}, q1: {x: 230, cols: 4}, clean: {x: 294, w: 80}, q2: {x: 562, cols: 5},
    implant: {x: 626, w: 84}, done: {x: 738, cols: 5}, top: 32, rowH: 30, colW: 40,
    gx: 84, gw: 868, gy: 146, gh: 16
  };
  const fmt = n => String(Math.round(n));
  const svg = (tag, attrs, text) => {
    const node = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const html = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  let host = doc.getElementById("flow");
  if (!host) {
    host = html("section", "wrap block");
    host.id = "flow";
    const anchor = doc.getElementById("compare");
    if (anchor) anchor.after(host); else (doc.querySelector("main") || doc.body).append(host);
  }
  host.setAttribute("aria-labelledby", "flow-title");
  const glyph = inner => '<svg viewBox="0 0 30 16" width="30" height="16" aria-hidden="true">' + inner + '</svg>';
  host.innerHTML =
    '<div class="heading"><h2 id="flow-title">Follow the lots</h2></div>' +
    '<p class="caption">The same synthetic lots cross two tools in both lanes. Each lane ranks its queues with one decision order from the comparison above. ' +
    'Press Play, or step from one decision to the next. Select a lot to follow it in both lanes. ' +
    'This toy line is not PySCFabSim. Its counts are not SMT2020 results. SMT2020 routes have 242 to 583 steps and re-entrant flows with up to 44 mask layers (Kopp et al. 2020, article and CQT paper). This line has two steps.</p>' +
    '<div class="flowRun"><label>Lots <select id="flowScenario"></select></label>' +
    '<button id="flowShuffle" type="button" class="flowText">New random lots</button>' +
    '<button id="flowSame" type="button" class="flowText">Same study in both lanes</button></div>' +
    '<div class="flowRun"><button id="flowPlay" type="button" aria-pressed="false">Play</button>' +
    '<button id="flowStep" type="button">Next decision</button><button id="flowReset" type="button">Restart</button>' +
    '<label>Speed <select id="flowSpeed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>' +
    '<label class="flowTime"><span class="flowSr">Time</span><input id="flowT" type="range" min="0" max="100" step="1" value="0"><output id="flowClock"></output></label></div>' +
    '<div id="flowLanes"></div>' +
    '<div id="flowLot" aria-live="polite"></div>' +
    '<ul class="flowKeys" aria-label="How to read the figure">' +
    '<li class="dot sx">Setup X</li><li class="dot sy">Setup Y</li><li class="dot sz">Setup Z</li>' +
    '<li>' + glyph('<rect class="kHot" x="3" y="2" width="24" height="12" rx="4"/>') + 'Hot</li>' +
    '<li>' + glyph('<rect class="kRing" x="1" y="0.8" width="28" height="14.4" rx="5.5"/><rect class="kHot" x="4" y="3.5" width="22" height="9" rx="3"/>') + 'Super-hot</li>' +
    '<li>' + glyph('<rect class="kCqt" x="3" y="6" width="17" height="4" rx="2"/>') + 'CQT time left</li>' +
    '<li>' + glyph('<rect class="kMiss" x="3" y="6" width="24" height="4" rx="2"/>') + 'Window missed</li>' +
    '<li>' + glyph('<rect class="kLate" x="3" y="2" width="24" height="12" rx="4"/>') + 'Late</li>' +
    '<li>' + glyph('<rect class="kChange" x="3" y="2" width="24" height="12" rx="2"/>') + 'Setup change</li></ul>' +
    '<details class="notes"><summary>How the toy line works</summary>' +
    '<p>All times, windows and due dates are synthetic. Wet clean takes ' + PARAMS.clean + ' min. Implant takes ' + Object.values(PARAMS.implant).join(", ") + ' min for setups X, Y and Z. ' +
    'A change to X, Y or Z takes ' + Object.values(PARAMS.change).join(", ") + ' min. The implant starts with setup ' + PARAMS.startSetup + '. ' +
    'A CQT lot must start implant within its window of 25, 40 or 60 min after leaving wet clean. The Active CQT criterion is a flag. It ignores the time left, and a lot keeps the flag after its window closes. A missed window is only counted here. In Stöckermann et al. (2025) such a lot must repeat the previous operation.</p>' +
    '<p>A tool never waits when a lot is queued. Both tools use the same decision order. The decision starts from the free tool. Tassel et al. (2023) rank lots first and then select a tool. ' +
    'After the first lot on a setup, a minimum run prefers that setup until ' + PARAMS.minRun + ' lots have run. It is a preference, as in the local pilot. The SMT2020 specification and the two-lot example treat it as a limit. A lane uses only the criteria in its decision order. Only the pilot orders have a minimum run. The specification sets one for three implant tool groups, and the Kopp lanes leave it out. The engineering-lots order of Kopp et al. (2020) lists no setup criterion, so that lane changes setup freely. ' +
    'CR divides time to the due date by processing time left. A due date is release + processing time × ' + DUE_FACTOR.slice().reverse().join(", ") + ' for regular, hot and super-hot lots × a tightness factor, rounded to the minute. ' +
    'Tightness is 1 in the fixed lot sets, except 0.7, 0.6 and 0.7 for lots 3, 6 and 11 of the mixed queue. Random lots draw it from 0.6 to 1.4. Select a lot to see its factors. ' +
    'Remaining ties go to the lower lot number. The pilot code breaks equal FIFO arrival by due date first. Arrivals never tie on this line, so that due date and the earlier release of Hildebrandt et al. (2014) never decide a choice. There are no batches, sibling tools, maintenance, rework or transport, and times do not vary. Lots with the same setup also have the same implant time. At implant, Shortest operation and Shortest remaining therefore rank lots in the same way. At wet clean, Shortest operation ties for all lots.</p>' +
    '<p>The last count is the mean, over finished lots, of cycle time ÷ raw process time: (finish − release) ÷ (clean time + implant time). Waiting and setup changes count as cycle time. The late count covers finished lots only. A missed window counts as soon as its deadline passes. ' +
    'It is not the run flow factor of the local pilot, which divides waiting, transport and processing time (excluding setup) by total processing time across active and finished lots. ' +
    'For Kopp et al. (CQT) the line uses a simplified QTS: time to the window deadline at the exit step. The paper defines QTCR and QTS as two different rules over the steps of a CQT segment.</p>' +
    '<p>Setup changes are long here against processing times. The line therefore favours orders that avoid changes. ' +
    'In 2-day LVHM pilot runs, setup took under 1% of machine time. Re-entrant routes, batches, parallel tools, breakdowns and rework change which rule performs best. With the hierarchy of Stöckermann et al. and Tassel et al., FIFO and CR end the three fixed lot sets with the same counts. Only the order of two lots in the mixed queue differs. Random lots can separate them. Do not read a ranking of rules from this line.</p></details>';
  const nav = doc.querySelector("header.nav nav");
  if (nav && !nav.querySelector('[href="#flow"]')) {
    const a = html("a", "", "Lots");
    a.href = "#flow";
    nav.insertBefore(a, nav.children[1] || null);
  }

  const el = id => doc.getElementById(id);
  const state = {pair: FALLBACK, choice: [null, null], scenario: "mixed", seed: 1, t: 0, T: 1,
    playing: false, speed: 1, follow: null, lanes: [], lots: []};
  for (const [key, s] of Object.entries(SCENARIOS)) el("flowScenario").add(new Option(s.name, key));
  const randomOption = new Option("Random lots · seed 1", "random");
  el("flowScenario").add(randomOption);
  // The link keeps the last criterion of each lane (ra, rb), the lot set (lots) and the seed.
  const query = new URLSearchParams(location.search);
  state.choice = [query.get("ra"), query.get("rb")];
  if (query.get("lots") === "random" || Object.hasOwn(SCENARIOS, query.get("lots") || "")) state.scenario = query.get("lots");
  if (state.scenario === "random" && /^[1-9]\d{0,8}$/.test(query.get("seed") || "")) state.seed = Number(query.get("seed"));
  randomOption.textContent = "Random lots · seed " + state.seed;
  el("flowScenario").value = state.scenario;
  function remember() {
    if (location.protocol === "file:") return;
    const q = new URLSearchParams(location.search);
    state.lanes.forEach((lane, i) => {
      const pick = pickedKey(lane.rule);
      if (pick) q.set(i ? "rb" : "ra", pick); else q.delete(i ? "rb" : "ra");
    });
    if (state.scenario === "mixed") q.delete("lots"); else q.set("lots", state.scenario);
    if (state.scenario === "random") q.set("seed", state.seed); else q.delete("seed");
    try { history.replaceState(null, "", "?" + q + location.hash); } catch (e) { /* Safari may throttle history writes. */ }
  }
  // Tell the stack above which criterion each lane animates.
  function announce() {
    doc.dispatchEvent(new CustomEvent("lotflow:rules", {detail: state.lanes.map((lane, i) => {
      const pick = pickedKey(lane.rule);
      return pick ? {layer: state.pair[i].layers.find(n => LAYERS[n] && LAYERS[n].alt), key: pick, name: KEY_NAMES[pick]} : null;
    })}));
  }
  const listIds = ids => ids.length < 2 ? ids.join("") : ids.slice(0, -1).join(", ") + " and " + ids[ids.length - 1];

  function readPair() {
    const table = doc.getElementById("settings");
    const row = table && Array.from(table.querySelectorAll("tbody tr"))
      .find(r => r.querySelector("th") && r.querySelector("th").textContent.trim() === "Decision order");
    if (!row) return FALLBACK;
    const heads = table.querySelectorAll("thead th");
    return Array.from(row.querySelectorAll("td")).slice(0, 2).map((td, i) => ({
      id: (doc.getElementById(i ? "paperB" : "paperA") || {}).value || "",
      label: ((heads[i + 1] && heads[i + 1].textContent) || "").replace(/^[AB] · /, ""),
      layers: td.textContent.split("→").map(s => s.trim()).filter(Boolean)
    }));
  }

  // A lot: tinted box with the lot number and its setup letter.
  // Stroke carries priority: ink for hot, ink plus an outer ring for super-hot.
  function chip(l) {
    const g = svg("g", {class: "lot s" + l.setup.toLowerCase() + " p" + l.priority, "data-lot": l.id, role: "button", tabindex: 0,
      "aria-label": "Lot " + l.id + ", " + PRIORITY[l.priority].toLowerCase() + ", setup " + l.setup + (l.cqt ? ", CQT window " + l.cqt + " minutes" : "")});
    g.append(svg("path", {class: "mark", d: "M13,-9 L23,-9 L18,-3 Z"}));
    if (l.priority === 0) g.append(svg("rect", {class: "ring", x: -3, y: -3, width: 42, height: 30, rx: 8}));
    g.append(svg("rect", {class: "body", width: 36, height: 24, rx: 6}));
    g.append(svg("text", {class: "id", x: 13, y: 12.5, "text-anchor": "middle", "dominant-baseline": "central"}, l.id));
    g.append(svg("text", {class: "su", x: 27.5, y: 12.5, "text-anchor": "middle", "dominant-baseline": "central"}, l.setup));
    if (l.cqt) g.append(svg("rect", {class: "cqt", x: 0, y: 27, width: 36, height: 4, rx: 2}));
    return g;
  }

  function buildLane(index) {
    const name = index ? "B" : "A";
    const study = state.pair[index];
    const rule = resolveRule(study.layers, state.choice[index]);
    const lane = {index, name, rule, sim: null, chips: new Map(), steps: []};
    const box = html("figure", "flowLane");
    box.dataset.lane = name;
    const head = html("div", "flowHead");
    const title = html("h3");
    title.append(html("span", "flowTag", name), " " + study.label);
    head.append(title);
    box.append(head);
    lane.box = box;
    if (rule.unsupported) {
      box.append(html("p", "flowNone", "Not animated. The toy line cannot compute “" + rule.unsupported + "”. Choose a ranked rule above."));
      return lane;
    }
    // The decision order as one line of text. The last criterion is an inline picker when the source gives alternatives.
    const order = html("p", "flowOrder");
    order.setAttribute("aria-label", "Decision order for lane " + name);
    const pickAt = rule.alts ? rule.keys.findIndex(k => rule.alts.includes(k)) : -1;
    rule.keys.forEach((k, i) => {
      if (i) order.append(html("span", "sep", " → "));
      const step = html("span", "step", KEY_NAMES[k]);
      if (i === pickAt) {
        const pick = html("span", "pick");
        const select = html("select");
        select.setAttribute("aria-label", "Tie-break for lane " + name);
        select.id = "flowRule" + name;
        for (const alt of rule.alts) select.add(new Option(KEY_NAMES[alt], alt));
        select.value = k;
        select.onchange = () => { state.choice[index] = select.value; rebuild(true); };
        step.classList.add("pick-t");
        pick.append(step, select);
        order.append(pick);
      } else order.append(step);
      lane.steps.push(step);
    });
    head.append(order);
    lane.sim = simulate(state.lots, rule.keys);
    return lane;
  }

  function drawLane(lane) {
    const sim = lane.sim, x = t => G.gx + G.gw * t / state.T;
    const stage = html("div", "flowStage");
    lane.stage = stage;
    lane.hint = html("p", "flowHint");
    lane.hint.hidden = true;
    const s = svg("svg", {viewBox: "0 0 960 208", role: "group", "aria-label": "Lane " + lane.name + ". Lots move from release to wet clean, implant and done."});
    const defs = svg("defs");
    const head = svg("marker", {id: "flowArrow" + lane.name, viewBox: "0 0 8 8", refX: 8, refY: 4, markerWidth: 7, markerHeight: 7, markerUnits: "userSpaceOnUse", orient: "auto"});
    head.append(svg("path", {d: "M0,0 L8,4 L0,8 Z", class: "arrowHead"}));
    const clip = svg("clipPath", {id: "flowClip" + lane.name});
    lane.clip = svg("rect", {x: G.gx, y: G.gy - 4, width: 0, height: 50});
    clip.append(lane.clip);
    defs.append(head, clip);
    s.append(defs);
    const mid = G.top + 12;
    for (const [label, at, cls] of [["Next", G.next.x, "cap"], ["Queue", 110, "cap"], ["Wet clean", G.clean.x, "t"],
      ["Queue", 402, "cap"], ["Implant", G.implant.x, "t"], ["Done", G.done.x, "cap"]]) {
      s.append(svg("text", {class: cls, x: at, y: 14}, label));
    }
    for (const [from, to] of [[88, 104], [270, 290], [378, 398], [602, 622], [714, 734]]) {
      s.append(svg("path", {class: "arrow", d: "M" + from + "," + mid + " L" + to + "," + mid, "marker-end": "url(#flowArrow" + lane.name + ")"}));
    }
    s.append(svg("rect", {class: "toolBox", x: G.clean.x, y: 20, width: G.clean.w, height: 50, rx: 9}));
    lane.implantBox = svg("rect", {class: "toolBox", x: G.implant.x, y: 20, width: G.implant.w, height: 50, rx: 9});
    s.append(lane.implantBox);
    lane.setupLabel = svg("text", {class: "cap", x: G.implant.x + G.implant.w / 2, y: 87, "text-anchor": "middle"});
    s.append(lane.setupLabel);
    lane.cleanBar = svg("rect", {class: "progress", x: G.clean.x + 10, y: 65, width: 0, height: 2});
    lane.implantBar = svg("rect", {class: "progress", x: G.implant.x + 10, y: 65, width: 0, height: 2});
    s.append(lane.cleanBar, lane.implantBar);
    // Schedule strip. It fills in as time passes.
    s.append(svg("text", {class: "cap", x: 8, y: G.gy + 12}, "Wet clean"), svg("text", {class: "cap", x: 8, y: G.gy + 34}, "Implant"));
    s.append(svg("rect", {class: "rail", x: G.gx, y: G.gy, width: G.gw, height: G.gh, rx: 3}), svg("rect", {class: "rail", x: G.gx, y: G.gy + 22, width: G.gw, height: G.gh, rx: 3}));
    const strip = svg("g", {"clip-path": "url(#flowClip" + lane.name + ")"});
    for (const b of sim.blocks) {
      const y = G.gy + (b.tool === "clean" ? 0 : 22), w = Math.max(1, x(b.to) - x(b.from));
      strip.append(svg("rect", {x: x(b.from) + .5, y: y + .5, width: Math.max(.5, w - 1), height: G.gh - 1, rx: 3,
        class: b.kind === "setup" ? "gSetup" : "gRun s" + b.setup.toLowerCase(), "data-lot": b.lot}));
      if (b.kind === "run" && w > 13) strip.append(svg("text", {class: "gId", x: x(b.from) + w / 2, y: y + G.gh / 2 + .5, "text-anchor": "middle", "dominant-baseline": "central"}, b.lot));
    }
    s.append(strip);
    for (let t = 0; t <= state.T; t += 30) s.append(svg("text", {class: "tick", x: x(t), y: G.gy + 54, "text-anchor": "middle"}, t));
    s.append(svg("text", {class: "tick", x: 8, y: G.gy + 54}, "minutes"));
    lane.cursor = svg("line", {class: "cursor", y1: G.gy - 5, y2: G.gy + 43});
    s.append(lane.cursor);
    const layer = svg("g");
    for (const l of sim.lots) {
      const g = chip(l);
      lane.chips.set(l.id, g);
      layer.append(g);
    }
    s.append(layer);
    stage.append(s);
    const caption = html("figcaption");
    lane.why = html("p", "flowWhy");
    lane.stats = html("p", "flowStats");
    caption.append(lane.why, lane.stats);
    lane.box.append(lane.hint, stage, caption);
  }

  // On a narrow screen part of the line is off screen. Both lanes scroll together and say what is hidden.
  function hint() {
    for (const lane of state.lanes) {
      if (!lane.stage) continue;
      const hidden = lane.stage.scrollWidth - lane.stage.clientWidth;
      lane.hint.hidden = hidden <= 1;
      lane.hint.textContent = hidden <= 1 ? "" : lane.stage.scrollLeft < hidden / 2
        ? "Implant and finished lots are off screen. Scroll sideways. Both lanes move together. →"
        : "← Release and wet clean are off screen. Scroll sideways. Both lanes move together.";
    }
  }

  function rebuild(keepTime) {
    const custom = state.scenario === "random";
    state.lots = custom ? randomLots(state.seed) : SCENARIOS[state.scenario].lots;
    // When both lanes resolve to the same order, a lane without a chosen criterion shows the next alternative. Lane B first.
    const rules = state.pair.map((study, i) => resolveRule(study.layers, state.choice[i]));
    if (!rules[0].unsupported && rules[0].keys.join() === rules[1].keys.join()) {
      const i = [1, 0].find(n => !rules[n].alts || !rules[n].alts.includes(state.choice[n]));
      if (i !== undefined && rules[i].alts && rules[i].alts.length > 1) state.choice[i] = rules[i].alts.find(k => k !== pickedKey(rules[i]));
    }
    // From here each lane keeps its criterion with its study: a swap moves both.
    state.choice = state.pair.map((study, i) => pickedKey(resolveRule(study.layers, state.choice[i])));
    const scrolled = state.lanes.map(l => l.stage ? l.stage.scrollLeft : 0).find(Boolean) || 0;
    state.lanes = [buildLane(0), buildLane(1)];
    const ends = state.lanes.filter(l => l.sim).map(l => l.sim.end);
    state.T = Math.max(30, ...ends);
    for (const lane of state.lanes) if (lane.sim) drawLane(lane);
    el("flowLanes").replaceChildren(...state.lanes.map(l => l.box));
    const stages = state.lanes.map(l => l.stage).filter(Boolean);
    for (const stage of stages) {
      stage.scrollLeft = scrolled;
      stage.addEventListener("scroll", () => {
        for (const other of stages) if (other !== stage && Math.abs(other.scrollLeft - stage.scrollLeft) > 1) other.scrollLeft = stage.scrollLeft;
        hint();
      }, {passive: true});
    }
    hint();
    el("flowSame").hidden = !(el("paperA") && el("paperB")) || el("paperA").value === el("paperB").value;
    remember();
    announce();
    el("flowT").max = state.T;
    if (!keepTime) state.t = 0;
    state.t = Math.min(state.t, state.T);
    if (state.follow && !state.lots.some(l => l.id === state.follow)) state.follow = null;
    setPlaying(false);
    for (const id of ["flowPlay", "flowStep", "flowReset", "flowT"]) el(id).disabled = !ends.length;
    render();
    describeLot();
  }

  function place(g, x, y) { g.style.transform = "translate(" + x + "px," + y + "px)"; }
  function slot(zone, i, leftToRight) {
    const col = i % zone.cols, row = Math.floor(i / zone.cols);
    return [zone.x + (leftToRight ? col : -col) * G.colW, G.top + row * G.rowH];
  }

  function render() {
    const t = state.t;
    for (const lane of state.lanes) {
      if (!lane.sim) continue;
      const sim = lane.sim, p = sim.params;
      const next = [], q1 = [], q2 = [], done = [];
      let inClean = null, inImplant = null;
      for (const l of sim.lots) {
        if (t < l.release) next.push(l);
        else if (t < l.cleanStart) q1.push(l);
        else if (t < l.cleanEnd) inClean = l;
        else if (t < l.pick) q2.push(l);
        else if (t < l.implantEnd) inImplant = l;
        else done.push(l);
      }
      next.sort((a, b) => a.release - b.release || a.id - b.id);
      q1.sort((a, b) => a.release - b.release || a.id - b.id);
      q2.sort((a, b) => a.cleanEnd - b.cleanEnd || a.id - b.id);
      done.sort((a, b) => a.implantEnd - b.implantEnd || a.id - b.id);
      const at = new Map();
      next.forEach((l, i) => at.set(l.id, i < G.next.cols ? slot(G.next, i, true) : null));
      q1.forEach((l, i) => at.set(l.id, slot(G.q1, i, false)));
      q2.forEach((l, i) => at.set(l.id, slot(G.q2, i, false)));
      done.forEach((l, i) => at.set(l.id, slot(G.done, i, true)));
      if (inClean) at.set(inClean.id, [G.clean.x + (G.clean.w - 36) / 2, G.top]);
      if (inImplant) at.set(inImplant.id, [G.implant.x + (G.implant.w - 36) / 2, G.top]);
      for (const l of sim.lots) {
        const g = lane.chips.get(l.id), pos = at.get(l.id);
        g.classList.toggle("gone", !pos);
        g.setAttribute("tabindex", pos ? 0 : -1);          // a lot without a place is hidden from the keyboard and from readers
        g.setAttribute("aria-hidden", String(!pos));
        g.classList.toggle("soon", t < l.release);
        g.classList.toggle("late", t >= l.implantEnd && l.implantEnd > l.due);
        g.classList.toggle("followed", state.follow === l.id);
        g.classList.toggle("dim", state.follow !== null && state.follow !== l.id);
        if (pos) place(g, pos[0], pos[1]);
        else place(g, G.next.x, G.top);
        if (l.cqt) {
          const waiting = t >= l.cleanEnd && t < l.implantStart;
          const overdue = l.cqtDeadline !== null && l.cqtDeadline < Math.min(t, l.implantStart);
          const bar = g.querySelector(".cqt");
          bar.style.display = waiting || overdue ? "" : "none";
          bar.setAttribute("width", waiting && !overdue ? Math.max(2, 36 * (l.cqtDeadline - t) / l.cqt) : 36);
          bar.classList.toggle("over", overdue);
        }
      }
      const changing = inImplant && t < inImplant.implantStart;
      const lastSetup = sim.blocks.filter(b => b.kind === "setup" && b.from <= t).pop();
      const setup = lastSetup ? lastSetup.setup : p.startSetup;
      lane.setupLabel.textContent = changing ? "changing to " + setup : "setup " + setup;
      lane.implantBox.classList.toggle("changing", Boolean(changing));
      const share = (from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
      lane.cleanBar.setAttribute("width", inClean ? (G.clean.w - 20) * share(inClean.cleanStart, inClean.cleanEnd) : 0);
      lane.implantBar.setAttribute("width", inImplant ? (G.implant.w - 20) * (changing ? share(inImplant.pick, inImplant.implantStart) : share(inImplant.implantStart, inImplant.implantEnd)) : 0);
      lane.implantBar.classList.toggle("setup", Boolean(changing));
      const cx = G.gx + G.gw * t / state.T;
      lane.cursor.setAttribute("x1", cx);
      lane.cursor.setAttribute("x2", cx);
      lane.clip.setAttribute("width", Math.max(0, cx - G.gx));
      // Latest contested choice at the implant tool.
      const d = sim.decisions.filter(x => x.tool === "implant" && x.over.length && x.t <= t).pop();
      // When the followed lot lost this choice, explain its loss instead of the runner-up's.
      const lost = d && state.follow !== null ? d.lostOn[state.follow] : undefined;
      const key = d ? lost || d.by : null;
      lane.steps.forEach((step, i) => step.classList.toggle("decided", lane.rule.keys[i] === key));
      if (!d) lane.why.textContent = "No contested choice at implant yet.";
      else {
        // One sentence per criterion: each waiting lot is named with the criterion it lost on.
        const parts = ["At " + fmt(d.t) + " min implant took lot " + d.picked + " over " + listIds(d.over) + "."];
        for (const group of groupLosers(d, lane.rule.keys)) {
          const who = " " + (group.lots.length > 1 ? "Lots " : "Lot ") + listIds(group.lots);
          if (group.key === "tie") parts.push(who + " tied on every criterion. The lower lot number went first.");
          else parts.push(who + " lost on ", html("b", group.lots.includes(state.follow) ? "mine" : "", KEY_NAMES[group.key]), ".");
        }
        lane.why.replaceChildren(...parts);
      }
      const st = statsAt(sim, t);
      lane.stats.textContent = "Finished " + st.finished + " of " + st.total + " · setup changes " + st.setupChanges +
        " · CQT windows missed " + st.cqtMissed + " (counted, no rework) · late " + st.late +
        " · cycle time ÷ raw process time " + (st.flowFactor === null ? "–" : st.flowFactor.toFixed(2)) + " (mean of finished lots)";
    }
    el("flowT").value = Math.round(t);
    el("flowClock").textContent = fmt(t) + " of " + fmt(state.T) + " min";
  }

  function describeLot() {
    const out = el("flowLot");
    const l = state.lots.find(x => x.id === state.follow);
    if (!l) {
      out.replaceChildren();
      return;
    }
    const lead = html("p", "flowLead");
    const raw = PARAMS.clean + PARAMS.implant[l.setup];
    lead.append(html("b", "", "Lot " + l.id), " · " + PRIORITY[l.priority].toLowerCase() + " · setup " + l.setup + " · released at " + l.release + " min · " +
      (l.cqt ? "CQT window of " + l.cqt + " min" : "no CQT window") + " · due at " + l.due + " min (release " + l.release + " + " + raw +
      " min of work × " + DUE_FACTOR[l.priority] + " × tightness " + ((l.due - l.release) / (raw * DUE_FACTOR[l.priority])).toFixed(2) + ", rounded) ");
    const clear = html("button", "flowText", "Stop following");
    clear.type = "button";
    clear.onclick = () => follow(null);
    lead.append(clear);
    const table = html("table", "flowTable");
    table.createCaption().textContent = "Outcome at the end of the run, not at the time shown above";
    const headRow = table.createTHead().insertRow();
    for (const h of ["Lane", "Wait at clean", "Wait at implant", "CQT window", "Finished", "Against due date"]) {
      const th = html("th", "", h);
      th.scope = "col";
      headRow.append(th);
    }
    const body = table.createTBody();
    for (const lane of state.lanes) {
      const row = body.insertRow();
      const th = html("th", "", lane.name);
      th.scope = "row";
      row.append(th);
      if (!lane.sim) {
        const td = row.insertCell();
        td.colSpan = 5;
        td.textContent = "Not animated";
        continue;
      }
      const r = lane.sim.lots.find(x => x.id === l.id);
      const spare = r.cqt ? r.cqtDeadline - r.implantStart : null;
      const lateBy = r.implantEnd - r.due;
      for (const v of [fmt(r.cleanStart - r.release) + " min", fmt(r.implantStart - r.cleanEnd) + " min",
        spare === null ? "None" : spare >= 0 ? "Met, " + fmt(spare) + " min spare" : "Missed by " + fmt(-spare) + " min",
        "At " + fmt(r.implantEnd) + " min", lateBy > 0 ? "Late by " + fmt(lateBy) + " min" : "On time"]) row.insertCell().textContent = v;
    }
    out.replaceChildren(lead, table, html("p", "flowNote", "Wait at implant includes any setup change."));
  }

  function follow(id) {
    state.follow = state.follow === id ? null : id;
    render();
    describeLot();
  }
  function setPlaying(on) {
    state.playing = on;
    el("flowPlay").textContent = on ? "Pause" : "Play";
    el("flowPlay").setAttribute("aria-pressed", String(on));
    if (on) { last = null; requestAnimationFrame(tick); }
  }
  let last = null;
  function tick(now) {
    if (!state.playing) return;
    if (last !== null) state.t = Math.min(state.T, state.t + (now - last) / 1000 * 6 * state.speed);
    last = now;
    render();
    if (state.t >= state.T) setPlaying(false); else requestAnimationFrame(tick);
  }

  el("flowPlay").onclick = () => {
    if (!state.playing && state.t >= state.T) state.t = 0;
    setPlaying(!state.playing);
  };
  el("flowStep").onclick = () => {
    setPlaying(false);
    const times = state.lanes.filter(l => l.sim).flatMap(l => l.sim.decisions.map(d => d.t)).filter(x => x > state.t + 1e-9);
    state.t = times.length ? Math.min(...times) : state.T;
    render();
  };
  el("flowReset").onclick = () => { setPlaying(false); state.t = 0; render(); };
  el("flowSpeed").onchange = e => { state.speed = Number(e.target.value); };
  el("flowT").oninput = e => { setPlaying(false); state.t = Number(e.target.value); render(); };
  el("flowScenario").onchange = e => {
    state.scenario = e.target.value;
    state.follow = null;
    rebuild(false);
  };
  el("flowShuffle").onclick = () => {
    if (state.scenario === "random") state.seed++;
    randomOption.textContent = "Random lots · seed " + state.seed;
    el("flowScenario").value = state.scenario = "random";
    state.follow = null;
    rebuild(false);
  };
  el("flowSame").onclick = () => {
    const a = el("paperA"), b = el("paperB");
    if (!a || !b) return;
    b.value = a.value;
    b.dispatchEvent(new Event("change", {bubbles: true}));
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(hint).observe(el("flowLanes"));
  el("flowLanes").addEventListener("click", e => {
    const g = e.target.closest("[data-lot]");
    if (g) follow(Number(g.dataset.lot));
  });
  el("flowLanes").addEventListener("keydown", e => {
    const g = e.target.closest(".lot");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); follow(Number(g.dataset.lot)); }
  });

  function sync() {
    const pair = readPair();
    if (JSON.stringify(pair) === JSON.stringify(state.pair)) return;
    const old = state.pair, was = state.choice;
    const key = study => study.id || study.label;
    // A swap moves each criterion with its study. A lane whose study stays keeps its criterion. A new study starts from its default.
    if (key(pair[0]) === key(old[1]) && key(pair[1]) === key(old[0])) state.choice = [was[1], was[0]];
    else state.choice = pair.map((study, i) => key(study) === key(old[i]) ? was[i] : null);
    state.pair = pair;
    rebuild(false);
  }
  const settings = doc.getElementById("settings");
  if (settings) new MutationObserver(sync).observe(settings, {childList: true, subtree: true});
  state.pair = readPair();
  rebuild(false);
})(typeof window !== "undefined" ? window : globalThis);
