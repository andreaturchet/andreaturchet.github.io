"use strict";

const byId = id => document.getElementById(id);
const fields = [
  ["window", "CQT left", ["None", "5 min", "20 min", "60 min"]],
  ["priority", "Priority", ["Super-hot", "Hot", "Regular"]],
  ["setup", "Setup", ["X", "Y"]],
  ["wait", "Waited", [5, 15, 30, 60], " min"],
  ["due", "Time to due date", [1, 2, 4, 8, 12, 24], " h"],
  ["work", "Work left", [1, 2, 4, 8], " h"]
];
const examples = {
  priority: [["None","Hot","Y",5,8,4], ["None","Regular","X",30,4,4]],
  deadline: [["None","Regular","X",60,12,4], ["None","Regular","X",15,2,4]],
  cqt: [["20 min","Regular","Y",5,12,4], ["None","Hot","X",30,2,4]],
  slack: [["60 min","Regular","X",30,8,4], ["5 min","Regular","X",15,1,4]],
  run: [["5 min","Hot","Y",60,2,4], ["None","Regular","X",5,8,4]]
};
for (const [key,label,values,unit = ""] of fields) {
  const row = byId("attributes").insertRow();
  const header = document.createElement("th");
  header.scope = "row";
  header.textContent = label;
  row.append(header);
  for (const lot of ["A","B"]) {
    const input = document.createElement("select");
    input.id = key + lot;
    input.setAttribute("aria-label", label + " for lot " + lot);
    for (const value of values) input.add(new Option(value + unit, value));
    row.insertCell().append(input);
  }
}

function readLot(name) {
  const value = field => byId(field + name).value;
  return {
    name,
    window: value("window"),
    active: value("window") === "None" ? 1 : 0,
    priority: byId("priority" + name).selectedIndex,
    setup: value("setup") === "X" ? 0 : 1,
    fifo: -Number(value("wait")),
    deadline: Number(value("due")),
    ratio: Number(value("due")) / Number(value("work"))
  };
}

function updateQueue() {
  const lots = ["A","B"].map(readLot);
  const eligible = lots.filter(lot => !byId("minimum").checked || !lot.setup);
  const [a,b] = lots;
  const reasons = {
    active: "Only one lot is under a time constraint.",
    priority: "The higher priority class wins.",
    setup: "This lot matches setup X.",
    fifo: "This lot has waited longer.",
    deadline: "Arrival times tie. The earlier due date wins.",
    ratio: "Lower CR wins. A = " + a.ratio + " and B = " + b.ratio + "."
  };
  function pick(id, order) {
    let choice = "Wait";
    let why = "Neither lot can continue the minimum run.";
    if (eligible.length === 1) {
      choice = "Lot " + eligible[0].name;
      why = "Only this lot can continue the minimum run.";
    } else if (eligible.length === 2) {
      const key = order.find(k => a[k] !== b[k]);
      choice = key ? "Lot " + (a[key] < b[key] ? "A" : "B") : "Tie";
      why = key ? reasons[key] : "No remaining criterion separates the lots.";
    }
    byId(id + "-pick").textContent = choice;
    byId(id + "-why").textContent = why;
    return choice;
  }
  const prefix = ["active","priority","setup"];
  const fifo = pick("paper", [...prefix,"fifo"]);
  const cr = pick("cr", [...prefix,"ratio"]);
  const native = pick("native", ["active","setup","priority","fifo","deadline"]);
  let lesson = "All three rankings agree for this queue. Try changing the priority or the required setup.";
  if (eligible.length < 2) lesson = "The minimum run restricts eligibility before ranking. Clear it to see which lot each rule would choose.";
  else if (!a.active && !b.active && a.window !== b.window) lesson = "Both windows are active. None of these rules compares minutes to expiry. A lot can be close to a CQT violation even with a distant delivery date.";
  else if (fifo !== native) lesson = a.priority !== b.priority ? "Setup-first FIFO can make a hot lot wait to avoid a setup change. The proposal checks priority before setup." : "The example’s setup-first rule resolves equal arrival times by due date. The paper’s FIFO description leaves that tie open.";
  else if (fifo !== cr) lesson = "FIFO and CR reach the final tie-break. Arrival order and delivery pressure can point to different lots.";
  else if (fifo === "Tie") lesson = "A simulator still needs a deterministic way to resolve this tie. Report that choice when comparing implementations.";
  else if (a.active !== b.active) lesson = "CQT status decides before priority, setup or the tie-break. This alone cannot guarantee completion within the window.";
  byId("lesson").textContent = lesson;
}

