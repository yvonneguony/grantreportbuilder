/* Two ways to reach Claude: the viewer's own account when this runs as a
   Claude artifact, or an API key when it is hosted anywhere else. */
(function (root) {
  "use strict";
  const MODEL = "claude-sonnet-5-6";
  const inClaude = !!(root.claude && root.claude.use);
  let sample = null;
  const CUT = "The reply was cut short. Try again with less text or fewer questions.";

  root.Claude = {
    inClaude,
    // What this view can do through the viewer's Claude account.
    async connect() {
      if (!inClaude) return { ask: false, search: false };
      sample = await root.claude.use("sample").catch(() => null);
      const limits = sample ? await sample.limits().catch(() => ({})) : {};
      return { ask: !!sample, search: !!limits.webSearch };
    },
    // Returns { text, sources }. Sources are pages found by a web search.
    async ask(prompt, key, search) {
      if (sample) {
        const r = await sample(prompt, search ? { cache: false, webSearch: true } : { cache: false });
        if (r.truncated) throw new Error(CUT);
        return { text: r.text, sources: r.sources || [] };
      }
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model: MODEL, max_tokens: 12000, messages: [{ role: "user", content: prompt }],
          ...(search ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 6 }] } : {}) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body.error && body.error.message) || "Claude returned error " + res.status);
      if (body.stop_reason === "max_tokens") throw new Error(CUT);
      return {
        text: body.content.filter(b => b.type === "text").map(b => b.text).join(""),
        sources: body.content.filter(b => b.type === "web_search_tool_result" && Array.isArray(b.content)).flatMap(b => b.content.map(x => ({ url: x.url, title: x.title }))),
      };
    },
  };
})(self);
