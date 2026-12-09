(() => {
  "use strict";

  const other = "Other recorded settings";
  const factoryOther = "Specific factory settings";
  const unavailable = "Scenario unavailable";
  const genericBuckets = new Set([other, factoryOther, unavailable]);
  const defaultOrigin = "E2";
  const pageSize = 6;
  const get = (id) => document.getElementById(id);
  const number = new Intl.NumberFormat("en");

  const edgeColorByFamily = new Map([
    ["RL", "#4361ee"],
    ["GP/GEP/HH/ES", "#1b8a64"],
    ["LLM", "#8a5cf6"],
    ["other", "#a16c17"],
  ]);
  const originEdgeColor = "#7c88a6";
  const selectedEdgeColor = "#203560";
  const edgeAlpha = { active: .9, default: .52, muted: .15 };

  function benchmarkNames(study, origin) {
    const tagged = study.benchmarks?.[origin];
    if (tagged?.length) return tagged;
    const hasSetting = study.settings.some((setting) => setting.origin === origin);
    if (!hasSetting) return [unavailable];
    return [origin === "E3" ? factoryOther : other];
  }

  function node(tag, className, label = "") {
    const item = document.createElement(tag);
    item.className = className;
    item.textContent = label;
    return item;
  }

  function graphButton(id, className, label, action) {
    const button = node("button", `graph-node ${className}`, label);
    button.id = id;
    button.type = "button";
    button.addEventListener("click", () => action(button));
    return button;
  }

  function addNode(list, graphNode) {
    const item = document.createElement("li");
    item.append(graphNode);
    list.append(item);
  }

  function filterButton(id, label, count, selected, studyLabel, action, dotColor = "") {
    const button = graphButton(id, "graph-filter", "", action);
    button.setAttribute("aria-label", `${label}, ${studyLabel(count)}`);
    button.setAttribute("aria-pressed", selected);
    const labelWrap = node("span", "graph-filter-label");
    if (dotColor) {
      const dot = node("i", "graph-dot");
      dot.style.backgroundColor = dotColor;
      dot.setAttribute("aria-hidden", "true");
      labelWrap.append(dot);
    }
    labelWrap.append(document.createTextNode(label));
    button.append(labelWrap, node("span", "graph-number", number.format(count)));
    return button;
  }

  function drawStackedConnectors(context, bounds, active) {
    const pairs = [
      [get("graph-families"), get("graph-environment-col")],
      [get("graph-environment"), get("graph-benchmarks-col")],
      [get("graph-benchmarks"), get("graph-studies-col")],
    ];
    context.lineCap = "round";
    for (const [fromEl, toEl] of pairs) {
      if (!fromEl || !toEl) continue;
      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();
      const x = fromRect.left + fromRect.width / 2 - bounds.left;
      const y1 = fromRect.bottom - bounds.top + 4;
      const y2 = toRect.top - bounds.top - 6;
      if (y2 <= y1 + 2) continue;
      context.globalAlpha = active ? edgeAlpha.active : edgeAlpha.default;
      context.strokeStyle = active ? selectedEdgeColor : originEdgeColor;
      context.fillStyle = context.strokeStyle;
      context.lineWidth = active ? 3 : 1.5;
      context.beginPath();
      context.moveTo(x, y1);
      context.lineTo(x, y2);
      context.stroke();
      context.beginPath();
      context.moveTo(x - 4.5, y2 - 5);
      context.lineTo(x, y2 + 1);
      context.lineTo(x + 4.5, y2 - 5);
      context.closePath();
      context.fill();
    }
  }

  function drawConnections(stage, canvas, edges) {
    const bounds = stage.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(bounds.width * scale);
    canvas.height = Math.ceil(bounds.height * scale);
    const context = canvas.getContext("2d");
    if (!context || !bounds.width || !bounds.height) return;
    context.scale(scale, scale);

    const stacked = getComputedStyle(stage).getPropertyValue("--graph-flow").trim() === "vertical";
    if (stacked) {
      drawStackedConnectors(context, bounds, edges.some(({ emphasis }) => emphasis === "active"));
      return;
    }

    const order = { muted: 0, default: 1, active: 2 };
    const sorted = [...edges].sort((a, b) => order[a.emphasis] - order[b.emphasis]);
    context.lineCap = "round";
    for (const { from, to, count, color, emphasis } of sorted) {
      if (!from || !to) continue;
      const start = from.getBoundingClientRect();
      const end = to.getBoundingClientRect();
      const x1 = start.right - bounds.left;
      const y1 = start.top + start.height / 2 - bounds.top;
      const x2 = end.left - bounds.left;
      const y2 = end.top + end.height / 2 - bounds.top;
      const mid = (x1 + x2) / 2;
      context.beginPath();
      context.moveTo(x1, y1);
      context.bezierCurveTo(mid, y1, mid, y2, x2, y2);
      context.globalAlpha = edgeAlpha[emphasis] ?? edgeAlpha.default;
      context.strokeStyle = emphasis === "active" ? selectedEdgeColor : color;
      const countWidth = Math.min(3, 1 + Math.log2(Math.max(count, 1)) * .32);
      context.lineWidth = emphasis === "active" ? countWidth + 1.5 : countWidth;
      context.stroke();
    }
  }

  function createKnowledgeGraph({
    studies, origins, families, studyLabel, openStudy, applyGraphFilter,
    problemOptions, matchesProblem, problemLabel, fillProblemSelect,
    restrictionOptions, matchesRestriction, fillRestrictionSelect,
    measureOptions, matchesMeasure, fillMeasureSelect,
  }) {
    const graph = get("knowledge-graph");
    const selector = get("graph-origin");
    const problemSelector = get("graph-problem");
    const restrictionSelector = get("graph-restriction");
    const measureSelector = get("graph-measure");
    const graphSelects = [selector, problemSelector, restrictionSelector, measureSelector];
    const stage = get("graph-stage");
    const canvas = get("graph-canvas");
    const counts = get("graph-count");
    const chips = get("graph-chips");
    const emptyState = get("graph-empty");
    const familyList = get("graph-families");
    const benchmarkList = get("graph-benchmarks");
    const benchmarkHeading = get("graph-benchmark-heading");
    const benchmarkNote = get("graph-benchmark-note");
    const studyList = get("graph-studies");
    const previous = get("graph-previous");
    const next = get("graph-next");
    const pageStatus = get("graph-page-status");
    const reset = get("graph-reset");
    const openPapers = get("graph-open-papers");
    const headings = get("graph-study-heading");

    const byOrigin = new Map(origins.map(({ id }) => [id, studies
      .filter((study) => study.origins.includes(id))
      .map((study) => ({ study, names: benchmarkNames(study, id) }))
      .sort((a, b) => b.study.year - a.study.year || a.study.title.localeCompare(b.study.title, "en"))]));
    const familyById = new Map(families.map((family) => [family.id, family]));
    const originById = new Map(origins.map((origin) => [origin.id, origin]));
    const problemLabelByValue = new Map(problemOptions.map((option) => [option.value, option.label]));
    const restrictionLabelByValue = new Map(restrictionOptions.map((option) => [option.value, option.label]));
    const measureLabelByValue = new Map(measureOptions.map((option) => [option.value, option.label]));
    for (const { id, label } of origins) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = id === "unresolved" ? label : `${id} · ${label}`;
      selector.append(option);
    }

    fillProblemSelect(problemSelector);
    fillRestrictionSelect(restrictionSelector);
    fillMeasureSelect(measureSelector);

    const hasProblem = (origin, problem) => byOrigin.get(origin).some(({ study }) => matchesProblem(study, problem));
    const hasRestriction = (origin, restriction) =>
      byOrigin.get(origin).some(({ study }) => matchesRestriction(study, restriction));
    const hasMeasure = (origin, measure) =>
      byOrigin.get(origin).some(({ study }) => matchesMeasure(study, measure));

    function readGraphState(params) {
      const requestedOrigin = params.get("g_origin");
      const origin = originById.has(requestedOrigin) ? requestedOrigin : defaultOrigin;
      const requestedProblem = params.get("g_problem") || "";
      const problem = problemLabelByValue.has(requestedProblem) && hasProblem(origin, requestedProblem)
        ? requestedProblem : "";
      const requestedRestriction = params.get("g_restriction") || "";
      const restriction = restrictionLabelByValue.has(requestedRestriction) && hasRestriction(origin, requestedRestriction)
        ? requestedRestriction : "";
      const requestedMeasure = params.get("g_measure") || "";
      const measure = measureLabelByValue.has(requestedMeasure) && hasMeasure(origin, requestedMeasure)
        ? requestedMeasure : "";
      const items = byOrigin.get(origin).filter(({ study }) => matchesProblem(study, problem)
        && matchesRestriction(study, restriction) && matchesMeasure(study, measure));
      const requestedFamily = params.get("g_family") || "";
      const family = items.some(({ study }) => study.family === requestedFamily) ? requestedFamily : "";
      const familyItems = items.filter(({ study }) => !family || study.family === family);
      const requestedBenchmark = params.get("g_benchmark") || "";
      const benchmark = familyItems.some(({ names }) => names.includes(requestedBenchmark)) ? requestedBenchmark : "";
      const requestedPage = Number(params.get("g_page"));
      const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
      return { origin, problem, restriction, measure, family, benchmark, page };
    }

    const params = new URLSearchParams(location.search);
    const state = readGraphState(params);

    function syncSelectors() {
      selector.value = state.origin;
      problemSelector.value = state.problem;
      restrictionSelector.value = state.restriction;
      measureSelector.value = state.measure;
    }

    function syncGraphUrl(hash = location.hash) {
      if (location.protocol === "file:") return;
      const url = new URL(location.href);
      url.hash = hash;
      const entries = {
        g_origin: state.origin === defaultOrigin ? "" : state.origin,
        g_problem: state.problem,
        g_restriction: state.restriction,
        g_measure: state.measure,
        g_family: state.family,
        g_benchmark: state.benchmark,
        g_page: state.page > 1 ? String(state.page) : "",
      };
      for (const [key, value] of Object.entries(entries)) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      if (url.href === location.href) return;
      try {
        history.replaceState(null, "", url);
      } catch (error) {
        if (error.name !== "SecurityError") throw error;
      }
    }

    let edges = [];
    let frame;
    function scheduleDraw() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => drawConnections(stage, canvas, edges));
    }

    function toggleFacet(key, value, button) {
      const id = button.id;
      state[key] = state[key] === value ? "" : value;
      state.page = 1;
      render();
      syncGraphUrl();
      get(id)?.focus({ preventScroll: true });
    }

    function render() {
      for (const select of graphSelects) {
        const { value, dataset } = select;
        const picker = select.parentElement;
        let label = select.selectedOptions[0].label;
        if (select === selector) {
          label = value === "unresolved" ? "studies with unclear test environments" : originById.get(value).label;
        } else if (value === "") {
          label = dataset.allLabel;
        } else if (value === "none" && dataset.noneLabel) {
          label = dataset.noneLabel;
        }
        picker.querySelector("b").textContent = label.replace(/^\p{Lu}(?=\p{Ll})/u, (initial) => initial.toLowerCase());
        picker.classList.toggle("is-active", value !== (select === selector ? defaultOrigin : ""));
      }
      const items = byOrigin.get(state.origin).filter(({ study }) => matchesProblem(study, state.problem)
        && matchesRestriction(study, state.restriction) && matchesMeasure(study, state.measure));
      for (const option of measureSelector.options) {
        option.disabled = Boolean(option.value) && option.value !== state.measure
          && !hasMeasure(state.origin, option.value);
      }
      for (const option of restrictionSelector.options) {
        option.disabled = Boolean(option.value) && option.value !== state.restriction
          && !hasRestriction(state.origin, option.value);
      }
      for (const option of problemSelector.options) {
        option.disabled = Boolean(option.value) && option.value !== state.problem && !hasProblem(state.origin, option.value);
      }
      const familyMatches = items.filter(({ study }) => !state.family || study.family === state.family);
      const benchmarkMatches = items.filter(({ names }) => !state.benchmark || names.includes(state.benchmark));
      const matches = benchmarkMatches.filter(({ study }) => !state.family || study.family === state.family);
      const familyCounts = new Map();
      for (const { study } of benchmarkMatches) {
        familyCounts.set(study.family, (familyCounts.get(study.family) || 0) + 1);
      }
      const benchmarkCounts = new Map();
      for (const { names } of familyMatches) {
        for (const name of names) benchmarkCounts.set(name, (benchmarkCounts.get(name) || 0) + 1);
      }
      const orderedBenchmarks = [...benchmarkCounts].sort(
        ([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB, "en"),
      );

      const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
      state.page = Math.min(state.page, pageCount);
      const start = (state.page - 1) * pageSize;
      const last = Math.min(start + pageSize, matches.length);
      const range = pageCount > 1 ? ` · Showing ${number.format(start + 1)}–${number.format(last)}` : "";
      counts.textContent = `${studyLabel(matches.length)}${range}`;
      reset.disabled = state.origin === defaultOrigin && !state.problem && !state.restriction && !state.measure
        && !state.family && !state.benchmark && state.page === 1;
      if (openPapers) openPapers.disabled = matches.length === 0;
      if (emptyState) emptyState.hidden = matches.length > 0;
      previous.disabled = state.page === 1;
      next.disabled = state.page === pageCount;
      get("graph-pages").hidden = pageCount === 1;
      pageStatus.textContent = `Page ${state.page} of ${pageCount}`;

      if (chips) {
        const activeChips = [];
        if (state.problem) {
          const label = problemLabelByValue.get(state.problem) || state.problem;
          activeChips.push({ label, remove: () => { state.problem = ""; problemSelector.value = ""; } });
        }
        if (state.restriction) {
          const label = restrictionLabelByValue.get(state.restriction) || state.restriction;
          activeChips.push({ label, remove: () => { state.restriction = ""; restrictionSelector.value = ""; } });
        }
        if (state.measure) {
          const label = measureLabelByValue.get(state.measure) || state.measure;
          activeChips.push({ label, remove: () => { state.measure = ""; measureSelector.value = ""; } });
        }
        if (state.family) {
          const label = familyById.get(state.family)?.label || state.family;
          activeChips.push({ label, remove: () => { state.family = ""; } });
        }
        if (state.benchmark) {
          activeChips.push({ label: state.benchmark, remove: () => { state.benchmark = ""; } });
        }
        chips.replaceChildren(...activeChips.map(({ label, remove }, index) => {
          const button = node("button", "graph-chip");
          button.type = "button";
          button.setAttribute("aria-label", `Remove ${label} filter`);
          button.append(document.createTextNode(label), node("span", "graph-chip-x", "×"));
          button.addEventListener("click", () => {
            remove();
            state.page = 1;
            render();
            syncGraphUrl();
            const nextControl = chips.children[index] || chips.lastElementChild || selector;
            nextControl.focus();
          });
          return button;
        }));
        chips.hidden = !activeChips.length;
      }

      const isFactory = state.origin === "E3";
      benchmarkHeading.textContent = isFactory ? "Factory settings" : "Benchmarks and settings";
      benchmarkNote.hidden = !isFactory;
      if (isFactory) {
        benchmarkNote.textContent = "Factory models evaluate specific production sites rather than shared benchmarks. Open a study to inspect its recorded setting.";
      }

      familyList.replaceChildren();
      benchmarkList.replaceChildren();
      studyList.replaceChildren();
      edges = [];

      const origin = originById.get(state.origin);
      const originLabel = state.origin === "unresolved" ? "Unclear test environment" : origin.label;
      const totalInOrigin = byOrigin.get(state.origin).length;
      const originSummary = matches.length === totalInOrigin
        ? studyLabel(totalInOrigin)
        : `${number.format(matches.length)} of ${studyLabel(totalInOrigin)}`;
      const originNode = node("div", "graph-node graph-origin-node", originLabel);
      if (state.origin !== "unresolved") originNode.prepend(node("span", "graph-origin-code", state.origin));
      originNode.append(node("span", "graph-origin-count", originSummary));
      get("graph-environment").replaceChildren(originNode);

      const hasFilter = Boolean(state.family || state.benchmark);
      for (const { id, label, color } of families) {
        if (!familyCounts.has(id)) continue;
        const count = familyCounts.get(id);
        const key = id.startsWith("GP/") ? "GP" : id;
        const selected = id === state.family;
        const familyColor = edgeColorByFamily.get(id) || color;
        const button = filterButton(`graph-family-${key}`, label, count, selected, studyLabel,
          (trigger) => toggleFacet("family", id, trigger), familyColor);
        addNode(familyList, button);
        const emphasis = state.family ? (selected ? "active" : "muted") : (state.benchmark ? "active" : "default");
        edges.push({ from: button, to: originNode, count, color: familyColor, emphasis });
      }

      const benchmarkNodes = new Map();
      for (const [name, count] of orderedBenchmarks) {
        const selected = state.benchmark === name;
        const slug = name.replace(/[^\p{L}\p{N}-]+/gu, "-");
        const button = filterButton(`graph-benchmark-${slug}`, name, count, selected, studyLabel,
          (trigger) => toggleFacet("benchmark", name, trigger));
        benchmarkNodes.set(name, button);
        addNode(benchmarkList, button);
        const emphasis = state.benchmark ? (selected ? "active" : "muted") : (state.family ? "active" : "default");
        edges.push({ from: originNode, to: button, count, color: originEdgeColor, emphasis });
      }

      for (const { study, names } of matches.slice(start, last)) {
        const family = familyById.get(study.family);
        const visibleNames = state.benchmark ? [state.benchmark] : names;
        const button = graphButton(`graph-study-${study.id}`, "graph-study", "",
          (trigger) => openStudy(study, trigger));
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-label",
          `${study.title}. ${family.label}. ${study.row}. ${problemLabel(study)}. ${names.join(", ")}`);
        button.append(
          node("span", "graph-study-title", study.title),
          node("span", "graph-study-meta", `${study.id} · ${study.year} · ${study.row} · ${problemLabel(study)}`),
        );
        addNode(studyList, button);
        for (const name of visibleNames) {
          edges.push({
            from: benchmarkNodes.get(name),
            to: button,
            count: 1,
            color: edgeColorByFamily.get(study.family) || family.color,
            emphasis: hasFilter ? "active" : "default",
          });
        }
      }
      scheduleDraw();
    }

    for (const link of graph.querySelectorAll("#graph-examples a")) {
      const example = new URL(link.href);
      link.addEventListener("click", (event) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        Object.assign(state, readGraphState(example.searchParams));
        syncSelectors();
        render();
        syncGraphUrl(example.hash);
      });
    }

    selector.addEventListener("change", () => {
      const problem = hasProblem(selector.value, state.problem) ? state.problem : "";
      const restriction = hasRestriction(selector.value, state.restriction) ? state.restriction : "";
      const measure = hasMeasure(selector.value, state.measure) ? state.measure : "";
      Object.assign(state, {
        origin: selector.value, problem, restriction, measure, family: "", benchmark: "", page: 1,
      });
      syncSelectors();
      render();
      syncGraphUrl();
    });
    measureSelector.addEventListener("change", () => {
      Object.assign(state, { measure: measureSelector.value, family: "", benchmark: "", page: 1 });
      render();
      syncGraphUrl();
    });
    restrictionSelector.addEventListener("change", () => {
      Object.assign(state, { restriction: restrictionSelector.value, family: "", benchmark: "", page: 1 });
      render();
      syncGraphUrl();
    });
    problemSelector.addEventListener("change", () => {
      Object.assign(state, { problem: problemSelector.value, family: "", benchmark: "", page: 1 });
      render();
      syncGraphUrl();
    });
    reset.addEventListener("click", () => {
      Object.assign(state, {
        origin: defaultOrigin, problem: "", restriction: "", measure: "", family: "", benchmark: "", page: 1,
      });
      syncSelectors();
      render();
      syncGraphUrl();
      selector.focus();
    });
    openPapers?.addEventListener("click", () => {
      const query = state.benchmark && !genericBuckets.has(state.benchmark) ? state.benchmark : "";
      applyGraphFilter?.({
        origin: state.origin, family: state.family, setting: state.benchmark, query, problem: state.problem,
        restriction: state.restriction, measure: state.measure,
      });
    });
    for (const [control, fallback, delta] of [[previous, next, -1], [next, previous, 1]]) {
      control.addEventListener("click", () => {
        state.page += delta;
        render();
        syncGraphUrl();
        if (control.disabled) {
          (fallback.disabled ? headings : fallback).focus({ preventScroll: true });
        }
      });
    }
    syncSelectors();
    graph.hidden = false;
    render();
    if (["g_origin", "g_problem", "g_restriction", "g_measure", "g_family", "g_benchmark", "g_page"].some((key) => params.has(key))) {
      syncGraphUrl();
    }
    new ResizeObserver(scheduleDraw).observe(stage);
    document.fonts?.ready?.then(scheduleDraw);
  }

  window.atlasGraph = { create: createKnowledgeGraph, settingsFor: benchmarkNames };
})();
