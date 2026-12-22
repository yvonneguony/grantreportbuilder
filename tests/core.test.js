const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const C = require("../src/core.js"), P = require("../src/plan.js"), Ch = require("../src/charts.js");
const { report, answers: draft, slides } = require("../src/sample-report.js");
const csv = fs.readFileSync(path.join(__dirname, "../data/sample-salesforce-export.csv"), "utf8");
const state = over => ({ ...structuredClone(report), data: C.parseCSV(csv), ...over });
const kinds = (s, answers) => C.checkDraft(s, C.buildFacts(s), answers).map(i => i.kind);

test("reads quotes, commas, line breaks and Salesforce footers", () => {
  const d = C.parseCSV('Id,Name,Note\r\n1,"Lee, A","said ""hi""\nthen left"\r\n\r\n"My report"\r\n');
  assert.equal(d.rows.length, 1);
  assert.deepEqual(d.rows[0].c, ["1", "Lee, A", 'said "hi"\nthen left']);
  assert.equal(d.dropped, 1);
});

test("reads dates and refuses impossible ones", () => {
  assert.equal(C.parseDate("7/4/2025"), "2025-07-04");
  assert.equal(C.parseDate("2025-07-04"), "2025-07-04");
  assert.equal(C.parseDate("25/12/2025", C.isDayFirst(["25/12/2025"])), "2025-12-25");
  assert.equal(C.parseDate("2/30/2025"), "");
});

test("sample totals match an independent count", () => {
  const seen = new Set(), all = new Set(), done = new Set(), job = new Set(); let hours = 0;
  for (const line of csv.trim().split("\n").slice(1)) {
    const c = line.slice(1, -1).split('","');
    if (c.length < 9 || !c[4] || seen.has(line)) continue;
    seen.add(line);
    const t = new Date(c[4]);
    if (t < new Date("12/1/2025") || t > new Date("11/30/2026")) continue;
    all.add(c[1]); if (c[7] === "Completed") done.add(c[1]); if (c[8] === "Employed") job.add(c[1]);
    if (c[5] === "Present") hours += +c[6];
  }
  const f = C.buildFacts(state());
  assert.deepEqual(f.goals.map(g => g.value), [all.size, done.size, hours, job.size]);
  assert.deepEqual(f.goals.map(g => g.met), [false, true, true, false]);
  assert.equal(f.facts.BT_SPENT.text, "$63,480");
});

test("removes duplicates and rows outside the period", () => {
  const n = C.buildFacts(state()).counts;
  assert.deepEqual([n.duplicates, n.noDate, n.outside], [3, 2, 9]);
});

test("warns about small counts of people", () => {
  const s = state(); s.data.rows = s.data.rows.slice(0, 40);
  assert.match(C.buildFacts(s).warnings.join(), /could point to a person/);
});

test("sample draft has one blank and nothing else to fix", () => assert.deepEqual(kinds(state(), draft), ["blank"]));

// Bad drafts the checker has to catch.
const swap = (i, t) => draft.map((d, k) => k === i ? t : d);
test("catches an invented number", () => assert.ok(kinds(state(), swap(3, "We will serve 200 adults.")).includes("loose")));
test("catches an invented number in words", () => assert.ok(kinds(state(), swap(3, "Nearly half found better jobs.")).includes("loose")));
test("catches a code that doesn't exist", () => assert.ok(kinds(state(), swap(3, "We reached {{G9}} adults.")).includes("unknown")));
test("catches a goal left out", () => assert.ok(kinds(state(), ["", draft[1], draft[2], draft[3]]).includes("missing")));
test("catches an answer over the limit", () => assert.ok(kinds(state(), swap(3, "word ".repeat(101))).includes("long")));
test("accepts numbers from staff notes", () => {
  const s = state(); s.questions[3].note = "We signed 6 employers.";
  assert.ok(!kinds(s, swap(3, "We signed 6 employers.")).includes("loose"));
});

test("the prompt has no participant records", () => {
  const s = state(), p = C.buildPrompt(s, C.buildFacts(s));
  assert.doesNotMatch(p, /P-1\d{3}|SD-\d+/);
  assert.match(p, /goal NOT met/);
});

test("reads fenced replies and refuses incomplete ones", () => {
  assert.deepEqual(C.parseReply('```json\n{"answers":["a {{G1}}","b"]}\n```', 2, "report").answers, ["a {{G1}}", "b"]);
  assert.throws(() => C.parseReply('{"answers":["a"]}', 2, "report"));
  assert.throws(() => C.parseReply('{"answers":["a","b"]}', 2, "both"));
});

test("export says draft until every answer is approved and clean", () => {
  const s = state(), f = C.buildFacts(s);
  assert.match(C.toMarkdown(s, f, draft, [true, true, true, true]), /DRAFT/); // One blank left
  const fixed = swap(2, draft[2].replace(/\[.*?\]/, "bus fares rose"));
  assert.match(C.toMarkdown(s, f, fixed, [true, true, true, false]), /DRAFT/);
  assert.doesNotMatch(C.toMarkdown(s, f, fixed, [true, true, true, true]), /DRAFT/);
});