function restore() {
  const key = byId("scenario").value;
  examples[key].forEach((values,i) => fields.forEach(([field],j) => {
    byId(field + (i ? "B" : "A")).value = values[j];
  }));
  byId("minimum").checked = key === "run";
  updateQueue();
}
byId("scenario").addEventListener("change", restore);
byId("restore").addEventListener("click", restore);
byId("attributes").addEventListener("change", updateQueue);
byId("minimum").addEventListener("change", updateQueue);
document.querySelectorAll("[data-example]").forEach(button => button.addEventListener("click", () => {
  byId("scenario").value = button.dataset.example;
  restore();
  byId("scenario").focus({preventScroll:true});
  byId("queue").scrollIntoView();
}));
restore();

const scalePaper = "10.1007/s00170-025-16117-2";
const tasselPaper = "10.1109/WSC60868.2023.10407747";
const tasselRepo = "https://github.com/ingambe/RL4SemiconductorFabSched/tree/89467c6a14931a8e9e33f66af29b91b1ed72f929";
const weights = tasselRepo + "/simulation/es";
const sources = [
  {
    id:"fifo", title:"Hierarchical FIFO", author:"Hierarchy as described by Stöckermann et al. 2025", model:"SMT2020", fit:"primary", study:"ST0525",
    rule:"Active CQT → super-hot, hot, regular → current setup → first arrival.",
    results:"Table 5 gives the highest normalized wafer count to FIFO (100 vs. 98.3 for CR; tardiness 3.2 vs. 2.4). In Tassel’s six-month HVLM test, FIFO had lower mean cost than CR (38,013.67 vs. 39,813.37), but longer average cycle time for regular lots (72.57 vs. 70.80 days).",
    access:"Public PySCFabSim inputs and ranking code exist. The proposed order needs a separate local implementation.",
    reason:"Stöckermann et al. and Tassel et al. attribute this hierarchy to the SMT2020 testbed. Stöckermann et al. chose CR as the final key. FIFO as the final key is our proposal. FIFO is the original HVLM tie-break. It lets us compare output without depending on estimated work remaining. Once earlier criteria tie, it ignores due dates and remaining CQT slack.",
    links:[["Stöckermann §4.1, Table 5",scalePaper],["Tassel et al. 2023, Table 1(a)",tasselPaper],["Code and inputs",tasselRepo]]
  },
  {
    id:"cr", title:"Hierarchical CR", author:"Stöckermann et al. 2025", model:"SMT2020", fit:"secondary", study:"ST0525",
    rule:"Same first three criteria as proposed FIFO. Divide time to due date by the expected time to complete the lot and take the lowest ratio.",
    results:"Lowest tardiness among five rules (2.4 vs. 3.2 for FIFO, worst rule = 100). The measure includes unfinished work against step targets. FIFO finished more wafers (100 vs. 98.3).",
    access:"Implementable without training when due dates and remaining work are available.",
    reason:"Useful for testing deadline pressure. Our flow factor measures waiting, transport and processing time relative to processing time, excluding setup. A delivery deadline does not directly measure that cost.",
    links:[["§4.1, Table 5",scalePaper],["Open paper, p. 15","https://arxiv.org/pdf/2505.11135#page=15"]]
  },
  {
    id:"tassel-rules", title:"SMT2020 HVLM / LVHM heuristics", author:"Tassel et al. 2023", model:"SMT2020 · both mixes", fit:"secondary", study:"ST0329",
    rule:"Active CQT → lot priority → setup match → FIFO for HVLM or CR for LVHM. Both rules were tested on both mixes.",
    results:"Over six months and 100 seeds on HVLM, FIFO had lower mean cost than CR (38,013.67 vs. 39,813.37), while CR had shorter cycle time for regular lots (70.80 vs. 72.57 days). Both rules reported 0.00% of regular lots on time.",
    access:"Public code and inputs. In the public FIFO runner, ties go to the earlier due date. Where the code checks minimum runs depends on how it selects the tool.",
    reason:"Confirms FIFO as the HVLM tie-break convention and supplies public SMT2020 inputs. Tool-selection and minimum-run differences must be checked before comparing results.",
    links:[["Table 1(a–b)",tasselPaper],["Code and inputs",tasselRepo]]
  },
  {
    id:"kopp",title:"Original testbed",author:"Kopp et al. 2020",model:"SMT2020",fit:"secondary",
    rule:"Priority → least setup time → first arrival for HVLM or CR for low-volume, high-mix. In the SMT2020 Data Specification, Release 1.0, MINRUN is defined in §3.4 and applied to implant tool groups alongside the setup tier in §3.11. The specification ships with the testbed and is a separate document from the article.",
    results:"The journal case study reports lot throughput, cycle time and on-time share.",
    access:"Rules can be implemented from the description. The rule ignores the CQT limits in §3.13, which require separate customization (see CQT-aware dispatching below).",
    reason:"Supports our choice of tie-break. Adding a CQT tier changes the policy, so the proposed reference is an adaptation.",
    links:[["Journal §§III-E, V-A","10.1109/TSM.2020.3001933"]]
  },
  {
    id:"kopp-cqt",title:"CQT-aware dispatching",author:"Kopp et al. 2020",model:"SMT2020",fit:"secondary",
    rule:"Priority → least setup time → CQT urgency (QTCR or QTS) → CR on LVHM. A separate rule can limit entry into CQT segments.",
    results:"Main tests used LVHM (2 years, 1-year warm-up, 10 replications). Section 4.4 also reports preliminary HVLM deterioration for CQT rules, attributed mainly to FIFO replacing CR.",
    access:"Rules are described in the paper, but we have not found the authors’ code.",
    reason:"Orders active CQT windows by urgency rather than using a binary flag. Formulas and segment entry control need verification before adapting to HVLM.",
    links:[["WSC §§3–4","10.1109/WSC48552.2020.9383889"]]
  },
  {
    id:"native",title:"PySCFabSim native dispatcher (05a7c29)",author:"Local pilot baseline",model:"SMT2020 HVLM",fit:"excluded",
    rule:"For single lots, minimum run → active CQT → least setup time → lot priority → FIFO (ties by due date) or CR. After ranking, the dispatcher prefers full batches, can move a lot to a sibling tool with the setup and can refuse a lot that breaks a minimum run.",
    results:"Used in our 50-day HVLM pilot (PySCFabSim commit 37b9651, five paired seeds, 2,244 initial WIP lots). Swapping priority and setup showed no clear effect on 50-day totals under either FIFO or CR; CR reduced output and raised flow factor on every seed.",
    access:"Implemented in our local PySCFabSim runner. The single-tool queue example above illustrates how setup-first ordering diverges from our proposal.",
    reason:"A setup match can take precedence over a hot lot, and the rule uses setup duration plus a minimum-run tier rather than the paper hierarchy’s binary setup match.",
    links:[["Local pilot results","#pilot"],["Compare rankings in the queue","#queue"]]
  },
  {
    id:"mimac",title:"FIFO with batch threshold",author:"Hildebrandt et al. 2014",model:"MIMAC FAB6",fit:"secondary",
    rule:"Avoid setups, apply FIFO, break ties by earliest release. The leading job selects a batch family. Fill with compatible jobs subject to a minimum fraction.",
    results:"Mean cycle time over three loading settings and several batching settings. Each run covers 18 months and the first 6 are discarded. Each rule is averaged over 30 replications.",
    access:"Jasima simulator core available. Exact experiment configuration unverified. No training needed for the handcrafted rules.",
    reason:"Can isolate the effect of minimum batch size. The rule sequences the queue first. The first lot sets the batch family, compatible lots fill the batch, and the minimum batch size applies last. FIFO is one of eight benchmark rules in the paper. The others are ERD, EDD, ODD, MOD, SPT, CR and IFD.",
    links:[["§§4.1–4.2, Table 4","10.1109/WSC.2014.7020102"],["Jasima core","https://github.com/jasima-simulator/jasima-simcore"]]
  },
  {
    id:"mini",title:"Shortest remaining time",author:"Stöckermann et al. 2025",model:"MiniFab",fit:"excluded",
    rule:"Prefer the lot with the least processing time left across its route.",
    results:"Highest wafer output and lowest tardiness among the five rules tested in MiniFab.",
    access:"Rule reproducible from route times. Exact simulation code unverified.",
    reason:"The five-tool model rewards a different decision. The same key inside the SMT2020 hierarchy had much higher tardiness than CR.",
    links:[["§4.1, Tables 4–5",scalePaper]]
  },
  {
    id:"litho",title:"FIFO or earliest due date",author:"Stöckermann et al. 2026",model:"Industrial lithography",scope:"area",fit:"excluded",
    rule:"Change only lithography sequencing. Compare arrival order and earliest due date with machine-specific expert rules.",
    results:"FIFO improved global output and earliest due date improved tardiness. Local throughput fell with both rules. Six loading scenarios of 7 days, 10 seeds each.",
    access:"Simple keys are reproducible. We could not verify public access to the industrial fab data or reconstruct the expert policy.",
    reason:"Improving one local measure need not improve the fab. This experiment leaves all other work centres under expert control.",
    links:[["§V-A, Figures 2–3","10.1109/TSM.2026.3678175"]]
  },
  {
    id:"rl",title:"PPO and CMA-ES policies",author:"Stöckermann et al. 2025",model:"SMT2020",fit:"excluded",study:"ST0525",
    rule:"PPO samples from learned lot scores on non-batching tools. The evolution-strategy policy selects the highest score and scores compatible batch members.",
    results:"Wafer output and tardiness. Scope varies from lithography to all-tool experiments.",
    access:"Replaying a learned policy requires trained weights and compatible input features.",
    reason:"We exclude policies that would require training solely to obtain a comparator. The paper’s fixed rules can be implemented directly.",
    links:[["§§3.2, 4.2–4.5, Figures 5, 7, 12",scalePaper]]
  },
  {
    id:"tassel",title:"Frozen neural dispatcher",author:"Tassel et al. 2023",model:"SMT2020 HVLM",fit:"secondary",study:"ST0329",
    rule:"The public neural runner ranks active CQT, priority and learned score, then searches for a compatible tool.",
    results:"Six-month HVLM comparisons (100 seeds) include on-time rates, cycle time by priority and cost. The learned policy reached a lower mean cost (33,171) than FIFO (38,013.67) or CR (39,813.37).",
    access:"Public HVLM weights and initial state. No retraining required in the original environment. Local replay is unverified.",
    reason:"The public runner starts from lots, whereas ours picks per tool. Using the published weights first requires adapting inputs and tool selection, and verifying maintenance and batch logic before attributing any difference to learning.",
    links:[["Table 1(a)",tasselPaper],["Weights and runner",weights]]
  },
  {
    id:"gu",title:"Adaptive neural ranking",author:"Gu et al. 2026",model:"SMT2020 · varied mix and demand",fit:"excluded",study:"ST0873",
    rule:"Lens dedication → lot priority → learned policy (OBPPO). The authors also adapt fixed rules and two other learned policies to this hierarchy.",
    results:"On-time delivery counts and rates under changing demand.",
    access:"Data on request. No matching frozen policy verified.",
    reason:"Lens dedication takes precedence over urgency. Replacing the whole policy would change the handling of equipment constraints as well as the final ranking.",
    links:[["§§4–5, Tables 2–5","10.1016/j.cie.2025.111666"]]
  },
  {
    id:"gp",title:"Genetic programming",author:"Kovács et al. 2023",model:"PySCFabSim LVHM",fit:"excluded",study:"ST0817",
    rule:"Evolve separate hierarchies by tool group. The handcrafted comparator uses coupled lots → priority → minimum setup → CR (§5). §3.3 of the paper lists setup time before priority.",
    results:"Completed and late lots and mean cycle time. Figure 4 illustrates two group-specific rules.",
    access:"Public simulator repository documents FIFO and CR. We have not found the full evolved policy.",
    reason:"A close methodological comparison for evolved programs, but the rules were optimized for a different product mix. Two examples cannot reproduce a whole-fab policy.",
    links:[["§5, Table 1 and Figure 4","10.1145/3583131.3590402"],["Simulator","https://github.com/prosysscience/PySCFabSim-release"]]
  },
  {
    id:"keps",title:"LLM program evolution",author:"Na & Kim 2026 · preprint",model:"SMT2020-based testbed",scope:"unknown",fit:"secondary",study:"ST0640",
    rule:"KEPS combines setup change and congestion, then processing time and urgency. SeEvo uses a weighted score.",
    results:"Throughput and relative gap over 100 held-out scenarios using a 30-day horizon.",
    access:"Figure 3 reports throughput and gap. Figure 4 prints example programs. Which tools the rules control is not verified. Code and data on request.",
    reason:"Closest to the program search question. First verify score direction, available queue features and simulator behavior. Throughput alone can conceal late or unfinished lots.",
    links:[["§5.3.3, Figures 3–4","10.2139/ssrn.7634818"]]
  },
  {
    id:"cp",title:"Genetic algorithm and CP",author:"Sun et al. 2026",model:"Photolithography",scope:"area",fit:"excluded",
    rule:"Schedule fixed jobs with reticles and pods using a GPU-accelerated or CPU genetic algorithm, or IBM CP Optimizer with a 3,600-second limit.",
    results:"Efficiency, squared tardiness, weighted objective and run time. Each genetic-algorithm variant runs 10 times per instance and objective. The constraint solver runs once with the time limit. A time-limited incumbent has no implied proof of optimality.",
    access:"Public code and ten instances are available on GitHub (CP Optimizer, CPU GA and GPU GA).",
    reason:"These solve fixed local instances. Our dispatcher repeatedly chooses among newly eligible lots across the fab without future event information.",
    links:[["§III, Tables III–VI","10.1109/CEC69861.2026.11727419"],["Code and instances","https://github.com/Sxxxxy/lithographyscheduling-GPU"]]
  }
];

