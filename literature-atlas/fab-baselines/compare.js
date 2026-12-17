"use strict";
(() => {
  const el = id => document.getElementById(id);
  const papers = [el("paperA"), el("paperB")];
  const unknown = "Unknown";
  const whole = "Whole fab";
  const base = ["Active CQT", "Lot priority", "Setup match"];
  const refs = Object.fromEntries(sources.map(source => [source.id, source]));
  // One record per experiment or policy. A publication can cover several models.
  function record(label, ref, bench, mix, scope, engine, time, warm, runs, layers, measures, note, location, doi) {
    const source = refs[ref];
    return {label, bench, mix, scope, engine, time, warm, runs, layers, measures, note, location,
      doi: doi || source?.links[0][1], study:source?.study};
  }
  const studies = {
    stock:record("Stöckermann 2025 · Table 5","fifo","SMT2020",unknown,whole,"D-SIMCON",unknown,unknown,unknown,
      [...base,"Five tie-breaks"],"Completed wafers, tardiness","FIFO led on normalized wafer output (100 vs 98.3 for CR). CR minimized tardiness (2.4 vs 3.2 for FIFO). Both columns are indices with the largest value set to 100, not wafers or days. The authors chose CR. They attribute the hierarchy to the SMT2020 authors. A lot that misses a time constraint repeats the previous operation.","§4.1 · Table 5"),
    tassel:record("Tassel 2023 · HVLM","tassel","SMT2020","HVLM",whole,"PySCFabSim","6 months","3,635 lots in progress at the start · warm-up not stated","100 seeds",
      [...base,"FIFO or CR"],"On-time share, cycle time, cost","FIFO was the HVLM convention. Both rules were tested as the original four-stage SMT2020 heuristics. Mean cost was 38,013.67 for FIFO and 39,813.37 for CR. Regular lots took 72.57 vs 70.80 days. The stack summarises the paper. In the public code the FIFO runner sorts lots by CQT, priority, arrival and due date, then searches for a compatible tool; where it checks minimum runs depends on tool selection. The paper cites the open-source simulator of Kovács et al. (2022). Its public name is PySCFabSim.","Background · Table 1(a) · public code"),
    lvhm:record("Tassel 2023 · LVHM","tassel","SMT2020","LVHM",whole,"PySCFabSim","6 months","2,700 lots in progress at the start · warm-up not stated","100 seeds",
      [...base,"CR or FIFO"],"On-time share, cycle time, cost","CR was the LVHM convention. Both final keys were evaluated on this mix, as the original four-stage SMT2020 heuristics.","Background · Table 1(b)"),
    engineering:record("Kopp 2020 · Engineering lots","kopp","SMT2020","Datasets 3 and 4",whole,"AutoSched AP 11.3.0","2 years","1 year","20 replications",
      ["Lot priority","FIFO or CR"],"Completed lots, cycle time, on-time share","BASE considers engineering and production lots together. FIFO breaks ties for dataset 3 and CR for dataset 4. The specification for datasets 1 and 2 is a separate entry.","§V · BASE"),
    kopp:record("Kopp 2020 · Specification","kopp","SMT2020","HVLM or LVHM",whole,"AutoSched AP","Not applicable","Not applicable","Not applicable",
      ["Lot priority","Least setup time","FIFO or CR"],"Specification only","FIFO for HVLM and CR for LVHM. CQT limits in §3.13 require separate configuration. The engineering case study on datasets 3 and 4 used a different design. The specification defines MINRUN in §3.4 and applies it to implant tool groups in §3.11.","Kopp et al. 2020, article"),
    qt:record("Kopp 2020 · CQT","kopp","SMT2020","Dataset 2 · LVHM",whole,"AutoSched AP 11.3.0","2 years","1 year for cycle time and on-time share. Initial WIP matched to load.","10 replications",
      ["Lot priority","Least setup time","QTCR or slack","CR"],"Throughput, CQT misses, their duration and earliness, cycle time, on-time share","The deadline criterion follows setup. A separate rule can limit entry into CQT segments. Section 4.4 also reports preliminary HVLM results with FIFO. We have not found the authors’ code; formulas and entry rules need checking before replay.","WSC · §§3–4","10.1109/WSC48552.2020.9383889"),
    pilot:record("Local pilot · Setup first",null,"SMT2020","HVLM",whole,"PySCFabSim (37b9651)","50 days","None · 2,244 initial WIP lots","5 paired seeds (20–24)",
      ["Minimum run","Active CQT","Least setup time","Lot priority","FIFO + due date, or CR"],"Wafers/day, finished lots, run flow factor, CQT count","Native order (matching PySCFabSim 05a7c29). The stack lists the ranking keys for one lot on one tool. Minimum run is a preference in that ranking. After the ranking the dispatcher prefers full batches, can move to a sibling tool that has the setup, and can refuse a lot that breaks a minimum run up to five times. A setup match can outrank a hot lot. No rework after CQT misses.","Local pilot · Table 2 · setup first"),
    priority:record("Local pilot · Priority first",null,"SMT2020","HVLM",whole,"PySCFabSim (37b9651)","50 days","None · 2,244 initial WIP lots","5 paired seeds (20–24)",
      ["Minimum run","Active CQT","Lot priority","Least setup time","FIFO + due date, or CR"],"Wafers/day, finished lots, run flow factor, CQT count","Only priority and setup swapped. Every other key and check is as in the setup-first entry. Unlike a binary setup match, the pilot ranked changes by duration. No CQT rework.","Local pilot · Table 2 · priority first"),
    neural:record("Tassel 2023 · Neural","tassel","SMT2020","HVLM",whole,"PySCFabSim","6 months","3,635 lots in progress at the start · warm-up not stated","100 seeds",
      ["Active CQT","Lot priority","Neural score","Tool selection"],"On-time share, cycle time, cost","This is the learning environment, not the four-stage heuristics. Mean cost was 33,171 (lower than FIFO or CR). The frozen runner selects a lot before a tool; using the published weights in a per-tool runner requires adapting inputs and tool selection.","Table 1(a) · neural runner"),
    gu:record("Gu 2026 · Adaptive RL","gu","SMT2020","10 products · mix and demand varied",whole,unknown,"6 months (180 days)","Unknown","10 seeds per experiment",
      ["Lens dedication","Lot priority","Learned policy"],"On-time delivery count and rate","Learned policy is OBPPO. 1,265 machines in 106 groups. Two experiments vary production conditions. The extension adds 60 days. Data on request.","§§4–5 · Tables 2–5"),
    gp:record("Kovács 2023 · Genetic programming","gp","SMT2020","LVHM",whole,"PySCFabSim","2 years","Common initial state, warm-up unknown","10 test runs",
      ["Group policy"],"Completed and delayed lots, cycle time","Each tool group has its own evolved hierarchy. Two examples in Fig. 4 cannot reconstruct the full evolved policy, which we have not found. The repository documents FIFO and CR; the handcrafted baseline of §5 uses one hierarchy for all tools.","§5 · Fig. 4"),
    keps:record("Na & Kim 2026 · Preprint","keps","SMT2020-based testbed",unknown,unknown,unknown,"30 days",unknown,"100 held-out scenarios",
      ["Evolved score"],"Lot throughput, relative gap","KEPS and SeEvo evolve rules with language models. Twenty training scenarios are separate from evaluation. Which tools the rules control is not verified. Code and data on request.","§§5.2.2, 5.3.3 · Fig. 3 (results) · Fig. 4 (programs)"),
    mimac:record("Hildebrandt 2014 · FAB6","mimac","MIMAC FAB6",unknown,whole,"Jasima","18 months","First 6 months discarded","30 replications per rule",
      ["Setup match","FIFO","Earlier release"],"Cycle time","FIFO is one of eight benchmark rules. The rule sequences the queue first. The first lot sets the batch family, compatible lots fill the batch, then a minimum batch size applies. Earlier release resolves FIFO ties.","§4 · Table 4"),
    mini:record("Stöckermann 2025 · MiniFab","mini","MiniFab",unknown,whole,"D-SIMCON",unknown,unknown,unknown,
      ["Shortest remaining"],"Completed wafers, tardiness","Shortest remaining processing time led on MiniFab but produced less output than FIFO on SMT2020.","Tables 4–5"),
    rl:record("Stöckermann 2025 · Learning","rl","SMT2020",unknown,"Lithography or all tools","D-SIMCON","50 days in training · tests of 50 and 180 days for CMA-ES on all tools",unknown,unknown,
      ["PPO or CMA-ES"],"Completed wafers, tardiness","PPO samples lots. CMA-ES optimizes scores for lots and batches. Compatible trained parameters remain unverified.","§§4.2–4.5 · Fig. 12"),
    litho:record("Stöckermann 2026 · Lithography","litho","Industrial fab",unknown,"Lithography","D-SIMCON","7 days per scenario",unknown,"6 loading scenarios · 10 seeds each",
      ["FIFO or EDD"],"Local and fab throughput, tardiness","FIFO and EDD are simple comparators, applied in lithography only. The reference is the fab’s own expert rules. They are hierarchical and vary by machine, and the paper gives no order for them. They still control the rest of the fab. We could not verify public access to the industrial fab data.","Figs. 2–3"),
    cp:record("Sun 2026 · Photolithography","cp","Photolithography",unknown,"One area","Offline optimization","Fixed job list","Not applicable","10 runs per GA variant, instance and objective · CP: one solve, 3,600 s limit",
      ["Offline solve"],"Efficiency, squared tardiness, weighted objective, run time","A GPU- or CPU-based genetic algorithm or constraint solver schedules fixed jobs. Public code and ten instances exist, but there is no online ranking for new arrivals.","Tables III–VI")
  };
  // A source that is not the linked article is named in plain text before the link.
  studies.kopp.cite="SMT2020 Data Specification, Release 1.0 (03/2020), §§3.4, 3.11, 3.13. This document ships with the testbed. It is not the article.";
  // Simulated days per run: [label, days, days of warm-up at the start]. A string says why there is no bar. No entry: not verified.
  const spans={
    tassel:[["One run",182.5]],lvhm:[["One run",182.5]],neural:[["One run",182.5]],
    engineering:[["One run",730,365]],qt:[["One run",730,365]],
    pilot:[["One run",50]],priority:[["One run",50]],
    gu:[["Each experiment",180],["With the extension",240]],
    gp:[["One test run",730]],keps:[["One scenario",30]],
    mimac:[["One run",547.5,182.5]],
    rl:[["Training",50],["Test",50],["Test",180]],
    litho:[["One loading scenario",7]],
    kopp:"Not applicable. The specification describes rules, not a run.",
    cp:"Not applicable. A fixed job list is solved offline."
  };
  // What a stack leaves out, shown under the stack when the study is selected.
  const pilotStack="the stack lists the ranking keys for one lot on one tool. Batch formation, the move to a sibling tool and the minimum-run refusal act after the ranking. They are not layers.";
  const tasselStack="the stack summarises the paper. The public FIFO runner sorts lots by CQT, priority, arrival and due date, then searches for a tool; where it checks minimum runs depends on tool selection.";
  const stackNotes={pilot:pilotStack,priority:pilotStack,tassel:tasselStack,lvhm:tasselStack};
  const glossary = {
    "Active CQT":"Serve lots with an active critical queue time first. This flag alone cannot tell which window expires first. In Stöckermann et al. a lot that misses the window repeats the previous operation.",
    "Lot priority":"Prefer higher priority lots. In the hierarchy of Stöckermann et al. and Tassel et al. the order is super-hot, hot, then regular.",
    "Setup match":"Prefer a lot compatible with the current setup. This binary test does not rank changes by duration. Tassel et al. list setup avoidance as the third stage of the SMT2020 heuristics. Their learning environment ranks lots first and applies setup when it assigns a lot to a tool: one with the setup, otherwise the lowest setup time.",
    "Least setup time":"Prefer the shortest setup. Two changes can have different durations even when neither matches.",
    "Five tie-breaks":"Table 5 compares FIFO, CR, earliest due date, shortest remaining processing time and shortest operation. Each is a separate alternative.",
    "FIFO or CR":"FIFO picks the earliest queue arrival. CR picks the smallest ratio of time to the due date to the time needed to complete the lot. Tassel et al. and Kopp et al. write processing time. Stöckermann et al. write “expected time to complete a lot”. These are alternatives.",
    "FIFO + due date, or CR":"FIFO picks the earliest queue arrival. In the pilot code two lots with the same arrival go by the earlier due date. CR picks the smallest critical ratio. These are alternatives.",
    "CR or FIFO":"The LVHM convention uses critical ratio. Tassel also evaluated FIFO on this mix.",
    "QTCR or slack":"Rank lots by the local queue deadline before the delivery deadline. Kopp et al. define two different rules. QTCR divides the time to the CQT deadline by the processing time left in the segment. QTS takes the smallest slack to start the next step. They are not interchangeable. “Follow the lots” uses a simplified QTS: time to the deadline at the exit step only.",
    "CR":"Choose the smallest critical ratio. A delivery deadline can differ from a local queue deadline.",
    "Minimum run":"In the local pilot this is a preference: lots that keep the setup of an open run rank first. The same code has two later steps that are not ranking keys. It can move the choice to a sibling tool that already has the setup (tool selection). It can refuse a lot that would break the run, up to five times (admissibility check). The SMT2020 specification defines MINRUN in §3.4 and requires a minimum number of lots after a setup change on the implant tool groups (§3.11).",
    "Neural score":"A trained network ranks the remaining lots.",
    "Tool selection":"After choosing a lot, find a compatible tool. This is a separate step, not a tie-break.",
    "Lens dedication":"Certain lithography steps must reuse the tool that processed the earlier step.",
    "Learned policy":"Use a trained policy (OBPPO) after lens dedication and priority.",
    "Group policy":"Genetic programming produces a different decision rule per tool group.",
    "Evolved score":"Compare evolved programs. The exact feature scaling and sort order need verification.",
    "FIFO":"Choose the lot that reached the queue first.",
    "Earlier release":"If queue arrival times tie, prefer the earlier fab release.",
    "Shortest remaining":"Prefer the least processing time left across the remaining route.",
    "PPO or CMA-ES":"Two learning methods were compared in separate experiments.",
    "FIFO or EDD":"Two simple comparators in one area: queue arrival order or earliest due date. Neither is the fab’s own rule.",
    "Offline solve":"Optimize a fixed job list in one solve. There is no published sequence of dispatch criteria here."
  };
  const axes = [["bench","Model"],["mix","Product mix"],["scope","Scope"],["engine","Environment"],["time","Horizon"],["warm","Warm-up / WIP"],["runs","Evaluation"],["layers","Decision order"],["measures","Outcomes"],["note","Evidence and limits"],["location","Source"]];
  const chosen = () => papers.map(p => studies[p.value]);
  const link = (s,id) => (s.cite ? '<span class="cite">'+s.cite+'</span> ' : '') +
    '<a href="'+(s.doi ? 'https://doi.org/'+s.doi : '#pilot')+'"'+(s.doi ? '' : ' data-order="'+(id==="pilot"?"setup":"priority")+'"')+'>'+s.location+' ↗</a>' +
    (s.study ? '<a href="../index.html?study='+s.study+'#papers">Atlas ↗</a>' : '');
  function settings(){
    const pair = chosen();
    const rows = axes.map(([k,label])=>{
      const values = pair.map((s,i)=> k==="layers" ? s.layers.join(" → ") : k==="location" ? link(s,papers[i].value) : s[k]);
      const same = values[0]===values[1] && !/unknown/i.test(values[0]) && k!=="location";
      return '<tr class="'+(same?'same':'')+'" '+(same && el("differences").checked?'hidden':'')+'><th scope="row">'+label+'</th>'+
        values.map(v=>'<td class="'+(v===unknown?'unknown':'')+'">'+v+'</td>').join('')+'</tr>';
    });
    el("settings").innerHTML='<thead><tr><th>Setting</th><th>A · '+pair[0].label+'</th><th>B · '+pair[1].label+'</th></tr></thead><tbody>'+rows.join('')+'</tbody>';
  }
  // Orthographic projection of stacked rectangular dies. Draw only the two
  // camera-facing side walls, then the patterned top face of each die.
  const scene=el("scene");
  let angle=32, selected="", drag=null;
  // The tie-break each lane of “Follow the lots” animates, sent by flow.js.
  let picked=[null,null];
  document.addEventListener("lotflow:rules",e=>{picked=e.detail;draw()});
  function die(y, hue){
    const phi=angle*Math.PI/180, c=Math.cos(phi), s=Math.sin(phi);
    const project=(x,z,h=0)=>[119+x*c-z*s,y+.285*(x*s+z*c)+h].map(n=>n.toFixed(2)).join(",");
    const poly=(points,l)=>'<polygon points="'+points.join(' ')+'" fill="hsl('+hue+',65%,'+l+'%)" stroke="hsl('+hue+',48%,36%)" stroke-width=".8"/>';
    const x=s>=0?70:-70, z=c>=0?58:-58;
    const a=project(-x,-z),b=project(x,-z),d=project(-x,z),f=project(x,z);
    let shape=poly([b,f,project(x,z,10),project(x,-z,10)],39+6*Math.abs(s))+
      poly([d,f,project(x,z,10),project(-x,z,10)],49+5*Math.abs(c))+poly([a,b,f,d],73);
    let lines="";
    for(let i=-60;i<=60;i+=12) lines+="M"+project(i,-54)+"L"+project(i,54);
    for(let i=-48;i<=48;i+=12) lines+="M"+project(-66,i)+"L"+project(66,i);
    shape+='<path d="'+lines+'" stroke="white" opacity=".56" stroke-width=".85"/>';
    shape+=poly([project(-24,-24),project(24,-24),project(24,24),project(-24,24)],35);
    return shape;
  }
  function draw(){
    const pair=chosen(), length=Math.max(...pair.map(p=>p.layers.length));
    const gap=Math.min(83,325/length), height=gap*length+36;
    scene.innerHTML=pair.map((study,col)=>{
      const other=pair[1-col].layers;
      const shapes=study.layers.map((name,i)=>{
        const y=gap*(i+.5)+20, same=other[i]===name, hue=same?225:col?166:28;
        const x=225;
        const shown=picked[col]&&picked[col].layer===name?picked[col].name:"";
        return '<g data-rank="'+i+'" data-col="'+col+'" role="button" tabindex="0" aria-label="'+(col?'B':'A')+', step '+(i+1)+' of '+study.layers.length+', '+name+(shown?', lot view uses '+shown:'')+'" aria-pressed="'+(selected===name)+'">'+
          '<rect class="target" x="9" y="'+(y-gap/2+3)+'" width="460" height="'+(gap-2)+'" fill="transparent" rx="8"/>'+
          '<g pointer-events="none">'+die(y,hue)+'</g>'+
          '<rect x="'+x+'" y="'+(y-12)+'" width="27" height="25" rx="5" fill="hsl('+hue+',65%,88%)"/>'+
          '<text class="num" x="'+(x+9)+'" y="'+(y+5)+'">'+(i+1)+'</text>'+
          '<text x="'+(x+38)+'" y="'+(y+6)+'">'+name+'</text>'+
          (shown?'<text class="pickNote" data-pick="'+picked[col].key+'" x="'+(x+38)+'" y="'+(y+23)+'">Lot view: '+shown+'</text>':'')+'</g>';
      });
      return '<svg viewBox="0 0 480 '+height+'" role="group" aria-label="'+study.label+'"><text class="num" x="14" y="18">'+(col?'B':'A')+'</text><g>'+shapes.join("")+'</g></svg>';
    }).join("");
  }
  function inspect(name){
    selected=name;
    const pair=chosen();
    const ranks=pair.map((p,i)=>{
      const n=p.layers.indexOf(name);
      return (i?'B':'A')+' · '+(n<0?'no separate layer':'step '+(n+1)+' of '+p.layers.length);
    });
    el("explain").innerHTML='<strong>'+name+' &nbsp; / &nbsp; '+ranks.join(' &nbsp; / &nbsp; ')+'</strong><p>'+glossary[name]+'</p>';
    for(const g of scene.querySelectorAll("[data-rank]")){
      g.setAttribute("aria-pressed",String(pair[g.dataset.col].layers[g.dataset.rank]===name));
    }
  }
  function refresh(){
    selected="";
    const [a,b]=chosen();
    const i=Array.from({length:Math.max(a.layers.length,b.layers.length)},(_,i)=>i).find(i=>a.layers[i]!==b.layers[i]);
    const summary=i===undefined?'Same decision order':'First difference at step '+(i+1)+' · '+(a.layers[i]||'No further criterion')+' / '+(b.layers[i]||'No further criterion');
    const notes=[...new Set(papers.map(p=>stackNotes[p.value]).filter(Boolean))].map(note=>
      '<p class="stackNote">'+papers.map((p,i)=>stackNotes[p.value]===note?(i?'B':'A'):'').filter(Boolean).join(' and ')+' · '+note[0].toUpperCase()+note.slice(1)+'</p>').join('');
    el("explain").innerHTML='<strong>'+summary+'</strong><p>Blue marks identical criteria at the same step. Orange and teal mark differences. Each layer represents a decision step. Select one to see its meaning.</p>'+notes;
    // Keep the lot-view state (ra, rb, lots, seed) that flow.js writes to the link.
    const q=new URLSearchParams(location.search);
    q.set("a",papers[0].value);q.set("b",papers[1].value);
    if(el("timeline").hidden)q.delete("view");else q.set("view","duration");
    for(const btn of document.querySelectorAll("[data-pair]")) btn.setAttribute("aria-pressed",String(btn.dataset.pair===papers.map(x=>x.value).join(',')));
    if(location.protocol!=="file:") {
      try {history.replaceState(null,"","?"+q+location.hash)} catch { /* Safari may throttle history writes. */ }
    }
    draw();settings();duration();
  }
  function duration(){
    if(el("timeline").hidden)return;
    const pair=chosen(), rows=papers.map(p=>spans[p.value]);
    const max=Math.max(1,...rows.flatMap(r=>Array.isArray(r)?r.map(x=>x[1]):[]));
    const days=n=>(Number.isInteger(n)?n:n.toFixed(1))+" days";
    el("timeline").innerHTML=pair.map((p,i)=>{
      const r=rows[i];
      const bars=Array.isArray(r)?r.map(([label,d,warm])=>'<div class="span" data-days="'+d+'"'+(warm?' data-warm="'+warm+'"':'')+'><small>'+label+' · '+days(d)+(warm?' · first '+days(warm)+' are warm-up':'')+'</small>'+
        '<div class="rail"><div class="durationBar" style="width:'+100*d/max+'%">'+(warm?'<span style="width:'+100*warm/d+'%"></span>':'')+'</div></div></div>').join('')
        :'<div class="noScale" data-state="'+(r?'na':'unknown')+'">'+(r||'No verified duration for this setting')+'</div>';
      return '<div><strong>'+(i?'B':'A')+' · '+p.label+'</strong><p>'+p.time+' · '+p.runs+'</p>'+bars+'<small>Warm-up / WIP · '+p.warm+'</small></div>';
    }).join('');
    const message=rows.every(Array.isArray)?'Bar lengths compare simulated time. Six months is plotted as 182.5 days unless the paper gives days. A striped segment shows the warm-up inside that horizon. Several bars mean several horizons in one study.':'A duration comparison requires a verified horizon on both sides. Unknown values are left unplotted. Not applicable means the entry has no simulated run.';
    el("explain").innerHTML='<strong>Time covered by one run</strong><p>'+message+' Seeds, replications and scenarios are reported separately. <button id="durationExample">Compare Kopp and Tassel</button></p>';
    el("durationExample").onclick=()=>{papers[0].value="qt";papers[1].value="tassel";refresh()};
  }
  function toggleTime(time){
    el("timeline").hidden=!time;
    scene.hidden=time;
    el("timeView").setAttribute("aria-pressed",String(time));
    el("ruleView").setAttribute("aria-pressed",String(!time));
    refresh();
  }
  el("ruleView").onclick=()=>toggleTime(false);
  el("timeView").onclick=()=>toggleTime(true);
  const params=new URLSearchParams(location.search);
  papers.forEach((select,index)=>{
    for(const [key,study] of Object.entries(studies)) select.add(new Option(study.label,key));
    const requested=params.get(index?"b":"a");
    select.value=Object.hasOwn(studies,requested)?requested:index?"tassel":"stock";
    select.onchange=refresh;
  });
  document.querySelectorAll("[data-pair]").forEach(b=>b.onclick=()=>{
    [papers[0].value,papers[1].value]=b.dataset.pair.split(",");refresh();
  });
  el("swap").onclick=()=>{[papers[0].value,papers[1].value]=[papers[1].value,papers[0].value];refresh()};
  el("differences").onchange=settings;
  // A pilot source link opens the table for its own ranking order.
  el("settings").addEventListener("click",e=>{
    const a=e.target.closest("a[data-order]");
    if(a){el("pilotOrder").value=a.dataset.order;pilot()}
  });
  function selectLayer(g){if(g)inspect(chosen()[g.dataset.col].layers[g.dataset.rank])}
  scene.onkeydown=e=>{
    if(e.key==="Enter"||e.key===" "){e.preventDefault();selectLayer(e.target.closest("[data-rank]"))}
  };
  scene.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    drag={x:e.clientX,angle,g:e.target.closest("[data-rank]"),moved:false};
    scene.setPointerCapture(e.pointerId);
  };
  scene.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    const dx=e.clientX-drag.x;
    if(Math.abs(dx)>4)drag.moved=true;
    if(drag.moved){angle=((drag.angle+dx*.6+3780)%360)-180;draw()}
  };
  scene.onpointerup=e=>{
    if(!e.isPrimary)return;
    if(drag&&!drag.moved)selectLayer(drag.g);
    drag=null;
  };
  scene.onpointercancel=scene.onlostpointercapture=()=>{drag=null};
  scene.onclick=e=>{if(e.detail===0)selectLayer(e.target.closest("[data-rank]"))};
  // Both outputs have the same relative change in the pilot (25 wafers per lot).
  const results={
    priority:[["2,885.6","2,802.8"],["1,442.8","1,401.4","−2.87%"],["1.959","2.032","+3.74%"],["5,221.4","4,361.0","−16.48%"]],
    setup:[["2,901.8","2,794.0"],["1,450.9","1,397.0","−3.71%"],["1.950","2.033","+4.25%"],["5,005.6","4,498.8","−10.12%"]]
  };
  function pilot(){
    const order=el("pilotOrder").value;
    const labels=["Finished lots ↑","Wafers/day ↑","Run flow factor, including WIP ↓","CQT count ↓"];
    const rows=results[order].map(([f,c,d],i)=>'<tr><th scope="row">'+labels[i]+'</th><td>'+f+'</td><td>'+c+'</td><td>'+(d||results[order][1][2])+'</td></tr>');
    el("pilotStats").innerHTML='<table class="data"><thead><tr><th>Measure</th><th>FIFO</th><th>CR</th><th>CR vs FIFO</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>'+
      '<p class="caption">Arrows show the preferred direction. Changes use unrounded means. Run flow factor = (waiting + transport + processing time) ÷ total processing time across active and finished lots; it excludes setup. It is not the per-lot ratio in “Follow the lots”. CQT counts add missed windows and windows still open and overdue at day 50.</p>'+
      '<p class="caption">'+(order==="priority"?"CR reduced output and raised flow factor on every seed. Paired 95% intervals for CR minus FIFO were −60.4 to −22.4 wafers/day, +0.056 to +0.091 for run flow factor and −1,807 to +86 CQT events. The last interval includes zero. Swapping priority and setup showed no clear effect on the 50-day totals under either FIFO or CR.":"The native rule puts setup duration before priority. CR reduced output and raised run flow factor on every seed here too. Paired 95% intervals for CR minus FIFO were −89.8 to −18.0 wafers/day, +0.056 to +0.110 for run flow factor and −1,405 to +391 CQT events. The last interval includes zero. Swapping priority and setup showed no clear effect on the 50-day totals under either FIFO or CR.")+'</p>';
  }
  el("pilotOrder").onchange=pilot;
  toggleTime(params.get("view")==="duration");pilot();
})();