test("plain draft reports every goal with no loose numbers", () => {
  const s = state(), k = kinds(s, C.plainDraft(s, C.buildFacts(s)));
  assert.ok(!k.includes("loose") && !k.includes("missing") && !k.includes("unknown"));
});

// ---------- Grant document ----------
const full = over => ({ ...state(), answers: [...draft], slides: structuredClone(slides), ...over });

test("every detail in the sample analysis is backed by the letter", () => {
  const a = report.analysis;
  for (const x of [a.from, a.to, a.due, a.reopens, ...a.goals, ...a.questions, ...a.needs]) assert.ok(P.verified(x, report.letter), JSON.stringify(x));
});
test("flags invented quotes, targets and dates", () => {
  const v = x => P.verified(x, report.letter);
  assert.ok(!v({ item: "Audit", quote: "Send an audit" }));
  assert.ok(!v({ label: "Enrolled", target: "900", quote: "Enroll 90 adults" }));
  assert.ok(!v({ date: "2027-02-20", quote: "Your final report is due by February 26, 2027." }));
});
test("reads the sample letter without AI", () => {
  const a = P.plainAnalysis(report.letter);
  assert.deepEqual([a.due.date, a.reopens.date, a.from.date, a.to.date], [report.due, report.reopens, report.from, report.to]);
  assert.deepEqual(a.goals.map(g => g.target), ["90", "50", "1600", "40"]);
  assert.deepEqual(a.questions.map(q => q.limit), [150, 150, 120, 100]);
  assert.equal(a.needs.length, 3);
});

// ---------- Score ----------
test("score reaches 100 only when everything the funder asked for is there", () => {
  const s = full(), before = P.score(s, C.buildFacts(s)).total;
  assert.ok(before < 100);
  const fix = t => t.replace(/\[.*?\]/, "bus fares rose");
  s.answers = s.answers.map(fix); s.slides.forEach(x => { x.points = x.points.map(fix); }); s.needs.forEach(n => { n.have = true; });
  assert.equal(P.score(s, C.buildFacts(s)).total, 100); // Two goals were missed, and reported.
});
test("hiding a missed goal lowers the score, reporting it doesn't", () => {
  const s = full(), f = C.buildFacts(s), honest = P.score(s, f).total;
  s.answers = s.answers.map(a => a.replaceAll("{{G1}}", "many"));
  assert.ok(P.score(s, f).total < honest);
});
test("no draft means no credit for the draft", () => {
  const s = full({ answers: [], slides: [] });
  assert.ok(P.score(s, C.buildFacts(s)).total <= 20);
});

// ---------- Deck, charts, reminders ----------
test("checks slides for invented numbers", () => {
  const s = full(); s.slides[4].points = ["We need $90,000."];
  assert.ok(P.checkAll(s, C.buildFacts(s)).some(i => i.slide === 6 && i.kind === "loose"));
});
test("plain deck has no loose numbers", () => {
  const s = full(), f = C.buildFacts(s); s.slides = P.plainSlides(s, f);
  assert.ok(!P.checkAll(s, f).some(i => i.slide && i.kind !== "blank"));
});
test("groups under 11 people never show a count", () => {
  const s = full(); s.data.rows = s.data.rows.slice(0, 60);
  const c = Ch.chart("groups", s, C.buildFacts(s), 600, Ch.PRINT);
  assert.match(c.svg, /Fewer than 11/); assert.doesNotMatch(c.svg, /<title>/);
});
test("all four charts draw, and none has a broken number", () => {
  const s = full(), f = C.buildFacts(s);
  for (const n of P.chartsFor(3)) assert.doesNotMatch(Ch.chart(n, s, f, 600, Ch.PRINT).svg, /NaN|undefined|Infinity/);
});
test("reminders cover the deadline and the reopening", () => {
  const cal = P.ics(P.plan(full()), "20261222T000000Z");
  assert.match(cal, /DTSTART;VALUE=DATE:20270226\r\nDTEND;VALUE=DATE:20270227/);
  assert.match(cal, /DTSTART;VALUE=DATE:20270901/);
  assert.ok(cal.split("\r\n").every(l => Buffer.byteLength(l) <= 75));
});
test("grant links that no search returned are marked", () => {
  const g = P.parseGrants('{"grants":[{"name":"A","url":"https://www.a.org/x/"},{"name":"B","url":"https://b.org"},{"name":"C","url":"javascript:alert(1)"}]}', [{ url: "https://a.org/x" }]).grants;
  assert.deepEqual(g.map(x => x.seen), [true, false, false]); assert.equal(g[2].url, "");
});
test("without the export, results say so instead of showing zero", () => {
  const s = full(); s.data = { headers: s.data.headers, rows: [] };
  assert.ok(C.buildFacts(s).goals.every(g => g.error === "Load your export"));
});
