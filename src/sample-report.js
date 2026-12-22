/* The made-up grant that the app opens with. Exported for the tests too. */
(function (root) {
  const letter = `Funder: Alder Community Foundation
Grant: Pathways to Work
Award: $65,000 to Riverbend Job Center

The grant period runs from December 1, 2025 to November 30, 2026.

Goals agreed in your application
- Enroll 90 adults
- 50 adults complete the program
- 1,600 training hours attended
- 40 adults start a job

Final report
Your final report is due by February 26, 2027. Please answer:
1. What did you set out to do, and what did you achieve? (150 words)
2. What challenges did you face, and what did you change? (150 words)
3. How were the grant funds used? Explain any line more than 10% over or under budget. (120 words)
4. What will you do next? (100 words)

Please also send
- A budget report showing actual spending by line
- The number of participants from each county
- One participant story, with written permission

Applications for the next cycle open on September 1, 2027.
Grants are made for one year. Current partners may apply again.`;
  const report = {
    v: 2, step: 0, letter, amount: "$65,000", due: "2027-02-26", reopens: "2027-09-01", submitHow: "",
    fileName: "sample-salesforce-export.csv",
    org: "Riverbend Job Center", funder: "Alder Community Foundation", grant: "Pathways to Work",
    dateCol: "Delivery Date", from: "2025-12-01", to: "2026-11-30", dedupe: true,
    level: 2, groupCol: "County", format: "both", ask: "A second year of support, so we can reopen the evening class.",
    cause: "Job training for adults", area: "United States", size: "", found: null,
    goals: [
      { label: "Adults enrolled", op: "unique", col: "Participant ID", filterCol: "", filterVal: "", target: "90",
        why: "Our evening class was cancelled in January when the instructor left. We hired a new instructor in March." },
      { label: "Adults who completed the program", op: "unique", col: "Participant ID", filterCol: "Engagement Stage", filterVal: "Completed", target: "50", why: "" },
      { label: "Training hours attended", op: "sum", col: "Hours", filterCol: "Attendance Status", filterVal: "Present", target: "1600", why: "" },
      { label: "Adults who started a job", op: "unique", col: "Participant ID", filterCol: "Employment Status", filterVal: "Employed", target: "40",
        why: "Two employer partners paused hiring in the spring." },
    ],
    budget: [
      { label: "Staff", approved: "42000", spent: "41250", why: "" },
      { label: "Training materials", approved: "6000", spent: "5480", why: "" },
      { label: "Transportation vouchers", approved: "5000", spent: "6350", why: "" },
      { label: "Participant stipends", approved: "12000", spent: "10400", why: "Fewer adults enrolled than we planned for." },
    ],
    questions: [
      { q: "What did you set out to do, and what did you achieve?", limit: 150, note: "" },
      { q: "What challenges did you face, and what did you change?", limit: 150, note: "" },
      { q: "How were the grant funds used? Explain any line more than 10% over or under budget.", limit: 120, note: "" },
      { q: "What will you do next?", limit: 100, note: "We are restarting the evening class in the spring and talking with new employers in health care." },
    ],
    needs: [
      { item: "A budget report showing actual spending by line", where: "Your accounting system, as a budget compared with actuals report for the grant period.", have: true },
      { item: "The number of participants from each county", where: "Salesforce: a report of participants grouped by county. This app can chart it.", have: true },
      { item: "One participant story, with written permission", where: "Program staff. Get signed permission that covers this report.", have: false },
    ],
  };
  report.analysis = {
    by: "sample", funder: report.funder, grant: report.grant, amount: "$65,000",
    from: { date: report.from, quote: "The grant period runs from December 1, 2025 to November 30, 2026." },
    to: { date: report.to, quote: "The grant period runs from December 1, 2025 to November 30, 2026." },
    due: { date: report.due, quote: "Your final report is due by February 26, 2027." },
    reopens: { date: report.reopens, quote: "Applications for the next cycle open on September 1, 2027." },
    goals: [["Enroll 90 adults"], ["50 adults complete the program"], ["1,600 training hours attended"], ["40 adults start a job"]]
      .map(([quote], i) => ({ label: report.goals[i].label, target: report.goals[i].target, quote })),
    questions: report.questions.map(q => ({ q: q.q, limit: q.limit, quote: `${q.q} (${q.limit} words)` })),
    needs: report.needs.map(n => ({ item: n.item, where: n.where, quote: n.item })),
    unclear: ["The letter doesn't say how to submit the report: online form, email or mail.",
      "It doesn't say how long the participant story should be, or whether a photo is expected."],
  };
  const answers = [
    "From {{PERIOD}}, Pathways to Work helped adults build job skills and find work. We met {{GOALS_MET}} of our {{GOALS_TOTAL}} goals.\n\n{{G2}} adults completed the program, above our goal of {{G2_GOAL}}. Participants attended {{G3}} hours of training, above our goal of {{G3_GOAL}}.\n\nWe enrolled {{G1}} adults, short of our goal of {{G1_GOAL}}. {{G4}} adults started a job, compared with the {{G4_GOAL}} we planned for.",
    "Enrollment fell short by {{G1_DIFF}} adults. Our evening class was cancelled in January when the instructor left. We hired a new instructor in March.\n\nJob starts fell short by {{G4_DIFF}}. Two employer partners paused hiring in the spring.",
    "We spent {{BT_SPENT}} of the {{BT_BUDGET}} budget.\n\nThese lines were more than 10% off. Transportation vouchers went over by {{B3_DIFF}}: [why \"Transportation vouchers\" was over budget]. Participant stipends came in {{B4_DIFF}} under, because fewer adults enrolled than we planned for.",
    "We are restarting the evening class in the spring. We are also talking with new employers in health care.",
  ];
  const slides = [
    { title: "{{G2}} adults finished the program, above our goal", points: ["We met {{GOALS_MET}} of our {{GOALS_TOTAL}} goals.", "Enrollment and job starts fell short."], chart: "goals" },
    { title: "Losing our evening class cost us enrollment", points: ["The class was cancelled in January when the instructor left. Enrollment ended {{G1_DIFF}} short.", "We hired a new instructor in March.", "Two employer partners paused hiring in the spring. Job starts ended {{G4_DIFF}} short."], chart: "none" },
    { title: "We spent {{BT_SPENT}} of {{BT_BUDGET}}", points: ["Stipends came in {{B4_DIFF}} under, because fewer adults enrolled.", "Transportation went {{B3_DIFF}} over: [why \"Transportation vouchers\" was over budget]"], chart: "budget" },
    { title: "The evening class comes back this spring", points: ["We are restarting the evening class.", "We are talking with new employers in health care."], chart: "none" },
    { title: "Our ask: a second year of support", points: ["A second year of support, so we can reopen the evening class."], chart: "none" },
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = { report, answers, slides };
  else root.SAMPLE = { report, answers, slides };
})(typeof self !== "undefined" ? self : this);
