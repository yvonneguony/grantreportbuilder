/* Writes the made-up export. Same output every time. Run: npm run sample */
const fs = require("fs"), path = require("path");
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const day = (iso, add) => new Date(Date.parse(iso) + add * 864e5);
const us = d => `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
const head = ["Service Delivery ID", "Participant ID", "County", "Service", "Delivery Date", "Attendance Status", "Hours", "Engagement Stage", "Employment Status"];
const services = ["Resume workshop", "Computer skills class", "Interview practice", "Job search coaching"];
const rows = [];
const add = (p, date, stage, job, county) => {
  const x = rnd(), att = x < 0.86 ? "Present" : x < 0.94 ? "Excused Absence" : "Unexcused Absence";
  rows.push([p, county, services[Math.floor(rnd() * 4)], date, att, att === "Present" ? 2 : 0, stage, job]);
};
for (let i = 0; i < 81; i++) {
  const p = "P-" + (1042 + i), late = i >= 78; // The last 3 start after the grant year.
  const stage = i < 52 ? "Completed" : i < 66 ? "Withdrawn" : "Active";
  const job = i < 28 || (i >= 66 && i < 69) ? "Employed" : "Looking for work";
  const county = ["Alder", "Marsh", "Pine"][Math.floor(rnd() * 3)];
  const n = late ? 3 : stage === "Completed" ? 15 : stage === "Active" ? 10 : 5;
  const start = late ? 368 : Math.floor(rnd() * 220);
  for (let k = 0; k < n; k++) add(p, us(day("2025-12-01", start + k * 7 + Math.floor(rnd() * 3))), stage, job, county);
}
const lines = rows.map((r, i) => ["SD-" + String(i + 1).padStart(5, "0"), ...r]);
[120, 121, 480].forEach(i => lines.push([...lines[i]])); // Exported twice
[300, 610].forEach(i => { lines[i][4] = ""; });          // Date never entered
const csv = [head, ...lines].map(r => r.map(c => `"${c}"`).join(",")).join("\n") +
  `\n\n"Service Deliveries by Participant"\n"Sample data. Not real people."\n`;
const dir = path.join(__dirname, "../data");
fs.writeFileSync(path.join(dir, "sample-salesforce-export.csv"), csv);
fs.writeFileSync(path.join(dir, "sample.js"), `/* Built by scripts/make-sample-data.js. Made-up data. */\nself.SAMPLE_CSV = ${JSON.stringify(csv)};\n`);
