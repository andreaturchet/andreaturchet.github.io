(() => {
  "use strict";

  const get = (id) => document.getElementById(id);
  const corpus = window.reviewCorpus;
  const graph = window.atlasGraph;
  if (!corpus?.studies?.length) {
    get("load-error").hidden = false;
    return;
  }

  const rows = [
    { id: "M2", short: "Trained / tuned", label: "Trained or tuned" },
    { id: "M3", short: "Generated structure", label: "Generated structure" },
  ];
  const origins = [
    { id: "E1", short: "Constructed", label: "Constructed tests" },
    { id: "E2", short: "Reference", label: "Reference models" },
    { id: "E3", short: "Factory", label: "Factory models" },
    { id: "unresolved", short: "", label: "Unclear" },
  ];
  const families = [
    { id: "RL", label: "RL", full: "Reinforcement learning", color: "#4361ee" },
    { id: "GP/GEP/HH/ES", label: "GP/GEP/HH/ES", full: "Genetic programming, gene expression programming, hyper-heuristics or evolution strategies", color: "#1b8a64" },
    { id: "LLM", label: "LLM", full: "Large language models", color: "#8a5cf6" },
    { id: "other", label: "Other", full: "Other method families", color: "#a16c17" },
  ];

  // Problem classes come from a model-assisted coding of the review records; the methodology section says how.
  const problemClasses = [
    { id: "JS-F", label: "Flexible job shop", group: "Job shop" },
    { id: "JS-C", label: "Job shop, one machine per operation", group: "Job shop" },
    { id: "JS-X", label: "Complex job shop, fab model", group: "Job shop" },
    { id: "FS-H", label: "Hybrid flow shop", group: "Flow shop" },
    { id: "FS-P", label: "Flow shop, one machine per stage", group: "Flow shop" },
    { id: "PM-R", label: "Unrelated parallel machines", group: "Parallel machines" },
    { id: "PM-I", label: "Identical parallel machines", group: "Parallel machines" },
    { id: "PM-U", label: "Parallel machines, type not stated", group: "Parallel machines" },
    { id: "SM", label: "Single machine" },
    { id: "AL", label: "Assembly or production line" },
    { id: "MH", label: "Material handling" },
    { id: "OS", label: "Open shop" },
    { id: "PS", label: "Project scheduling", group: "Project scheduling" },
    { id: "PP", label: "Process plant" },
    { id: "CT", label: "Computing tasks" },
    { id: "OT", label: "Other defined system" },
  ];
  const noProblemClass = { id: "none", label: "Not determined" };
  const problemGroups = ["Job shop", "Flow shop", "Parallel machines"];
  const projectVariants = [
    { value: "PS-RCPSP", label: "Resource-constrained project scheduling (RCPSP) and extensions" },
    { value: "PS-MULTI", label: "Multi-project scheduling" },
    { value: "PS-SPACE", label: "Workspace interactions" },
  ];
  const problemById = new Map(problemClasses.map((item) => [item.id, item]));
  const problemOptions = [
    ...problemGroups.map((group) => ({ value: `group:${group}`, label: `Any ${group.toLowerCase()}`, group })),
    ...problemClasses.map(({ id, label, group = "" }) => ({ value: id, label, group })),
    ...projectVariants.map((item) => ({ ...item, group: "Project scheduling" })),
    { value: noProblemClass.id, label: noProblemClass.label, group: "" },
  ];
  const problemOptionByValue = new Map(problemOptions.map((option) => [option.value, option]));

  function problemLabel(study) {
    return (problemById.get(study.problem?.class) || noProblemClass).label;
  }

  function matchesProblem(study, value) {
    if (!value) return true;
    const item = problemById.get(study.problem?.class);
    if (study.projectVariants?.includes(value)) return true;
    if (value.startsWith("group:")) return item?.group === value.slice(6);
    return (item?.id || noProblemClass.id) === value;
  }

  function fillProblemSelect(select) {
    const option = ({ value, label }) => new Option(label, value);
    for (const group of [...problemGroups, "Project scheduling"]) {
      const node = document.createElement("optgroup");
      node.label = group;
      node.append(...problemOptions.filter((item) => item.group === group).map(option));
      select.append(node);
    }
    select.append(...problemOptions.filter((item) => !item.group).map(option));
  }

  // Process restrictions follow the same model-assisted coding; a label is kept when two models agree on it.
  const restrictions = [
    { id: "batching", label: "Batching" },
    { id: "setups", label: "Setup times" },
    { id: "re_entrant", label: "Re-entrant flow" },
    { id: "time_constraints", label: "Time constraints" },
    { id: "transport", label: "Transport" },
    { id: "limited_buffers", label: "Limited buffers" },
    { id: "breakdowns", label: "Breakdowns or maintenance" },
  ];
  const noRestriction = { id: "none", label: "None recorded" };
  const restrictionOptions = [...restrictions, noRestriction].map(({ id, label }) => ({ value: id, label }));
  const restrictionById = new Map(restrictionOptions.map((option) => [option.value, option]));

  function restrictionLabels(study) {
    return (study.restrictions || []).map((id) => restrictionById.get(id)?.label).filter(Boolean);
  }

  function matchesRestriction(study, value) {
    if (!value) return true;
    const listed = study.restrictions || [];
    return value === noRestriction.id ? !listed.length : listed.includes(value);
  }

  function fillRestrictionSelect(select) {
    select.append(...restrictionOptions.map(({ value, label }) => new Option(label, value)));
  }

  // Performance measures on which a study reports results, from the same model-assisted coding.
  const measures = [
    { id: "makespan", label: "Makespan" },
    { id: "due_date", label: "Tardiness and due dates" },
    { id: "flow_time", label: "Flow or cycle time" },
    { id: "throughput", label: "Throughput" },
    { id: "utilization", label: "Utilization" },
    { id: "wip", label: "Work in process" },
    { id: "energy", label: "Energy or emissions" },
    { id: "cost", label: "Cost or profit" },
  ];
  const noMeasure = { id: "none", label: "None recorded" };
  const measureOptions = [...measures, noMeasure].map(({ id, label }) => ({ value: id, label }));
  const measureById = new Map(measureOptions.map((option) => [option.value, option]));

  function measureLabels(study) {
    return (study.measures || []).map((id) => measureById.get(id)?.label).filter(Boolean);
  }

  function matchesMeasure(study, value) {
    if (!value) return true;
    const listed = study.measures || [];
    return value === noMeasure.id ? !listed.length : listed.includes(value);
  }

  function fillMeasureSelect(select) {
    select.append(...measureOptions.map(({ value, label }) => new Option(label, value)));
  }

  const studyCount = new Intl.NumberFormat("en");
  const collator = new Intl.Collator("en", { sensitivity: "base" });
  const pageSize = 24;
  // Baselines that a study compares its method with, from the same model-assisted coding.
  const baselines = [
    { id: "dispatching_rules", label: "Dispatching rules or heuristics", group: "Type of baseline" },
    { id: "factory_rule", label: "Factory or expert rule", group: "Type of baseline" },
    { id: "metaheuristic", label: "Metaheuristic", group: "Type of baseline" },
    { id: "exact_solver", label: "Exact solver", group: "Type of baseline" },
    { id: "learned_method", label: "Other learned method", group: "Type of baseline" },
    { id: "random_policy", label: "Random policy", group: "Type of baseline" },
    { id: "rule_fifo", label: "FIFO", group: "Dispatching rule" },
    { id: "rule_spt", label: "SPT", group: "Dispatching rule" },
    { id: "rule_lpt", label: "LPT", group: "Dispatching rule" },
    { id: "rule_edd", label: "EDD", group: "Dispatching rule" },
    { id: "rule_cr", label: "Critical ratio (CR)", group: "Dispatching rule" },
    { id: "rule_srpt", label: "Shortest remaining time (SRPT)", group: "Dispatching rule" },
    { id: "rule_mwkr", label: "Most work or operations remaining (MWKR, MOPNR)", group: "Dispatching rule" },
    { id: "rule_slack", label: "Least slack", group: "Dispatching rule" },
    { id: "rule_atc", label: "ATC family", group: "Dispatching rule" },
    { id: "rule_wspt", label: "Weighted SPT", group: "Dispatching rule" },
  ];
  const noBaseline = { id: "none", label: "None recorded" };
  const baselineOptions = [...baselines, noBaseline].map(({ id, label, group = "" }) => ({ value: id, label, group }));
  const baselineById = new Map(baselineOptions.map((option) => [option.value, option]));

  function matchesBaseline(study, value) {
    if (!value) return true;
    const listed = study.baselines || [];
    return value === noBaseline.id ? !listed.length : listed.includes(value);
  }

  const search = get("search");
  const yearSelect = get("year");
  const problemSelect = get("problem");
  const restrictionSelect = get("restriction");
  const measureSelect = get("measure");
  const matrixSelects = [yearSelect, problemSelect, restrictionSelect, measureSelect];
  const sortSelect = get("sort");
  const dialog = get("study-detail");
  const previous = get("previous");
  const next = get("next");
  const resultsCount = get("results-count");
  const selectedSummary = get("selection");
  const reset = get("reset");
  const papersTitle = get("papers-title");

  function normalize(value) {
    return value.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[‐‑‒–—−]/gu, "-").toLowerCase();
  }

  function fold(value) {
    return value.replace(/[^\p{L}\p{N}]+/gu, "");
  }

  // Joins the words of a field and records where each word part starts. Parts split at
  // capitals and digits, so "MiniFab" has "Fab" and "SMT2020" has "2020". A short search
  // term must begin at such a start: "RL" finds "RL-based" and skips "world".
  const wordPart = /\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\p{N}+|\p{L}+/gu;
  function indexWords(value) {
    let text = "";
    const starts = [];
    for (const part of value.normalize("NFKD").replace(/\p{M}/gu, "").match(wordPart) || []) {
      starts.push(text.length);
      text += part.toLowerCase();
    }
    return { text, starts };
  }

  const studies = corpus.studies.map((study) => {
    const fields = [
      study.id, study.title, study.author, study.venue, study.url,
      ...study.reports.flatMap(({ id, title, authors, venue, url, doi }) => [id, title, ...authors, venue, url, doi]),
      ...study.settings.map(({ name }) => name),
      ...Object.values(study.benchmarks || {}).flat(),
    ].filter(Boolean);
    return {
      ...study,
      searchIndex: fields.map(normalize).join("\n"),
      wordIndex: fields.map(indexWords),
    };
  });

  function queryTerms(query) {
    const cleaned = normalize(query)
      .replace(/(^|\s)doi:\s*/gu, "$1")
      .replace(/\bmini[\s-]+fab\b/gu, "minifab")
      .replace(/\bor[\s-]+library\b/gu, "orlibrary")
      .trim();
    return cleaned.split(/\s+/u).filter((term) => fold(term));
  }

  const benchmarkNames = new Map([
    ["minifab", /\bmini[ \-]*fab\b/u],
    ["orlibrary", /\bor[ \-]*library\b/u],
  ]);

  function matchesTerm(study, term) {
    if (/^(?:10\.\d+\/|https?:\/\/)/u.test(term)) return study.searchIndex.includes(term);
    const folded = fold(term);
    const benchmark = benchmarkNames.get(folded);
    if (benchmark) return benchmark.test(study.searchIndex);
    // Four characters or more match anywhere in a field, as "shop" in "flowshop".
    if (folded.length >= 4) return study.wordIndex.some(({ text }) => text.includes(folded));
    return study.wordIndex.some(({ text, starts }) => starts.some((start) => text.startsWith(folded, start)));
  }
  const years = [...new Set(studies.map(({ year }) => year))].sort((a, b) => b - a).map(String);
  const rowById = new Map(rows.map((item) => [item.id, item]));
  const originById = new Map(origins.map((item) => [item.id, item]));
  const familyById = new Map(families.map((item) => [item.id, item]));

  function matchesSetting(study, origin, setting) {
    return study.origins.includes(origin) && graph?.settingsFor(study, origin).includes(setting);
  }

  const params = new URLSearchParams(location.search);
  const requestedPage = Number(params.get("page"));
  const origin = originById.has(params.get("origin")) ? params.get("origin") : "";
  const requestedSetting = params.get("setting") || "";
  const setting = requestedSetting && studies.some((study) => matchesSetting(study, origin, requestedSetting))
    ? requestedSetting : "";
  const state = {
    query: params.get("q") || "",
    year: years.includes(params.get("year")) ? params.get("year") : "",
    problem: problemOptionByValue.has(params.get("problem")) ? params.get("problem") : "",
    restriction: restrictionById.has(params.get("restriction")) ? params.get("restriction") : "",
    measure: measureById.has(params.get("measure")) ? params.get("measure") : "",
    baseline: baselineById.has(params.get("baseline")) ? params.get("baseline") : "",
    row: rowById.has(params.get("row")) ? params.get("row") : "",
    origin,
    setting,
    family: familyById.has(params.get("family")) ? params.get("family") : "",
    sort: ["oldest", "title"].includes(params.get("sort")) ? params.get("sort") : "recent",
    page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    study: "",
  };

  function studyLabel(count) {
    return `${studyCount.format(count)} ${count === 1 ? "study" : "studies"}`;
  }

  function element(tag, text = "", className = "") {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, className, action) {
    const node = element("button", text, className);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function link(text, href) {
    const node = element("a", text);
    node.href = href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    return node;
  }

  function setOrigin(origin) {
    if (state.origin !== origin) state.setting = "";
    state.origin = origin;
  }

  function selectFilter(name, id) {
    const value = state[name] === id ? "" : id;
    if (name === "origin") setOrigin(value);
    else state[name] = value;
    updateFilters();
  }

  function axisButton(id, code, short, label, action) {
    const node = button(code, "round", action);
    node.id = id;
    node.setAttribute("aria-label", short ? `${code} · ${label}` : label);
    if (short) node.append(element("span", short, "axis-label"));
    return node;
  }

  const top = element("tr");
  const corner = element("td");
  const originButtons = new Map();
  top.append(corner);
  for (const { id, short, label } of origins) {
    const header = element("th");
    header.scope = "col";
    const heading = id === "unresolved" ? "Unclear test environment" : label;
    const node = axisButton(`origin-${id}`, id === "unresolved" ? label : id, short, heading,
      () => selectFilter("origin", id));
    originButtons.set(id, node);
    header.append(node);
    top.append(header);
  }
  const uniqueHeading = element("th", "Unique");
  uniqueHeading.scope = "col";
  uniqueHeading.setAttribute("aria-label", "Unique studies");
  top.append(uniqueHeading);
  get("matrix-head").append(top);
  // Narrow screens hide the column captions and show them in this line instead.
  get("matrix-legend").textContent = origins.filter(({ short }) => short)
    .map(({ id, short }) => `${id} ${short}`).join(" · ");

  const totals = element("tr");
  const totalsHeading = element("th", "Total");
  totalsHeading.scope = "row";
  totals.append(totalsHeading);
  const columnTotals = origins.map(() => element("td"));
  const grandTotal = element("td");
  totals.append(...columnTotals, grandTotal);
  get("matrix-foot").append(totals);

  const rowButtons = new Map();
  const cells = [];
  const rowTotals = new Map();
  for (const row of rows) {
    const line = element("tr");
    const header = element("th");
    header.scope = "row";
    const node = axisButton(`row-${row.id}`, row.id, row.short, row.label,
      () => selectFilter("row", row.id));
    rowButtons.set(row.id, node);
    header.append(node);
    line.append(header);

    for (const origin of origins) {
      const cell = element("td");
      const control = button("", "cell", () => {
        const clear = state.row === row.id && state.origin === origin.id;
        state.row = clear ? "" : row.id;
        setOrigin(clear ? "" : origin.id);
        updateFilters();
      });
      cells.push({ row, origin, control });
      cell.append(control);
      line.append(cell);
    }
    const rowTotal = element("td", "", "row-total");
    rowTotals.set(row.id, rowTotal);
    line.append(rowTotal);
    get("matrix-body").append(line);
  }

  const familyButtons = new Map();
  for (const { id, label, full, color } of families) {
    const control = button("", "family", () => selectFilter("family", id));
    control.id = `family-${id.startsWith("GP/") ? "GP" : id}`;
    const track = element("span", "", "track");
    const bar = element("span", "", "fill");
    const number = element("span", "", "number");
    track.setAttribute("aria-hidden", "true");
    bar.style.backgroundColor = color;
    track.append(bar);
    control.append(element("span", label), track, number);
    get("families").append(control);
    familyButtons.set(id, { control, bar, number, full });
  }
  for (const year of years) {
    const option = element("option", year);
    option.value = year;
    yearSelect.append(option);
  }

  function describeCounts(total, filters) {
    return filters.length ? `${studyLabel(total)} · ${filters.join(" · ")}` : `${studyLabel(total)} in the full review`;
  }

  function renderCharts(base, matrixSelection, scope, matrixFilters, familyFilter) {
    for (const [id, control] of originButtons) {
      control.setAttribute("aria-pressed", state.origin === id);
    }
    for (const [id, control] of rowButtons) {
      control.setAttribute("aria-pressed", state.row === id);
    }

    const matrixStudies = state.family ? base.filter((study) => study.family === state.family) : base;
    const counts = cells.map(({ row, origin }) => matrixStudies.filter(
      (study) => study.row === row.id && study.origins.includes(origin.id),
    ).length);
    const largestCell = Math.max(1, ...counts);
    cells.forEach(({ row, origin, control }, index) => {
      const count = counts[index];
      const selected = row.id === state.row && origin.id === state.origin;
      control.textContent = studyCount.format(count);
      const originLabel = origin.id === "unresolved" ? "Unclear test environment" : origin.label;
      control.setAttribute("aria-label", `${row.id} ${row.label}, ${originLabel}, ${studyLabel(count)}`);
      control.setAttribute("aria-pressed", selected);
      const axisMatch = (!state.row || state.row === row.id) && (!state.origin || state.origin === origin.id);
      control.classList.toggle("axis-active", Boolean(state.row || state.origin) && axisMatch);
      control.style.setProperty("--heat", `${36 * Math.sqrt(count / largestCell)}%`);
    });

    for (const [id, cell] of rowTotals) {
      cell.textContent = studyCount.format(matrixStudies.filter((study) => study.row === id).length);
    }
    origins.forEach(({ id }, index) => {
      columnTotals[index].textContent = studyCount.format(matrixStudies.filter((study) => study.origins.includes(id)).length);
    });
    grandTotal.textContent = studyCount.format(matrixStudies.length);

    const familyCounts = new Map();
    for (const { family } of matrixSelection) {
      familyCounts.set(family, (familyCounts.get(family) || 0) + 1);
    }
    const largestFamily = Math.max(1, ...familyCounts.values());
    for (const [id, { control, bar, number, full }] of familyButtons) {
      const count = familyCounts.get(id) || 0;
      number.textContent = studyCount.format(count);
      control.setAttribute("aria-label", `${full}, ${studyLabel(count)}`);
      control.setAttribute("aria-pressed", state.family === id);
      bar.style.width = `${(count / largestFamily) * 100}%`;
    }
    get("matrix-context").textContent = describeCounts(matrixStudies.length, [...scope, familyFilter].filter(Boolean));
    get("family-context").textContent = describeCounts(matrixSelection.length, [...scope, ...matrixFilters]);
  }

  function metaLine(parts) {
    return parts.filter(Boolean).join(" · ");
  }

  function studyItem(study) {
    const item = element("li", "", "study");
    const info = element("div");
    const title = button(study.title, "study-title", () => openStudy(study, title));
    title.setAttribute("aria-haspopup", "dialog");
    info.append(title, element("p", metaLine([study.author, study.year, study.venue]), "study-meta"));

    const tags = element("div", "", "tags");
    const family = familyById.get(study.family);
    const badge = element("span", family.label, "tag");
    badge.title = family.full;
    const dot = element("i");
    dot.style.backgroundColor = family.color;
    dot.setAttribute("aria-hidden", "true");
    badge.prepend(dot);
    tags.append(badge, element("span", study.row, "tag"));
    for (const origin of study.origins) {
      tags.append(element("span", origin === "unresolved" ? "Unclear" : origin, "tag"));
    }
    item.append(info, tags);
    return item;
  }

  // Settings that the review recorded without an environment column.
  const unassigned = { id: "unmapped", label: "Environment not assigned" };

  function settingGroup(origin, study, reports) {
    const block = element("div", "", "setting-group");
    block.append(element("h4", origin.label));
    if (origin.id === unassigned.id) {
      block.append(element("p", "The review recorded these settings without an environment column.", "note"));
    }
    if (origin.id === "unresolved") {
      const note = study.boundaryReview
        ? "A community environment awaits a boundary rule."
        : "At least one test environment still needs an E1–E3 classification.";
      block.append(element("p", note, "note"));
    }

    const settings = study.settings.filter((setting) => setting.origin === origin.id);
    if (!settings.length) {
      const note = study.settings.some((setting) => setting.origin === unassigned.id)
        ? `No recorded setting has this column. See “${unassigned.label}” below.`
        : "A structured scenario entry is unavailable in this review snapshot.";
      block.append(element("p", note, "note"));
      return block;
    }
    const items = settings.map(({ name, report }) => {
      const item = element("li");
      const sourceLabel = /^(?:(?:both )?case stud(?:y|ies)|fab|case\s*\d+|group\s*\d+|[a-z]\d+(?:-[a-z])?|small|medium|large)$/iu.test(name);
      const description = sourceLabel ? `${name} (source label)` : name;
      item.append(element("span", description));
      const citation = link(metaLine([report, reports.get(report).year]), reports.get(report).url);
      citation.className = "study-meta";
      item.append(citation);
      return item;
    });
    const list = element("ul", "", "detail-list");
    list.append(...items);
    block.append(list);
    return block;
  }

  function openStudy(study, trigger = papersTitle) {
    get("detail-id").textContent = study.id;
    get("study-title").textContent = study.title;
    get("detail-meta").textContent = metaLine([study.author, study.year, study.venue]);
    get("primary-source").href = study.url;
    const comparison = {
      ST0329: "tassel", ST0525: "stock", ST0640: "keps", ST0817: "gp", ST0873: "gu"
    }[study.id];
    const fabLink = get("compare-fab");
    fabLink.hidden = !comparison;
    if (comparison) {
      const other = comparison === "stock" ? "tassel" : "stock";
      fabLink.href = "fab-baselines/?a=" + comparison + "&b=" + other;
    } else {
      fabLink.removeAttribute("href");
    }

    const reviewed = study.problem?.source === "source_checked";
    const attribution = reviewed ? "checked against the papers" : "assigned by language models";
    const variantNames = projectVariants.filter(({ value }) => study.projectVariants?.includes(value));
    const facts = [
      ["Method family", familyById.get(study.family).full],
      ["Matrix row", metaLine([study.row, rowById.get(study.row).label])],
      ["Test environments", study.origins.map((id) => originById.get(id).label).join(", ")],
      ["Problem class", problemById.has(study.problem?.class)
        ? metaLine([problemLabel(study), attribution]) : noProblemClass.label],
      ...(variantNames.length ? [["Project scheduling variants", variantNames.map(({ label }) => label).join(" · ")]] : []),
      ["Process restrictions", restrictionLabels(study).length
        ? metaLine([restrictionLabels(study).join(", "), "assigned by language models"]) : noRestriction.label],
      ["Performance measures", measureLabels(study).length
        ? metaLine([measureLabels(study).join(", "), attribution]) : noMeasure.label],
      ["Baselines", baselineTags(study)],
    ];
    get("detail-facts").replaceChildren(...facts.flatMap(([label, value]) => {
      const description = element("dd");
      description.append(value);
      return [element("dt", label), description];
    }));

    const reports = new Map(study.reports.map((report) => [report.id, report]));
    const groups = study.origins.map((origin) => settingGroup(originById.get(origin), study, reports));
    if (study.settings.some((setting) => setting.origin === unassigned.id)) {
      groups.push(settingGroup(unassigned, study, reports));
    }
    get("settings-list").replaceChildren(...groups);

    get("detail-reports").replaceChildren(...study.reports.map((report) => {
      const item = element("li");
      item.append(
        link(report.title, report.url),
        element("span", metaLine([report.id, report.authors.join(", "), report.year, report.venue]), "study-meta"),
      );
      return item;
    }));
    studyTrigger = trigger;
    dialog.showModal();
    dialog.scrollTop = 0;
    state.study = study.id;
    syncUrl();
  }

  let studyTrigger = papersTitle;
  // A baseline in the study sheet lists the studies that share it; the paper list then shows only that filter.
  function showBaseline(value) {
    closeStudy();
    Object.assign(state, {
      query: "", year: "", problem: "", restriction: "", measure: "", baseline: value, row: "", origin: "", family: "",
      setting: "",
    });
    search.value = "";
    for (const select of matrixSelects) select.value = "";
    updateFilters();
    papersTitle.focus({ preventScroll: true });
    get("papers").scrollIntoView();
  }

  function baselineTags(study) {
    const listed = (study.baselines || []).map((id) => baselineById.get(id)).filter(Boolean);
    if (!listed.length) return noBaseline.label;
    const tags = element("span", "", "baseline-tags");
    for (const { value, label } of listed) {
      const tag = button(label, "baseline-tag", () => showBaseline(value));
      tag.dataset.baseline = value;
      tag.setAttribute("aria-label", `${label}: show the studies with this baseline`);
      tags.append(tag);
    }
    const attribution = study.baselinesChecked
      ? "assigned by language models, corrected against the paper" : "assigned by language models";
    tags.append(element("span", attribution, "baseline-note"));
    return tags;
  }

  function closeStudy() {
    state.study = "";
    syncUrl();
    dialog.close();
    studyTrigger.focus({ preventScroll: true });
  }

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeStudy();
  });
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    closeStudy();
  });

  function compareStudies(a, b) {
    const titleOrder = collator.compare(a.title, b.title) || collator.compare(a.id, b.id);
    if (state.sort === "title") return titleOrder;
    const yearOrder = state.sort === "oldest" ? a.year - b.year : b.year - a.year;
    return yearOrder || titleOrder;
  }

  function renderFilterPickers(selects) {
    for (const select of selects) {
      const { value, dataset } = select;
      const option = select.selectedOptions[0];
      const picker = select.parentElement;
      let label = option.dataset.inlineLabel ?? option.label;
      if (value === "" && dataset.allLabel) {
        label = dataset.allLabel;
      } else if (value === "none" && dataset.noneLabel) {
        label = dataset.noneLabel;
      }
      picker.querySelector("b").textContent = label.replace(/^\p{Lu}(?=\p{Ll})/u, (initial) => initial.toLowerCase());
      picker.classList.toggle("is-active", value !== (dataset.defaultValue ?? ""));
    }
  }

  function render() {
    renderFilterPickers(matrixSelects);
    const terms = queryTerms(state.query);
    const base = studies.filter((study) =>
      (!state.year || String(study.year) === state.year) &&
      matchesProblem(study, state.problem) &&
      matchesRestriction(study, state.restriction) &&
      matchesMeasure(study, state.measure) &&
      matchesBaseline(study, state.baseline) &&
      (!state.setting || matchesSetting(study, state.origin, state.setting)) &&
      terms.every((term) => matchesTerm(study, term)),
    );
    const matrixSelection = base.filter((study) =>
      (!state.row || study.row === state.row) && (!state.origin || study.origins.includes(state.origin)),
    );
    const matches = (state.family ? matrixSelection.filter((study) => study.family === state.family) : [...matrixSelection])
      .sort(compareStudies);

    const query = state.query.trim();
    const scope = [
      query && query !== state.setting && `Search “${query}”`,
      state.year && `Year ${state.year}`,
      state.problem && `Problem class ${problemOptionByValue.get(state.problem).label}`,
      state.restriction && `Restriction ${restrictionById.get(state.restriction).label}`,
      state.measure && `Measure ${measureById.get(state.measure).label}`,
      state.baseline && `Baseline ${baselineById.get(state.baseline).label}`,
      state.setting && `Setting ${state.setting}`,
    ].filter(Boolean);
    const matrixFilters = [
      state.row && `Method ${state.row}`,
      state.origin && `Environment ${originById.get(state.origin).label}`,
    ].filter(Boolean);
    const familyFilter = state.family && `Family ${familyById.get(state.family).label}`;
    renderCharts(base, matrixSelection, scope, matrixFilters, familyFilter);

    const selection = [...scope, ...matrixFilters, familyFilter].filter(Boolean);
    selectedSummary.hidden = !selection.length;
    selectedSummary.textContent = selection.join(" · ");
    reset.disabled = !selection.length;

    const total = matches.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    state.page = Math.min(state.page, pages);
    const first = (state.page - 1) * pageSize;
    const last = Math.min(first + pageSize, total);
    const range = pages > 1 ? ` · Showing ${studyCount.format(first + 1)}–${studyCount.format(last)}` : "";
    resultsCount.textContent = `${studyLabel(total)}${range}`;
    get("empty").hidden = total > 0;
    get("results").replaceChildren(...matches.slice(first, last).map(studyItem));
    get("pagination").hidden = pages <= 1;
    get("page-status").textContent = `Page ${state.page} of ${pages}`;
    previous.disabled = state.page === 1;
    next.disabled = state.page >= pages;
  }

  function updateUrl() {
    if (location.protocol === "file:") return;
    const url = new URL(location.href);
    const filters = {
      q: state.query.trim(),
      year: state.year,
      problem: state.problem,
      restriction: state.restriction,
      measure: state.measure,
      baseline: state.baseline,
      row: state.row,
      origin: state.origin,
      setting: state.setting,
      family: state.family,
      sort: state.sort === "recent" ? "" : state.sort,
      page: state.page > 1 ? state.page : "",
      study: state.study,
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href === location.href) return;
    try {
      history.replaceState(null, "", url);
    } catch (error) {
      // WebKit can rate-limit writes. Search and filters can still render.
      if (error.name !== "SecurityError") throw error;
    }
  }

  let pendingUrlUpdate;
  function syncUrl(defer = false) {
    clearTimeout(pendingUrlUpdate);
    if (defer) {
      pendingUrlUpdate = setTimeout(updateUrl, 300);
    } else {
      updateUrl();
    }
  }

  function updateFilters(deferUrl = false) {
    state.page = 1;
    render();
    syncUrl(deferUrl);
  }

  function clearFilters() {
    Object.assign(state, {
      query: "", year: "", problem: "", restriction: "", measure: "", baseline: "", row: "", origin: "", family: "",
      setting: "",
    });
    search.value = "";
    yearSelect.value = "";
    problemSelect.value = "";
    restrictionSelect.value = "";
    measureSelect.value = "";
    updateFilters();
    search.focus();
  }

  function changePage(delta) {
    state.page += delta;
    render();
    syncUrl();
    papersTitle.focus({ preventScroll: true });
    get("papers").scrollIntoView();
  }

  function clickedBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  let backdropPress = false;
  dialog.addEventListener("pointerdown", (event) => {
    backdropPress = clickedBackdrop(event);
  });
  dialog.addEventListener("click", (event) => {
    if (backdropPress && event.detail > 0 && clickedBackdrop(event)) closeStudy();
    backdropPress = false;
  });

  search.value = state.query;
  yearSelect.value = state.year;
  sortSelect.value = state.sort;
  search.addEventListener("input", () => {
    state.query = search.value;
    updateFilters(true);
  });
  fillProblemSelect(problemSelect);
  problemSelect.value = state.problem;
  problemSelect.addEventListener("change", () => {
    state.problem = problemSelect.value;
    updateFilters();
  });
  fillMeasureSelect(measureSelect);
  measureSelect.value = state.measure;
  measureSelect.addEventListener("change", () => {
    state.measure = measureSelect.value;
    updateFilters();
  });
  fillRestrictionSelect(restrictionSelect);
  restrictionSelect.value = state.restriction;
  restrictionSelect.addEventListener("change", () => {
    state.restriction = restrictionSelect.value;
    updateFilters();
  });
  yearSelect.addEventListener("change", () => {
    state.year = yearSelect.value;
    updateFilters();
  });
  sortSelect.addEventListener("change", () => {
    state.sort = sortSelect.value;
    updateFilters();
  });
  reset.addEventListener("click", clearFilters);
  get("empty-reset").addEventListener("click", clearFilters);
  previous.addEventListener("click", () => changePage(-1));
  next.addEventListener("click", () => changePage(1));

  function applyGraphFilter({
    origin = "", family = "", setting = "", query = "", problem = "", restriction = "", measure = "",
  }) {
    Object.assign(state, {
      query, year: "", problem, restriction, measure, baseline: "", row: "", origin, family, setting,
    });
    search.value = state.query;
    yearSelect.value = "";
    problemSelect.value = problem;
    restrictionSelect.value = restriction;
    measureSelect.value = measure;
    updateFilters();
    papersTitle.focus({ preventScroll: true });
    get("papers").scrollIntoView();
  }

  get("corpus-total").textContent = studyLabel(studies.length);
  get("data-version").textContent = `Data export ${corpus.version}.`;
  render();
  get("explorer").hidden = false;
  graph?.create({
    studies, origins, families, studyLabel, openStudy, applyGraphFilter, renderFilterPickers,
    problemOptions, matchesProblem, problemLabel, fillProblemSelect,
    restrictionOptions, matchesRestriction, fillRestrictionSelect,
    measureOptions, matchesMeasure, fillMeasureSelect,
  });

  for (const link of document.querySelectorAll('#methodology a[aria-haspopup="dialog"]')) {
    const studyId = new URL(link.href).searchParams.get("study");
    const study = studies.find(({ id }) => id === studyId);
    if (!study) continue;
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openStudy(study, link);
    });
  }

  const deepLink = studies.find((study) => study.id === params.get("study"));
  if (deepLink) openStudy(deepLink);
  else if (["q", "year", "problem", "restriction", "measure", "baseline", "row", "origin", "setting", "family", "sort", "page",
    "study"].some((key) => params.has(key))) syncUrl();
})();
