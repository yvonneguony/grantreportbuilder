/* Charts as SVG text. The page passes theme colors, the exports pass fixed ones. */
(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.Core;
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PRINT = { ink: "#14211e", soft: "#53625e", line: "#cfd8d5", fill: "#0b7a68", ref: "#c3ceca" };
  const TITLES = { goals: "Results compared with goals", budget: "Budget and spending", months: "Activity by month", groups: "Who took part" };
  const SMALL = 11;

  const cut = (t, w) => { const n = Math.max(6, Math.floor(w / 7.6)); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const text = (x, y, t, p, o = "") => `<text x="${x}" y="${y}" fill="${p}" ${o}>${esc(t)}</text>`;
  const bar = (x, y, w, h, f, tip) => `<rect x="${x}" y="${y}" width="${Math.max(w, 1).toFixed(1)}" height="${h}" rx="3" fill="${f}"><title>${esc(tip)}</title></rect>`;
  const wrap = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" font-family="Inter, Arial, sans-serif" font-size="14">${body}</svg>`;

  // One row per item: a line of words, then its bar.
  function rows(w, items, p, label) {
    let y = 0, body = "";
    for (const r of items) {
      body += text(0, y + 15, cut(r.name, w - r.value.length * 7.6 - 16), p.ink) + text(w - 4, y + 15, r.value, p.ink, 'text-anchor="end" font-weight="600"');
      if (r.ref != null) body += bar(0, y + 24, w * r.ref, 18, p.ref, r.tip);
      if (r.share != null) body += bar(0, y + (r.ref != null ? 28 : 24), w * r.share, r.ref != null ? 10 : 18, p.fill, r.tip);
      if (r.mark != null) body += `<rect x="${(w * r.mark - 1.5).toFixed(1)}" y="${y + 21}" width="3" height="24" fill="${p.ink}"/>`;
      y += 60;
    }
    return wrap(w, y - 8, label, body);
  }

  function goals(s, f, w, p) {
    const g = f.goals.filter(x => !x.error && x.hasGoal);
    if (!g.length) return null;
    const max = Math.max(1, ...g.map(x => x.value / x.target)) * 1.04;
    return { svg: rows(w, g.map(x => {
      const v = f.facts[x.id].text, t = f.facts[x.id + "_GOAL"].text;
      return { name: x.label, value: `${v} of ${t}`, share: Math.max(0, x.value / x.target / max), mark: 1 / max, tip: `${x.label}: ${v}, goal ${t}` };
    }), p, TITLES.goals), note: "Each bar shows the result as a share of its own goal. The dark line is the goal." };
  }

  function budget(s, f, w, p) {
    if (!f.budget.length) return null;
    const max = Math.max(...f.budget.flatMap(b => [b.approved, b.spent])) || 1;
    return { svg: rows(w, f.budget.map(b => ({ name: b.label, value: `${C.money(b.spent)} of ${C.money(b.approved)}`, ref: b.approved / max, share: b.spent / max,
      tip: `${b.label}: ${C.money(b.spent)} spent, ${C.money(b.approved)} budgeted` })), p, TITLES.budget), note: "Pale bar: budgeted. Green bar: spent." };
  }

  function months(s, f, w, p) {
    const col = s.data.headers.indexOf(s.dateCol);
    if (col < 0 || !f.rows.length) return null;
    const dayFirst = f.counts.dayFirst, count = {};
    f.rows.forEach(r => { const m = C.parseDate(r.c[col], dayFirst).slice(0, 7); count[m] = (count[m] || 0) + 1; });
    const seen = Object.keys(count).sort(), keys = [];
    let [y, m] = (s.from || seen[0]).split("-").map(Number);
    const end = (s.to || seen[seen.length - 1]).slice(0, 7);
    for (let i = 0; i < 36; i++) { const k = `${y}-${String(m).padStart(2, "0")}`; if (k > end) break; keys.push(k); if (++m > 12) { m = 1; y++; } }
    const max = Math.max(...keys.map(k => count[k] || 0)) || 1, h = 200, step = w / keys.length;
    const name = k => C.longDate(k + "-01").replace(" 1,", "");
    const every = Math.ceil(34 / step);
    const top = keys.reduce((a, k) => (count[k] || 0) > (count[a] || 0) ? k : a, keys[0]);
    const body = keys.map((k, i) => {
      const v = count[k] || 0, bh = 150 * v / max, x = i * step + step * 0.14, bw = Math.min(step * 0.72, 48);
      return (v ? bar(x.toFixed(1), (170 - bh).toFixed(1), bw, bh.toFixed(1), p.fill, `${name(k)}: ${v} records`) : "")
        + (k === top ? text((x + bw / 2).toFixed(1), (162 - bh).toFixed(1), String(v), p.ink, 'text-anchor="middle" font-weight="600"') : "")
        + (i % every ? "" : text((x + bw / 2).toFixed(1), 190, name(k).slice(0, 3), p.soft, 'text-anchor="middle" font-size="13"'));
    }).join("") + `<rect x="0" y="170" width="${w}" height="1" fill="${p.line}"/>`;
    return { svg: wrap(w, h, TITLES.months, body), note: `Records per month, ${name(keys[0])} to ${name(keys[keys.length - 1])}. The busiest month is labeled.` };
  }

  // Groups of fewer than 11 people show no exact count, so no one can be picked out.
  function groups(s, f, w, p) {
    const H = s.data.headers, g = H.indexOf(s.groupCol);
    if (g < 0) return null;
    const people = s.goals.find(x => x.op === "unique" && x.col), id = people ? H.indexOf(people.col) : -1;
    const sets = new Map();
    f.rows.forEach(r => { const k = r.c[g] || "Not recorded"; if (!sets.has(k)) sets.set(k, new Set()); sets.get(k).add(id < 0 ? r.n : r.c[id]); });
    let list = [...sets].map(([name, v]) => ({ name, n: v.size })).sort((a, b) => b.n - a.n);
    if (!list.length) return null;
    const cutAt = 8, more = list.length - cutAt;
    list = list.slice(0, cutAt);
    const max = Math.max(...list.map(x => x.n), SMALL);
    return { svg: rows(w, list.map(x => x.n < SMALL ? { name: x.name, value: "Fewer than 11" }
      : { name: x.name, value: C.fmt(x.n), share: x.n / max, tip: `${x.name}: ${x.n}` }), p, TITLES.groups),
      note: `${id < 0 ? "Records" : "People"} by ${s.groupCol}.${more > 0 ? ` ${more} smaller groups aren't shown.` : ""} Someone who appears in two groups is counted in both.` };
  }

  const draw = { goals, budget, months, groups };
  const api = { PRINT, TITLES, chart: (name, s, f, w, p) => draw[name] ? draw[name](s, f, w, p) : null };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Charts = api;
})(typeof self !== "undefined" ? self : this);
