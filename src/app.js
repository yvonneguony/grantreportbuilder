/* The screen: eight steps over one state object. */
(function () {
  "use strict";
  const C = self.Core, P = self.Plan, $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const STEPS = ["The grant", "Deadline", "What they need", "Your data", "Graphics", "Format", "Your report", "What's next"];
  // The opening guide: three phases, and who does the work in each step.
  const PHASES = [["Understand the grant", 0, 3], ["Bring your numbers", 3, 6], ["Finish and send", 6, 8]];
  const ABOUT = [
    ["Paste the letter or upload the file.", "You add it"],
    ["See the days left and a schedule that leaves time for approval.", "The app plans it"],
    ["Get a list of goals, questions and documents, with the words behind each one.", "Claude reads, you check"],
    ["Load your export, match it to each goal, and explain anything that fell short.", "You add it, the app does the math"],
    ["Pick how many charts to include, from none to high.", "You choose"],
    ["Choose a Word report, a pitch deck or both.", "You choose"],
    ["Read the draft, click any number to see its source, and see your match score.", "Claude drafts, you approve"],
    ["Set reminders, find missing data and look for other grants.", "The app and Claude suggest"],
  ];
  const STORE = "grant-report-builder";
  const THEME = { ink: "var(--ink)", soft: "var(--soft)", line: "var(--line)", fill: "light-dark(#0b7a68,#4dbfa5)", ref: "light-dark(#c3ceca,#45605a)" };

  let S, F, key = "", can = { ask: false, search: false }, busy = "", downloads = null, editing = "";

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const blank = {
    goals: () => ({ label: "", op: "unique", col: "", filterCol: "", filterVal: "", target: "", why: "" }),
    budget: () => ({ label: "", approved: "", spent: "", why: "" }),
    questions: () => ({ q: "", limit: 0, note: "" }),
    needs: () => ({ item: "", where: "", have: false }),
  };
  const drafts = () => ({ answers: [], slides: [], approved: [], deckOk: false, by: "", drafted: "", sel: "G1" });
  const emptyState = () => ({ v: 2, step: 0, guide: false, sample: false, letter: "", amount: "", due: "", reopens: "", submitHow: "", fileName: "", org: "", funder: "", grant: "",
    dateCol: "", from: "", to: "", dedupe: true, level: 1, groupCol: "", format: "report", ask: "", cause: "", area: "", size: "", found: null, analysis: null,
    goals: [], budget: [], questions: [], needs: [], data: { headers: [], rows: [] }, ...drafts() });
  const sampleState = () => ({ ...emptyState(), ...structuredClone(SAMPLE.report), data: C.parseCSV(SAMPLE_CSV), sample: true, guide: true,
    answers: [...SAMPLE.answers], slides: structuredClone(SAMPLE.slides), approved: SAMPLE.answers.map(() => false), by: "sample" });

  const promptState = () => ({ ...S, charts: P.chartsFor(S.level) });
  // Text that changes whenever the facts, notes or questions behind a draft change.
  const stamp = () => C.buildPrompt({ ...S, format: "report", charts: [] }, F) + S.ask;
  const compute = () => { F = C.buildFacts(S); };
  const say = (t, err) => { $("msg").textContent = t; $("msg").className = err ? "err" : ""; };
  const ready = m => m.total === 100 && S.approved.every(Boolean) && (!P.wants(S).deck || S.deckOk);
  const usesAI = () => can.ask || !Claude.inClaude;

  // Setup is kept in this browser so a long report can be finished later. Participant rows are not.
  function save() {
    try {
      if (S.sample) localStorage.removeItem(STORE);
      else localStorage.setItem(STORE, JSON.stringify({ ...S, data: { headers: S.data.headers, rows: [] } }));
      $("saved").textContent = S.sample ? "" : "Your setup is saved in this browser. The export isn't.";
    } catch { $("saved").textContent = ""; }
  }

  // ---------- Small pieces ----------

  const opts = (l, v) => l.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}" ${a === v ? "selected" : ""}>${esc(b)}</option>`; }).join("");
  const input = (path, label, v, extra = "") => `<label>${label}<input id="${path}" data-set="${path}" value="${esc(v)}" ${extra}></label>`;
  const select = (path, label, l, v) => `<label>${label}<select id="${path}" data-set="${path}">${opts(l, v)}</select></label>`;
  const area = (path, label, v, rows = 2) => `<label>${label}<textarea id="${path}" data-set="${path}" rows="${rows}">${esc(v)}</textarea></label>`;
  const title = (h, p) => `<h2>${h}</h2><p class="lead">${p}</p>`;
  const keyBox = () => Claude.inClaude ? (can.ask ? "" : `<p class="soft">Claude isn't available in this view, so the app will work without AI.</p>`)
    : `<label style="max-width:420px;margin-bottom:14px">Anthropic API key, needed for Claude<input type="password" id="apikey" autocomplete="off" value="${esc(key)}"></label><p class="soft" style="margin-bottom:14px">The key stays in this tab's memory, is sent only to Anthropic, and is gone when you close the tab.</p>`;
  const chartWidth = () => Math.max(260, Math.min(620, $("view").clientWidth - 4));
  function chart(name, w = chartWidth()) {
    const c = Charts.chart(name, S, F, w, THEME);
    return c ? `<div class="chart"><h4>${Charts.TITLES[name]}</h4>${c.svg}<p class="soft">${esc(c.note)}</p></div>` : "";
  }
  // Which charts follow which answer.
  function placed() {
    const out = {}, at = k => Math.max(0, S.questions.findIndex(q => C.kind(q.q) === k));
    P.chartsFor(S.level).forEach(n => { const i = at(n === "budget" ? "budget" : "result"); (out[i] = out[i] || []).push(n); });
    return out;
  }
  const rich = (text, notes) => C.segments(text, F, notes).map(x => x.type === "fact"
    ? `<button class="f" data-fact="${x.id}" aria-pressed="${S.sel === x.id}">${esc(x.text)}</button>`
    : x.type === "text" ? esc(x.text) : `<span class="${x.type}">${esc(x.text)}</span>`).join("");

  // ---------- The eight steps ----------

  const view = [
    // 1. The grant
    () => title("What is the grant?", "Paste the award letter or the funder's reporting instructions. The app reads them to fill in the next steps.") + `
      <div class="two"><div class="stackv">${area("letter", "Grant letter or guidelines", S.letter, 15)}
        <div class="row"><button id="pickDoc">Upload a PDF, Word or text file</button></div></div>
      <div class="stackv">${input("grant", "Grant or program", S.grant)}${input("funder", "Funder", S.funder)}${input("org", "Your organization", S.org)}${input("amount", "Award amount", S.amount)}
        <div class="row" style="margin-top:8px">${S.sample ? `<button class="go" data-new>Start with my own grant</button>` : `<button data-sample>See the sample</button><button data-new>Clear everything</button>`}</div></div></div>`,

    // 2. Deadline
    () => {
      const t = today(), ev = P.plan(S).filter(e => !e.later);
      return title("When is it due?", "The app works backward from the deadline so you have time for approvals.") + `
      <div class="two"><div class="stackv">${input("due", "Report due", S.due, 'type="date"')}
        <div class="grid">${input("from", "Grant period starts", S.from, 'type="date"')}${input("to", "Grant period ends", S.to, 'type="date"')}</div>
        ${input("reopens", "Applications reopen", S.reopens, 'type="date"')}${input("submitHow", "How to submit", S.submitHow, 'placeholder="Online form, email or mail"')}</div>
      <div><h3>Your schedule</h3>${ev.length ? `<ul class="list" style="margin-top:8px">${ev.map(e => `<li><b>${C.longDate(e.date)}</b> ${e.date < t ? `<span class="tag no">${e.key === "due" ? "Past due" : "Start now"}</span>` : ""}<br>${esc(e.title)}<br><span class="soft">${esc(e.sub)}</span></li>`).join("")}</ul>`
        : `<p style="margin-top:8px">Enter the due date, or go to What they need and let the app find it in the letter.</p>`}</div></div>`;
    },

    // 3. What they need
    () => {
      const a = S.analysis, ok = x => P.verified(x, S.letter);
      const row = (main, x) => `<li>${main} ${ok(x) ? `<span class="tag">Found in the letter</span>` : `<span class="tag no">Check this</span>`}${x.quote ? `<br><span class="soft">"${esc(x.quote)}"</span>` : ""}</li>`;
      const dates = a ? [["Report due", a.due], ["Period starts", a.from], ["Period ends", a.to], ["Applications reopen", a.reopens]].filter(d => d[1].date) : [];
      return title("What does the funder need?", "The app reads the letter and lists what you have to enter. Each item shows the words it came from, so you can check it.") + keyBox() + `
      <div class="row"><button class="go" data-read="claude" ${busy || !usesAI() ? "disabled" : ""}>${busy === "read" ? "Reading..." : "Analyze with Claude"}</button><button data-read="plain" ${busy ? "disabled" : ""}>Analyze without AI</button></div>
      ${!a ? "" : `<div class="two" style="margin-top:28px"><div>
        <h3>Goals to report</h3><ul class="list">${a.goals.map(g => row(`<b>${esc(g.target || "No number")}</b> ${esc(g.label)}`, g)).join("") || "<li>None found. Add them under Your data.</li>"}</ul>
        <h3 style="margin-top:26px">Dates</h3><ul class="list">${dates.map(([l, d]) => row(`${l}: <b>${C.longDate(d.date)}</b>`, d)).join("") || "<li>None found. Add them under Deadline.</li>"}</ul></div>
        <div><h3>Questions to answer</h3><ul class="list">${a.questions.map(q => row(esc(q.q) + (q.limit ? ` (${q.limit} words)` : ""), q)).join("") || "<li>None found. Add them under Your data.</li>"}</ul>
        <h3 style="margin-top:26px">Also required</h3><ul class="list">${a.needs.map(n => row(`${esc(n.item)}${n.where ? `<br><span class="soft">Where to find it: ${esc(n.where)}</span><br>` : ""}`, n)).join("") || "<li>Nothing else found.</li>"}</ul></div></div>
        ${a.unclear.length ? `<div class="block" style="margin-top:20px"><h3>Ask the funder</h3><ul class="list">${a.unclear.map(u => `<li>${esc(u)}</li>`).join("")}</ul></div>` : ""}
        <div class="row" style="margin-top:20px"><button class="go" id="useIt">${S.used === JSON.stringify(a) || a.by === "sample" ? "Details added. Go to your data" : "Use these details"}</button></div>`}
      <details style="margin-top:20px"><summary>What Claude sees in this step</summary><p>The letter as you pasted it, so take out anything private first.</p></details>`;
    },

    // 4. Your data
    () => {
      const H = S.data.headers, n = F.counts, cols = [["", "Choose a column"], ...H], loaded = S.data.rows.length > 0;
      const vals = h => { const i = H.indexOf(h); return i < 0 ? [] : [...new Set(S.data.rows.map(r => r.c[i]).filter(Boolean))].sort().slice(0, 200); };
      const checks = !loaded ? [] : [`${F.rowsUsed.toLocaleString("en-US")} of ${S.data.rows.length.toLocaleString("en-US")} rows are in this report.`,
        n.duplicates && `${n.duplicates} exact duplicate rows ${S.dedupe ? "were left out" : "are being counted"}.`,
        n.noDate && `${n.noDate} rows have no usable date and were left out.`, n.outside && `${n.outside} rows fall outside the grant period.`,
        n.dayFirst && "Dates were read as day first, such as 25/12/2026.", ...F.warnings].filter(Boolean);
      return title("Add your data", "Load one export with a row per record, then match it to each goal. In Salesforce, export the report as Details Only, in CSV format.") + `
      <div class="two"><div class="stackv"><div class="row"><button class="go" id="pick">${loaded ? "Load a different export" : "Load your export (CSV)"}</button></div>
        <p class="soft">${loaded ? esc(S.fileName) + ". " : S.fileName ? `Load ${esc(S.fileName)} again to continue. ` : ""}The file is read in your browser. Participant rows are never uploaded or sent to Claude.</p>
        ${H.length ? select("dateCol", "Date column", [["", "No date column"], ...H], S.dateCol) : ""}
        ${H.length ? `<label class="ok"><input type="checkbox" id="dedupe" data-set="dedupe" ${S.dedupe ? "checked" : ""}> Leave out exact duplicate rows</label>` : ""}
        ${checks.length ? `<ul class="list">${checks.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
      <div><h3>What to gather</h3><p class="soft" style="margin-top:4px">Check off each item the funder asked for as you get it.</p>
        ${S.needs.map((x, i) => `<div><label class="ok"><input type="checkbox" id="needs.${i}.have" data-set="needs.${i}.have" ${x.have ? "checked" : ""}> ${esc(x.item) || "New item"}</label>${x.where ? `<p class="soft" style="margin:0 0 8px 32px">${esc(x.where)}</p>` : ""}</div>`).join("") || `<p style="margin-top:10px">Nothing listed yet.</p>`}
        <form id="addNeed" class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="newNeed" aria-label="Add something to gather" placeholder="Add an item"><button>Add</button></form></div></div>

      <div class="block" style="margin-top:28px"><h2>Goals</h2><p>Choose how to measure each goal in your export.</p>
      ${S.goals.map((g, i) => { const r = F.goals[i], p = `goals.${i}.`; return `<div class="item"><div class="grid g">${input(p + "label", "Goal", g.label)}${input(p + "target", "Target", g.target, 'inputmode="decimal"')}
        ${select(p + "op", "Measure", [["unique", "Count different people or items"], ["rows", "Count rows"], ["sum", "Add up a column"], ["percent", "Percent of people or items"]], g.op)}
        ${g.op === "rows" ? "" : select(p + "col", "Column", cols, g.col)}${select(p + "filterCol", "Only rows where", [["", "All rows"], ...H], g.filterCol)}
        ${g.filterCol ? select(p + "filterVal", "Is", [["", "Choose a value"], ["*", "Anything (not blank)"], ...new Set([g.filterVal, ...vals(g.filterCol)].filter(v => v && v !== "*"))], g.filterVal) : ""}</div>
        ${r.met === false ? `<div class="${g.why ? "" : "why"}">${area(p + "why", `This came in at ${esc(F.facts[r.id].text)}, short of ${esc(F.facts[r.id + "_GOAL"].text)}. What happened?`, g.why)}</div>` : ""}
        <div class="row" style="margin-top:10px"><span>${r.error ? esc(r.error) : `Result: <b>${esc(F.facts[r.id].text)}</b>`}</span><button data-del="goals.${i}">Remove goal</button></div></div>`; }).join("")}
      <button data-add="goals">Add a goal</button></div>

      <div class="block"><h2>Budget</h2><p>Lines more than 10% off the budget need a reason.</p>
      ${S.budget.map((b, i) => { const p = `budget.${i}.`, r = F.budget.find(x => x.i === i); return `<div class="line">${input(p + "label", "Line", b.label)}${input(p + "approved", "Budgeted", b.approved, 'inputmode="decimal"')}${input(p + "spent", "Spent", b.spent, 'inputmode="decimal"')}<button data-del="budget.${i}" aria-label="Remove ${esc(b.label || "line")}">Remove</button></div>
        ${r && r.off ? `<div class="${b.why ? "" : "why"}" style="margin-top:8px">${area(p + "why", `${esc(F.facts[r.id + "_DIFF"].text)} ${r.diff > 0 ? "over" : "under"} budget. Why?`, b.why)}</div>` : ""}`; }).join("")}
      <button data-add="budget" style="margin-top:16px">Add a budget line</button></div>

      <div class="block"><h2>The funder's questions</h2><p>Add notes for anything the data can't show, such as plans or lessons learned.</p>
      ${S.questions.map((q, i) => { const p = `questions.${i}.`; return `<div class="item">${area(p + "q", "Question " + (i + 1), q.q)}<div class="grid" style="margin-top:12px">${input(p + "limit", "Word limit", q.limit || "", 'inputmode="numeric" placeholder="None"')}${area(p + "note", "Your notes", q.note)}</div><button data-del="questions.${i}">Remove question</button></div>`; }).join("")}
      <button data-add="questions">Add a question</button></div>`;
    },

    // 5. Graphics
    () => {
      const L = [["None", "Words only", []], ["Low", "Results compared with goals", [20]], ["Medium", "Adds budget and spending", [20, 32]], ["High", "Adds activity by month and who took part", [16, 26, 36, 44]]];
      const on = P.chartsFor(S.level), half = $("view").clientWidth > 620 ? Math.min(560, ($("view").clientWidth - 56) / 2) : chartWidth();
      return title("How many graphics?", "Charts are drawn from your data and go into the report and the deck.") + `
      <div class="cards">${L.map(([n, d, b], i) => `<label class="card"><input type="radio" name="level" id="level${i}" data-num="level" value="${i}" ${S.level === i ? "checked" : ""}>
        <div class="pic" aria-hidden="true"><u></u>${b.map(h => `<i style="height:${h}px"></i>`).join("")}</div><b>${n}</b><span>${d}</span></label>`).join("")}</div>
      ${S.level === 3 ? `<div style="max-width:320px;margin-top:20px">${select("groupCol", "Show who took part by", [["", "Choose a column"], ...S.data.headers], S.groupCol)}</div>` : ""}
      <div class="${half < chartWidth() || on.length > 1 ? "two" : ""}" style="margin-top:8px">${on.map(n => chart(n, half) || `<p class="chart">${Charts.TITLES[n]}: add ${n === "budget" ? "budget lines" : n === "groups" ? "a column to group by" : "your data"} to see this chart.</p>`).join("")}</div>`;
    },

    // 6. Format
    () => title("Report, pitch deck or both?", "The report answers the funder's questions. The deck tells the same story in slides and ends with what you are asking for.") + `
      <div class="cards">${[["report", "Report", "A Word document that answers each question"], ["deck", "Pitch deck", "PowerPoint slides for a renewal meeting"], ["both", "Both", "Same numbers in each"]].map(([v, n, d]) =>
        `<label class="card"><input type="radio" name="format" id="format-${v}" data-set="format" value="${v}" ${S.format === v ? "checked" : ""}><b style="margin-top:0">${n}</b><span>${d}</span></label>`).join("")}</div>
      ${P.wants(S).deck ? `<div style="max-width:640px;margin-top:24px">${area("ask", "What are you asking the funder for?", S.ask, 3)}</div>` : ""}`,

    // 7. Your report
    () => {
      const w = P.wants(S), notes = C.allNotes(S), m = P.score(S, F), has = (w.report && S.answers.length) || (w.deck && S.slides.length);
      const stale = S.drafted && S.drafted !== stamp(), put = placed();
      const side = chartWidth();
      const canSave = !Claude.inClaude || downloads;
      const answers = !w.report ? "" : S.answers.length ? S.questions.map((q, i) => {
        const a = S.answers[i] || "", n = C.wordCount(C.plainText(a, F));
        return `<article class="q"><h3>${esc(q.q || "Question " + (i + 1))}</h3>${editing === "a" + i
          ? `<label for="ans${i}" style="margin-top:10px">Codes in double braces are filled in from your data.<textarea id="ans${i}" data-ans="${i}" rows="9">${esc(a)}</textarea></label><div class="row" style="margin-top:10px"><button class="go" data-done>Done editing</button></div>`
          : `<div class="body">${rich(a, notes)}</div>${(put[i] || []).map(c => chart(c, side)).join("")}
            <div class="row"><button data-edit="a${i}">Edit</button><label class="ok"><input type="checkbox" id="ok${i}" data-ok="${i}" ${S.approved[i] ? "checked" : ""}> I checked this answer</label><span class="soft">${n}${q.limit ? " of " + q.limit : ""} words</span></div>`}</article>`;
      }).join("") : `<p>The report hasn't been drafted yet.</p>`;
      const slides = !w.deck ? "" : `<h2 style="margin-top:${w.report ? 40 : 0}px">Pitch deck</h2>${!S.slides.length ? `<p style="margin-top:8px">The deck hasn't been drafted yet.</p>` : `<div class="deck">
        <div class="slide open"><h3 style="font-size:26px">${esc(S.grant)}</h3><p>${esc(S.org)}, for ${esc(S.funder)}</p></div>
        ${S.slides.map((s, i) => editing === "s" + i ? `<div class="slide"><div class="stackv"><label>Title<input id="st${i}" data-slide="${i}.title" value="${esc(s.title)}"></label><label>Points, one per line<textarea id="sp${i}" data-slide="${i}.points" rows="6">${esc(s.points.join("\n"))}</textarea></label>
          <label>Chart<select id="sc${i}" data-slide="${i}.chart">${opts([["none", "No chart"], ...P.chartsFor(S.level).map(c => [c, Charts.TITLES[c]])], s.chart)}</select></label><div class="row"><button class="go" data-done>Done editing</button></div></div></div>`
        : `<div class="slide"><h3>${rich(s.title, notes)}</h3><ul>${s.points.map(p => `<li>${rich(p, notes)}</li>`).join("")}</ul>${P.chartsFor(S.level).includes(s.chart) ? chart(s.chart, 320) : ""}<button data-edit="s${i}">Edit slide</button></div>`).join("")}</div>
        <label class="ok" style="margin-top:12px"><input type="checkbox" id="deckOk" data-set="deckOk" ${S.deckOk ? "checked" : ""}> I checked every slide</label>`}`;
      return title("Your draft", !has ? "Draft it now, then check every answer." : (S.by === "sample" ? "Example draft, written by Claude." : S.by === "claude" ? "Drafted by Claude. Check everything before you send it." : "Plain draft, written without AI.")
        + " Click a highlighted number to see its source." + (stale ? " Your data or notes changed after this draft, so read it again or redraft." : "")) + (has ? "" : keyBox()) + `
      <div class="row" style="margin-bottom:28px"><button class="${has ? "" : "go"}" data-draft="claude" ${busy || !usesAI() ? "disabled" : ""}>${busy === "draft" ? "Drafting..." : has ? "Redraft with Claude" : "Draft with Claude"}</button><button data-draft="plain" ${busy ? "disabled" : ""}>Draft without AI</button></div>
      ${!has ? "" : `<div>${answers}${slides}</div>
      <div class="block" style="margin-top:32px"><h2>Download</h2><p>${ready(m) ? "Ready to send." : "Files are marked as a draft until the score is 100 and you've checked everything."}</p><div class="row">
        ${canSave && w.report && S.answers.length ? `<button class="go" data-save="docx">Report for Word</button>` : ""}${canSave && w.deck && S.slides.length ? `<button class="go" data-save="pptx">Deck for PowerPoint</button>` : ""}
        ${w.report && S.answers.length ? `${canSave ? `<button data-save="md">Answers with sources</button>` : ""}<button id="copy">Copy answers with sources</button>` : ""}</div></div>`}
      <details><summary>What Claude sees in this step</summary><p>This is the whole message. Participant rows aren't in it. Notes are sent as you typed them, so leave out names and personal details.</p><pre>${esc(C.buildPrompt(promptState(), F))}</pre></details>`;
    },

    // 8. What's next
    () => {
      const adv = P.dataAdvice(S, F), ev = P.plan(S), t = today(), fd = S.found;
      return title("What's next", "Set your reminders, close the gaps in your data, and look for other grants.") + `
      <h3>Reminders</h3>${ev.length ? `<ul class="list">${ev.map(e => `<li class="when"><b>${C.longDate(e.date)}</b><span>${esc(e.title)}${e.date < t ? ` <span class="tag no">Date passed</span>` : ""}<br><span class="soft">${esc(e.sub)}</span></span>${e.date < t ? "" : `<a href="${esc(P.googleLink(e))}" target="_blank" rel="noopener">Add to Google Calendar</a>`}</li>`).join("")}</ul>` : `<p style="margin-top:8px">Add the due date under Deadline to get reminders.</p>`}
      ${!S.reopens && S.due ? `<p class="soft" style="margin-top:8px">No reopening date yet. Ask the funder, then add it under Deadline.</p>` : ""}
      ${ev.some(e => e.date >= t) && (!Claude.inClaude || downloads) ? `<div class="row" style="margin-top:12px"><button class="go" data-save="ics">Download all for my calendar</button><span class="soft">Works with Google, Outlook and Apple calendars. Each one alerts you the day before.</span></div>` : ""}
      <div class="block" style="margin-top:32px"><h2>Data that would strengthen this</h2><ul class="list" style="margin-top:8px">${adv.map(a => `<li><b>${esc(a.what)}</b><br><span class="soft">${esc(a.how)}</span></li>`).join("") || "<li>No gaps found in this report.</li>"}
        ${fd ? fd.data.map(d => `<li><b>${esc(d.what)}</b> <span class="tag">Suggested by Claude</span><br><span class="soft">${esc(d.why)}</span></li>`).join("") : ""}</ul></div>
      <div class="block"><h2>Other grants</h2><p>Claude searches the web using only the details below and the names of your goals.</p>
        <div class="grid" style="margin-bottom:16px">${input("cause", "What you do", S.cause)}${input("area", "Where you work", S.area)}${input("size", "Grant size (optional)", S.size)}</div>${keyBox()}
        ${!Claude.inClaude || can.search ? `<button class="go" id="find" ${busy ? "disabled" : ""}>${busy === "find" ? "Searching..." : "Find grants"}</button>` : `<p>Web search isn't available in this view. You can search <a href="https://www.grants.gov" target="_blank" rel="noopener">Grants.gov</a> for federal grants.</p>`}
        ${fd ? `<ul class="list" style="margin-top:18px">${fd.grants.map(g => `<li><b>${esc(g.name)}</b>${g.funder ? `, ${esc(g.funder)}` : ""} <span class="tag">${g.fit === "strong" ? "Strong fit" : "Possible fit"}</span><br>${esc(g.why)}<br>
          <span class="soft">Opens: ${esc(g.opens || "Not stated")}. Deadline: ${esc(g.deadline || "Not stated")}.</span><br>${g.url && g.seen ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">Read the funder's page</a>` : `<span class="tag no">No confirmed link. Search for it by name.</span>`}</li>`).join("") || "<li>No grants found. Try a broader description or area.</li>"}</ul>
          <p class="soft" style="margin-top:10px">Searched ${C.longDate(fd.when)}. Confirm dates and rules on the funder's page before you apply.</p>` : ""}</div>`;
    },
  ];

  // Beside the draft: the score, the source of the chosen number and what to fix.
  function extra() {
    const w = P.wants(S), m = P.score(S, F), x = F.facts[S.sel];
    if (S.step !== 6 || !((w.report && S.answers.length) || (w.deck && S.slides.length))) return "";
    const left = S.approved.filter(v => !v).length + (w.deck && S.slides.length && !S.deckOk ? 1 : 0);
    return `<div><h3>Match with what the funder asked for</h3><p class="score" style="margin-top:10px">${m.total}<small> of 100</small></p>
          ${m.parts.map(p => `<div class="part"><div><span>${p.label}</span><span>${esc(p.note)}</span></div><i><u style="width:${100 * p.got / p.points}%"></u></i></div>`).join("")}
          <p class="soft" style="margin-top:12px">Reporting a missed goal costs nothing. Leaving it out does. This isn't a prediction of what the funder will decide.</p></div>
        ${x ? `<div id="src" aria-live="polite"><h3>Where this comes from</h3><p class="big">${esc(x.text)}</p><p>${esc(x.label)}</p><p class="soft" style="margin-top:6px">${esc(x.how)}</p>${rowsTable(x)}</div>` : ""}
        <div><h3>${m.issues.length ? `${m.issues.length} to fix` : "Nothing to fix"}</h3><ul class="list">${m.issues.map(i => { const e = i.slide ? "s" + (i.slide - 2) : i.q >= 0 ? "a" + i.q : ""; const t = `${i.slide ? `Slide ${i.slide}: ` : i.q >= 0 ? `Question ${i.q + 1}: ` : ""}${esc(i.msg)}`; return `<li>${e ? `<button class="t" data-edit="${e}">${t}</button>` : t}</li>`; }).join("")}
          <li>${left ? `${left} ${left === 1 ? "part" : "parts"} left for you to check` : "You checked everything"}</li></ul></div>`;
  }

  // What is left to do in a step. Each line is [done, words].
  function todo(i) {
    const w = P.wants(S), m = P.score(S, F), has = (!w.report || S.answers.length) && (!w.deck || S.slides.length);
    const missed = C.gaps(F).length, have = S.needs.filter(n => n.have).length;
    return [
      [[S.letter.trim(), "Add the grant letter"], [S.grant && S.funder, "Name the grant and the funder"]],
      [[S.due, "Set the due date"], [S.from && S.to, "Set the grant period"]],
      [[S.analysis, "Analyze the letter"], [S.analysis && (S.analysis.by === "sample" || S.used === JSON.stringify(S.analysis)), "Check the list and use the details"]],
      [[S.data.rows.length, "Load your export"], [S.goals.length && F.goals.every(g => !g.error), "Match every goal to your data"],
        [S.data.rows.length && !missed, missed ? `Explain what changed (${missed} left)` : "Explain what changed"], ...(S.needs.length ? [[have === S.needs.length, `Gather required items (${have} of ${S.needs.length})`]] : [])],
      [[true, "Choose how many graphics"], ...(S.level === 3 ? [[S.groupCol, "Choose who took part by"]] : [])],
      [[true, "Choose a format"], ...(w.deck ? [[S.ask.trim(), "Write what you are asking for"]] : [])],
      [[has, "Create the draft"], [has && !m.issues.length, has && m.issues.length ? `Fix what is flagged (${m.issues.length} left)` : "Fix what is flagged"], [has && S.approved.every(Boolean) && (!w.deck || S.deckOk), "Check every part"]],
      [],
    ][i];
  }
  const ticks = l => `<ul class="todo">${l.map(([y, t]) => `<li class="${y ? "y" : ""}"><i></i><span>${esc(t)}</span></li>`).join("")}</ul>`;

  function drawNext() {
    const n = S.step + 1, now = todo(S.step);
    if (n === STEPS.length) {
      const open = STEPS.map((name, i) => [name, i, todo(i).filter(t => !t[0]).length]).filter(x => x[2]);
      $("nextup").innerHTML = `<h3>${open.length ? "Before you submit" : "You're ready to submit"}</h3>${open.length
        ? `<ul class="list" style="margin-top:8px">${open.map(([name, i, c]) => `<li><button class="t" data-step="${i}"><b>${name}</b><br><span class="soft">${c} ${c === 1 ? "thing" : "things"} left to do</span></button></li>`).join("")}</ul><button class="next" data-step="${open[0][1]}">Finish: ${open[0][0]}</button>`
        : `<p style="margin-top:8px">Download your files and send them to ${esc(S.funder || "the funder")}.</p><button class="next" data-step="6">Go to downloads</button>`}`;
      return;
    }
    // The real next screen, shrunk. Ids and names go, so it can't clash with the live one.
    const shot = view[n]().replace(/\s(id|for|name|data-[a-z]+|aria-live)="[^"]*"/g, "");
    const left = now.filter(t => !t[0]).length;
    $("nextup").innerHTML = `<h3>${left ? "To finish this step" : "This step is done"}</h3>${ticks(now)}
      <h3 style="margin-top:22px">Next: ${STEPS[n]}</h3>
      <div class="peek"><div class="view" inert aria-hidden="true">${shot}</div><button data-step="${n}" aria-label="Open step ${n + 1}, ${STEPS[n]}"></button></div>
      <p style="font-size:15px">${ABOUT[n][0]}</p><button class="next" data-step="${n}">Continue to step ${n + 1}</button>`;
    const box = $("nextup").querySelector(".peek");
    box.firstElementChild.style.transform = `scale(${(box.clientWidth - 24) / 860})`;
  }

  function drawGuide() {
    $("phases").innerHTML = PHASES.map(([name, a, b]) => `<section class="phase"><h3>${name}</h3><ol>${STEPS.slice(a, b).map((s, k) => `<li><button class="node" data-step="${a + k}"><i>${a + k + 1}</i><span><b>${s}</b><span>${ABOUT[a + k][0]}</span><span class="who">${ABOUT[a + k][1]}</span></span></button></li>`).join("")}</ol></section>`).join("");
    $("startMine").textContent = S.sample ? "Start my report" : "Continue my report";
    $("tour").hidden = !S.sample;
  }

  function rowsTable(x) {
    if (!x.used || !x.used.length) return "";
    const H = S.data.headers, cols = [...new Set(S.goals.flatMap(g => [g.col, g.filterCol]).concat(S.dateCol))].map(h => H.indexOf(h)).filter(i => i >= 0);
    return `<p class="soft" style="margin-top:12px">${x.used.length.toLocaleString("en-US")} rows behind this number. First 5:</p>
      <div class="scroll"><table><tr><th>Row</th>${cols.map(i => `<th>${esc(H[i])}</th>`).join("")}</tr>
      ${x.used.slice(0, 5).map(r => `<tr><td>${r.n}</td>${cols.map(i => `<td>${esc(r.c[i])}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }

  function draw() {
    compute();
    $("sub").textContent = `${S.grant || "New grant"}${S.funder ? ", for " + S.funder : ""}`;
    $("guide").hidden = !S.guide; $("app").hidden = S.guide; $("guideBtn").hidden = S.guide; $("sub").hidden = S.guide;
    if (S.guide) { $("count").textContent = ""; drawGuide(); return save(); }
    const d = S.due ? P.daysBetween(today(), S.due) : null;
    $("count").innerHTML = d === null ? "" : `<b>${Math.abs(d)}</b> ${Math.abs(d) === 1 ? "day" : "days"} ${d < 0 ? "past due" : "left"}`; $("count").title = S.due ? "Due " + C.longDate(S.due) : "";
    const done = STEPS.map((_, i) => i === 7 ? false : (i === 4 || i === 5) && S.step <= i && !S.answers.length ? false : todo(i).every(t => t[0]));
    $("steps").innerHTML = STEPS.map((n, i) => `<button data-step="${i}" class="${done[i] ? "done" : ""}" ${S.step === i ? 'aria-current="step"' : ""}><i>${i + 1}</i>${n}</button>`).join("");
    const cur = $("steps").querySelector("[aria-current]"); $("steps").scrollLeft = cur.offsetLeft - $("steps").offsetLeft - 16;
    $("view").innerHTML = view[S.step]();
    $("extra").innerHTML = extra(); $("extra").hidden = !$("extra").innerHTML;
    drawNext();
    $("back").style.visibility = S.step ? "" : "hidden";
    $("next").hidden = S.step === STEPS.length - 1;
    $("next").textContent = "Continue to: " + (STEPS[S.step + 1] || "");
    save();
  }
  function go(i) { S.step = i; S.guide = false; editing = ""; say(""); draw(); scrollTo(0, 0); }

  // ---------- Actions ----------

  async function withClaude(name, message, work) {
    if (busy) return;
    if (!Claude.inClaude && !key) { say("Add an API key first, or choose the option without AI.", true); draw(); if ($("apikey")) $("apikey").focus(); return; }
    const at = S;
    busy = name; say(message); draw();
    let err = "";
    try { await work(() => S === at); } catch (e) { err = (e && e.message) || "Claude couldn't finish. Try again."; }
    busy = ""; draw(); say(err, !!err);
  }

  function analyze(kind) {
    if (S.letter.trim().length < 40) { go(0); return say("Paste the grant letter first.", true); }
    if (kind === "plain") { S.analysis = { ...P.plainAnalysis(S.letter), by: "plain" }; say("Found with simple pattern matching, so check for anything it missed."); return draw(); }
    return withClaude("read", "Claude is reading the letter. This can take a minute.", async same => {
      const r = await Claude.ask(P.analysisPrompt(S.letter), key);
      if (same()) S.analysis = { ...P.cleanAnalysis(C.readJSON(r.text)), by: "claude" };
    });
  }

  function useAnalysis() {
    const a = S.analysis, low = t => t.toLowerCase().trim();
    if (a.by === "sample" || S.used === JSON.stringify(a)) return go(3);
    for (const k of ["funder", "grant", "amount"]) if (a[k]) S[k] = a[k];
    for (const k of ["from", "to", "due", "reopens"]) if (a[k].date) S[k] = a[k].date;
    // Keep measures, reasons and notes already entered for the same goal or question.
    const merge = (was, now, same, make) => now.length ? now.map(n => ({ ...make(), ...was.find(w => low(w[same]) === low(n[same])), ...n })) : was;
    const before = JSON.stringify([S.goals.map(g => g.label), S.questions.map(q => q.q)]);
    S.goals = merge(S.goals, a.goals.map(g => ({ label: g.label, target: g.target })), "label", blank.goals);
    S.questions = merge(S.questions, a.questions.map(q => ({ q: q.q, limit: q.limit })), "q", blank.questions);
    S.needs = merge(S.needs, a.needs.map(n => ({ item: n.item, where: n.where })), "item", blank.needs);
    if (JSON.stringify([S.goals.map(g => g.label), S.questions.map(q => q.q)]) !== before) Object.assign(S, drafts());
    S.used = JSON.stringify(a);
    go(3); say("Details added. Load your export, then match it to each goal.");
  }

  function putDraft(d, by) {
    Object.assign(S, d, { by, approved: d.answers.map(() => false), deckOk: false, drafted: stamp() });
    if (!F.facts[S.sel]) S.sel = Object.keys(F.facts)[0];
    editing = "";
  }

  function draft(kind) {
    compute();
    const w = P.wants(S);
    if (w.report && !S.questions.some(q => q.q.trim())) { go(3); return say("Add at least one funder question first.", true); }
    if (kind === "plain") {
      const st = promptState();
      putDraft({ answers: w.report ? C.plainDraft(st, F) : [], slides: w.deck ? P.plainSlides(st, F) : [] }, "plain");
      say(""); return draw();
    }
    const prompt = C.buildPrompt(promptState(), F), count = S.questions.length, format = S.format, was = stamp();
    return withClaude("draft", "Claude is drafting. This can take a minute or two.", async same => {
      const r = C.parseReply((await Claude.ask(prompt, key)).text, count, format);
      if (!same()) return;
      if (S.questions.length !== count || S.format !== format) throw new Error("The questions or format changed while Claude was drafting. Draft again.");
      putDraft(r, "claude"); S.drafted = was;
    });
  }

  const findGrants = () => {
    if (!S.cause.trim() || !S.area.trim()) return say("Fill in what you do and where you work first.", true);
    return withClaude("find", "Claude is searching the web. This can take a few minutes.", async same => {
      const r = await Claude.ask(P.grantsPrompt(S, C.longDate(today())), key, true);
      if (same()) S.found = { ...P.parseGrants(r.text, r.sources), when: today() };
    });
  };

  async function loadFile(file) {
    const buf = await file.arrayBuffer();
    let text;
    // Salesforce exports are often in an older encoding than UTF-8.
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1252").decode(buf); }
    const data = C.parseCSV(text);
    if (data.headers.length < 2 || !data.rows.length) return say("That file has no table in it. In Salesforce, export the report as Details Only, in CSV format.", true);
    if (S.sample) S = { ...emptyState(), step: 3 }; // Never mix real data with the made-up grant.
    Object.assign(S, { data, fileName: file.name, dateCol: data.headers.includes(S.dateCol) ? S.dateCol : data.headers.find(h => /date/i.test(h)) || "" });
    if (!data.headers.includes(S.groupCol)) S.groupCol = "";
    S.approved = S.approved.map(() => false); S.deckOk = false;
    if (!S.goals.length) S.goals.push(blank.goals());
    say(`Loaded ${data.rows.length.toLocaleString("en-US")} rows. Now match them to each goal.`);
    draw();
  }

  async function loadDoc(file) {
    say("Reading the file...");
    const text = (await Files.readDocument(file)).trim();
    if (S.sample) S = emptyState();
    S.letter = text; S.analysis = null;
    draw(); say("Check that the text looks right, then go to What they need.");
  }

  async function saveFile(kind) {
    const done = ready(P.score(S, F)), base = (S.grant || "grant").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    let filename, data;
    if (kind === "docx" || kind === "pptx") say("Building the file...");
    if (kind === "docx") { data = await Files.word(S, F, placed(), done); filename = `${base} report.docx`; }
    if (kind === "pptx") { data = await Files.deck(S, F, done); filename = `${base} pitch deck.pptx`; }
    if (kind === "md") { data = C.toMarkdown(S, F, S.answers, S.approved); filename = `${base} answers with sources.md`; }
    if (kind === "ics") { data = P.ics(P.plan(S).filter(e => e.date >= today()), new Date().toISOString().replace(/[-:]|\.\d+/g, "")); filename = `${base} reminders.ics`; }
    if (downloads) await downloads.save({ filename, data }).catch(e => { if (e.code !== "declined") throw new Error("This view couldn't save the file. Open the page in a browser and try again."); });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    say("");
  }
  const fail = e => say((e && e.message) || "That didn't work. Try again.", true);

  // Wait for focus or a click to land before redrawing, so neither is lost.
  const later = () => setTimeout(() => { const id = document.activeElement && document.activeElement.id; draw(); if (id && $(id)) $(id).focus(); }, 150);

  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset;
    if (t.id === "file" || t.id === "doc") { const f = t.files[0]; if (f) (t.id === "file" ? loadFile(f) : loadDoc(f)).catch(fail); t.value = ""; }
    else if (t.id === "apikey") key = t.value.trim();
    else if (d.num) { S[d.num] = +t.value; draw(); $(t.id).focus(); }
    else if (d.ok) { S.approved[d.ok] = t.checked; later(); }
    else if (d.ans) { if (S.answers[d.ans] !== t.value) { S.answers[d.ans] = t.value; S.approved[d.ans] = false; save(); } }
    else if (d.slide) { const [i, k] = d.slide.split("."); S.slides[i][k] = k === "points" ? t.value.split("\n").map(x => x.trim()).filter(Boolean) : t.value; S.deckOk = false; save(); }
    else if (d.set) {
      const p = d.set.split("."), last = p.pop(), o = p.reduce((a, k) => a[k], S);
      o[last] = t.type === "checkbox" ? t.checked : last === "limit" ? parseInt(t.value, 10) || 0 : t.value;
      if (last === "filterCol") o.filterVal = "";
      if (last === "letter" && S.analysis) S.analysis = null; // It described the old letter.
      if (["goals", "budget", "questions", "from", "to", "dateCol", "dedupe", "org", "funder", "grant", "ask"].includes(d.set.split(".")[0])) { S.approved = S.approved.map(() => false); S.deckOk = false; }
      later();
    }
  });

  document.addEventListener("submit", e => {
    e.preventDefault();
    const v = $("newNeed").value.trim();
    if (v) { S.needs.push({ ...blank.needs(), item: v }); draw(); $("newNeed").focus(); }
  });

  document.addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("guide" in d) { S.guide = true; say(""); draw(); scrollTo(0, 0); }
    else if ("tour" in d) go(0);
    else if (b.id === "startMine" && !S.sample) go(S.step);
    else if (d.step) go(+d.step);
    else if (b.id === "back") go(S.step - 1);
    else if (b.id === "next") go(S.step + 1);
    else if (b.id === "pick") $("file").click();
    else if (b.id === "pickDoc") $("doc").click();
    else if (d.read) analyze(d.read);
    else if (b.id === "useIt") useAnalysis();
    else if (d.draft) draft(d.draft);
    else if (b.id === "find") findGrants();
    else if (d.save) { b.disabled = true; await saveFile(d.save).catch(fail); b.disabled = false; }
    else if (d.fact) {
      const spots = () => [...document.querySelectorAll(".q,.slide")], at = spots().indexOf(b.closest(".q,.slide"));
      S.sel = d.fact; draw();
      // On a narrow screen, show the source right under the number.
      if (innerWidth <= 680 && $("src") && spots()[at]) spots()[at].append($("src"));
    }
    else if (d.edit) { editing = d.edit; draw(); $((d.edit[0] === "a" ? "ans" : "sp") + d.edit.slice(1)).focus(); }
    else if ("done" in d) { editing = ""; draw(); }
    else if (d.add) { S[d.add].push(blank[d.add]()); if (d.add === "questions" && S.answers.length) { S.answers.push(""); S.approved.push(false); } draw(); }
    else if (d.del) {
      const [k, i] = d.del.split(".");
      S[k].splice(+i, 1);
      if (k === "questions") { S.answers.splice(+i, 1); S.approved.splice(+i, 1); }
      // Codes are numbered by position, so a draft can't outlive a removed goal or line.
      else if (S.answers.length || S.slides.length) { Object.assign(S, drafts()); say("Draft cleared, because its numbers pointed to the old list. Draft again when you're ready."); }
      draw();
    }
    else if ("new" in d) {
      if (!S.sample && !d.sure) { d.sure = "1"; b.textContent = "Click again to clear everything"; return; }
      S = emptyState(); go(0);
    }
    else if ("sample" in d) {
      if (S.letter && !d.sure) { d.sure = "1"; b.textContent = "Click again to replace your grant"; return; }
      S = sampleState(); compute(); S.drafted = stamp(); go(0);
    }
    else if (b.id === "copy") {
      try { await navigator.clipboard.writeText(C.toMarkdown(S, F, S.answers, S.approved)); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy"; }
      setTimeout(() => { b.textContent = "Copy answers with sources"; }, 1800);
    }
  });

  let width = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; if (S && !S.guide && !document.activeElement.matches("input,textarea,select")) draw(); } });

  // ---------- Start ----------

  function start(saved) {
    let old = saved && saved.S;
    if (!old) try { old = JSON.parse(localStorage.getItem(STORE)); } catch { /* No storage here. */ }
    if (old && old.goals && !(old.sample && old.v !== 2)) S = { ...emptyState(), ...old, step: old.v === 2 ? old.step : 0, v: 2 };
    else { S = sampleState(); compute(); S.drafted = stamp(); }
    draw();
    Claude.connect().then(c => { can = c; if (!document.activeElement.matches("input,textarea,select")) draw(); });
    if (Claude.inClaude) self.claude.use("downloads").then(d => { downloads = d; if (!document.activeElement.matches("input,textarea,select")) draw(); }).catch(() => {});
  }
  const hot = self.claude && self.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ S: S.sample ? S : { ...S, data: { headers: S.data.headers, rows: [] } } }));
  hot && hot.ready ? hot.ready(start) : start(hot && hot.data);
})();