const fitNames = {primary:"Our proposal", secondary:"Secondary", excluded:"Excluded"};
// Scope is stated per entry: "fab" unless the entry says "area" or "unknown". Unknown is never counted as whole fab.
const scopeNames = {fab:"whole fab", area:"area", unknown:"scope not verified"};
const cards = sources.map(item => {
  const card = document.createElement("details");
  card.id = item.id;
  if (item.study) card.dataset.study = item.study;
  const summary = document.createElement("summary");
  const more = document.createElement("div");
  more.className = "more";
  function append(parent, tag, text) {
    const child = document.createElement(tag);
    child.textContent = text;
    parent.append(child);
    return child;
  }
  append(summary, "strong", item.title);
  append(summary, "span", item.author);
  append(summary, "span", item.model + " · " + scopeNames[item.scope || "fab"]);
  append(summary, "span", fitNames[item.fit]).className = "tag " + item.fit + "-fit";
  for (const [label, value] of [["How it works",item.rule],["Why it matters for HVLM",item.reason],["Evidence",item.results],["Reproducibility",item.access]]) {
    const part = document.createElement("div");
    append(part, "h3", label);
    append(part, "p", value);
    more.append(part);
  }
  const links = document.createElement("div");
  for (const [label, ref] of item.links) {
    append(links, "a", label).href = ref.startsWith("10.") ? "https://doi.org/" + ref : ref;
  }
  if (item.study) append(links, "a", "View Atlas study ↗").href = "../index.html?study=" + item.study + "#papers";
  if (links.childElementCount) more.append(links);
  card.append(summary, more);
  byId("cases").append(card);
  return card;
});
function filter() {
  const fit = byId("fit").value;
  const scope = byId("scope").value;
  const atlasOnly = byId("atlas-only").checked;
  let visible = 0;
  const studies = new Set();
  sources.forEach((item, index) => {
    const show = (fit === "all" || fit === item.fit)
      && (scope === "all" || scope === (item.scope || "fab"))
      && (!atlasOnly || item.study);
    cards[index].hidden = !show;
    if (show) {
      visible++;
      if (item.study) studies.add(item.study);
    }
  });
  byId("empty").hidden = visible !== 0;
  byId("count").textContent = visible + " of " + sources.length + " candidates"
    + (atlasOnly ? " · " + studies.size + (studies.size === 1 ? " study" : " studies") : "");
}
for (const id of ["fit","scope","atlas-only"]) byId(id).addEventListener("change", filter);
byId("reset").addEventListener("click", () => {
  byId("fit").value = byId("scope").value = "all";
  byId("atlas-only").checked = false;
  filter();
});
filter();
