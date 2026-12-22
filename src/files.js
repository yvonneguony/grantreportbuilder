/* Reads grant documents (PDF, Word, text) and writes Word and PowerPoint files.
   The libraries load only when they are needed. */
(function (root) {
  "use strict";
  const C = root.Core, loaded = {};
  const LIB = {
    pdf: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
    pdfWorker: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
    zip: "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
    docx: "https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js",
    pptx: "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js",
  };
  const load = name => loaded[name] = loaded[name] || new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = LIB[name]; s.onload = ok;
    s.onerror = () => { delete loaded[name]; no(new Error("A file tool couldn't load. Check your connection and try again.")); };
    document.head.append(s);
  });

  async function readDocument(file) {
    const buf = await file.arrayBuffer(), ext = file.name.toLowerCase().split(".").pop();
    if (ext === "pdf") {
      await load("pdf"); await load("pdfWorker");
      const pdf = await root.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
      let out = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const items = (await (await pdf.getPage(i)).getTextContent()).items;
        out += items.map(t => t.str + (t.hasEOL ? "\n" : "")).join("") + "\n";
      }
      if (out.trim().length < 40) throw new Error("That PDF is a scan with no text in it. Paste the text instead.");
      return out;
    }
    if (ext === "docx") {
      await load("zip");
      const zip = await root.JSZip.loadAsync(buf), part = zip.file("word/document.xml");
      if (!part) throw new Error("That Word file couldn't be read. Paste the text instead.");
      const xml = new DOMParser().parseFromString(await part.async("string"), "application/xml");
      return [...xml.getElementsByTagName("w:p")].map(p => (p.getElementsByTagName("w:numPr").length ? "- " : "")
        + [...p.getElementsByTagName("w:t")].map(t => t.textContent).join("")).join("\n");
    }
    if (["txt", "md"].includes(ext)) return new TextDecoder().decode(buf);
    throw new Error("Use a PDF, .docx or .txt file, or paste the text.");
  }

  async function png(svg) {
    const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg).map(Number), img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL("image/png"), w, h };
  }
  const chart = async (name, s, f, w) => {
    const c = root.Charts.chart(name, s, f, w, root.Charts.PRINT);
    return c && { ...(await png(c.svg)), note: c.note, title: root.Charts.TITLES[name] };
  };
  const DRAFT = "DRAFT: not ready to send. Some parts still need review.";

  async function word(s, f, placed, ready) {
    await load("docx");
    const D = root.docx, kids = [];
    const p = (t, o = {}) => new D.Paragraph({ spacing: { after: 140, line: 290 }, ...o, children: [new D.TextRun({ text: t, ...(o.run || {}) })] });
    kids.push(new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: [new D.TextRun(s.grant || "Grant report")] }),
      p(`${s.org}, for ${s.funder}`), ...(f.facts.PERIOD ? [p(f.facts.PERIOD.text, { run: { color: "53625E" } })] : []));
    if (!ready) kids.push(p(DRAFT, { run: { bold: true, color: "B3321B" } }));
    for (let i = 0; i < s.questions.length; i++) {
      kids.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [new D.TextRun(s.questions[i].q)] }));
      C.plainText(s.answers[i] || "", f).split(/\n+/).filter(Boolean).forEach(t => kids.push(p(t)));
      for (const name of placed[i] || []) {
        const c = await chart(name, s, f, 620);
        if (!c) continue;
        kids.push(p(c.title, { keepNext: true, spacing: { before: 200, after: 100 }, run: { bold: true } }),
          new D.Paragraph({ keepNext: true, children: [new D.ImageRun({ data: Uint8Array.from(atob(c.data.split(",")[1]), x => x.charCodeAt(0)),
            transformation: { width: 600, height: Math.round(600 * c.h / c.w) }, altText: { title: c.title, description: c.title, name: c.title } })] }),
          p(c.note, { run: { size: 18, color: "53625E" } }));
      }
    }
    const head = (size, before) => ({ run: { font: "Calibri", size, bold: true, color: "00463C" }, paragraph: { spacing: { before, after: 100 }, keepNext: true } });
    const doc = new D.Document({
      title: s.grant, creator: s.org,
      styles: { default: { document: { run: { font: "Calibri", size: 22 } }, title: head(44, 0), heading1: head(27, 300) } },
      sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } }, children: kids }],
    });
    return D.Packer.toBlob(doc);
  }

  async function deck(s, f, ready) {
    await load("pptx");
    const P = new root.PptxGenJS(), G = "00463C", ink = "14211E", on = root.Plan.chartsFor(s.level);
    P.layout = "LAYOUT_WIDE"; P.title = s.grant;
    P.defineSlideMaster({ title: "OPEN", background: { color: G }, objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.1, w: 11.7, h: 1.5, fontFace: "Calibri", fontSize: 48, bold: true, color: "FFFFFF", align: "left", valign: "bottom" }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 3.8, w: 11.7, h: 1.6, fontFace: "Calibri", fontSize: 22, color: "E6F5C8", align: "left", valign: "top" }, text: "" } }] });
    const body = (name, w) => P.defineSlideMaster({ title: name, background: { color: "FFFFFF" }, objects: [
      { rect: { x: 0, y: 0, w: 13.33, h: 0.22, fill: { color: G } } },
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 0.55, w: 11.7, h: 1.0, fontFace: "Calibri", fontSize: 34, bold: true, color: G, align: "left", valign: "middle" }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 1.9, w, h: 4.7, fontFace: "Calibri", fontSize: 26, color: ink, align: "left", valign: "top" }, text: "" } }],
      slideNumber: { x: 12.3, y: 6.95, fontFace: "Calibri", fontSize: 12, color: "53625E" } });
    body("WORDS", 11.2); body("SPLIT", 4.6);
    P.defineSlideMaster({ title: "CHART", background: { color: "FFFFFF" }, objects: [
      { rect: { x: 0, y: 0, w: 13.33, h: 0.22, fill: { color: G } } },
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 0.55, w: 11.7, h: 1.0, fontFace: "Calibri", fontSize: 34, bold: true, color: G, align: "left", valign: "middle" }, text: "" } }],
      slideNumber: { x: 12.3, y: 6.95, fontFace: "Calibri", fontSize: 12, color: "53625E" } });

    const t = P.addSlide({ masterName: "OPEN" });
    t.addText(s.grant || "Our program", { placeholder: "title" });
    t.addText([`${s.org}, for ${s.funder}`, f.facts.PERIOD && f.facts.PERIOD.text, !ready && DRAFT].filter(Boolean).join("\n"), { placeholder: "body" });
    for (const x of s.slides) {
      const words = x.points.length > 0;
      const c = on.includes(x.chart) ? await chart(x.chart, s, f, words ? 480 : 760) : null;
      const page = P.addSlide({ masterName: c ? (words ? "SPLIT" : "CHART") : "WORDS" });
      page.addText(C.plainText(x.title, f), { placeholder: "title" });
      if (words) page.addText(x.points.map(b => ({ text: C.plainText(b, f), options: { breakLine: true, paraSpaceAfter: 12 } })), { placeholder: "body", fit: "shrink" });
      if (c) {
        const X = words ? 5.8 : 0.8, W = words ? 6.7 : 11.7, k = Math.min(W / c.w, 4.5 / c.h);
        page.addImage({ data: c.data, x: X, y: 1.9, w: c.w * k, h: c.h * k, altText: c.title });
        page.addText(c.note, { x: X, y: 1.9 + c.h * k + 0.1, w: W, h: 0.5, margin: 0, fontFace: "Calibri", fontSize: 13, color: "53625E", valign: "top" });
      }
    }
    return P.write({ outputType: "blob" });
  }

  root.Files = { readDocument, word, deck };
})(self);
