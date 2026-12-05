// The Lab: every hypothesis of HYPOTHESES.md with its live measure. The wording of each
// hypothesis is copied from HYPOTHESES.md (first commit 2026-12-05 00:32 Europe/Paris, before
// any data was collected and before anything was online). Results never rewrite a hypothesis.
//
// c(label, cls) returns a counter summed over all days. cls: "browser", "script", "agent" or
// undefined for all classes together.

const pctOf = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

export const HYPOTHESES = [
  { id: "A1", block: "Atlas", text: "Fewer than 1% of top-10,000 origins with a readable robots.txt declare the __usage_ai-training policy token.", false_if: "1% or more do.", data: true },
  { id: "A2", block: "Atlas", text: "More than 15% of top-10,000 origins with a readable robots.txt block GPTBot from their home page (by a group naming it or by a * group).", false_if: "15% or fewer do.", data: true },
  { id: "A3", block: "Atlas", text: "Content-Signal lines are declared by more top-10,000 origins than the __usage_ai-training token.", false_if: "The token is equal or ahead.", data: true },
  { id: "A4", block: "Atlas", text: "The share of origins blocking GPTBot differs by at least a factor of 3 between the highest and the lowest of the 32 country samples.", false_if: "The ratio is below 3.", data: true },
  { id: "A5", block: "Atlas", text: "Among top-10,000 origins that block GPTBot by name, fewer than half also block OAI-SearchBot by name or by *. In words: most sites that refuse training do not refuse AI search.", false_if: "Half or more do.", data: true },
  { id: "A6", block: "Atlas", text: "Fewer than 10% of top-10,000 origins serve a valid /llms.txt.", false_if: "10% or more do.", data: true },
  {
    id: "A7", block: "Atlas", text: "With no outreach at all, the dataset files are downloaded at least 50 times in the 30 days after launch, and at least one independent page links to or cites the data.", false_if: "Fewer than 10 downloads and no citation found after 30 days.",
    measure: (c) => ({ text: `${c("data_download")} dataset downloads so far (${c("data_download", "browser")} from browsers). Citations are searched by hand at day 30.`, verdict: "PENDING" }),
  },
  {
    id: "B1", block: "AI Policy Builder", text: "Once 100 browser visits have reached the builder, at least 30% of them copy or download a generated policy.", false_if: "Under 10%.",
    measure: (c) => {
      const v = c("page_policy", "browser"), a = c("policy_copy", "browser") + c("policy_download", "browser");
      return { text: `${v} browser visits, ${a} copies or downloads${v ? ` (${pctOf(a, v)}%)` : ""}. Needs 100 visits.`, verdict: v < 100 ? "PENDING" : a / v >= 0.3 ? "CONFIRMED" : a / v < 0.1 ? "REFUTED" : "INCONCLUSIVE" };
    },
  },
  {
    id: "C1", block: "Bot ID", text: "At least 50 identifications in the 30 days after launch, with no outreach.", false_if: "Fewer than 10.",
    measure: (c) => ({ text: `${c("bot_identify")} identifications so far (${c("bot_identify", "browser")} from browsers). Judged 30 days after launch.`, verdict: "PENDING" }),
  },
  {
    id: "D1", block: "Site check", text: "Live checks outnumber Atlas lookups: people care more about their own site than about famous sites.", false_if: "Atlas lookups are the majority after 200 uses in total.",
    measure: (c) => {
      const l = c("check_live", "browser"), a = c("atlas_lookup", "browser");
      return { text: `${l} live checks of sites outside the Atlas and ${a} lookups of Atlas sites, from browsers. Needs 200 in total.`, verdict: l + a < 200 ? "PENDING" : l > a ? "CONFIRMED" : "REFUTED" };
    },
  },
  {
    id: "E1", block: "Agent layer", text: "Within 30 days of the MCP endpoint being listed in a public registry (a human-side step), at least one MCP client that is not ours completes initialize, and tools are called at least 100 times.", false_if: "No outside initialize after 30 days.",
    measure: (c) => ({ text: `${c("mcp_initialize")} MCP initialize calls and ${c("mcp_tool_call")} tool calls so far, our own tests included. ${c("api_call")} JSON API calls. The endpoint is not listed in a registry yet.`, verdict: "PENDING" }),
  },
  {
    id: "F1", block: "Game", text: "Once 50 games have been started, at least 50% are finished and at least 10% of finished games use the share button.", false_if: "Completion is under 25% or sharing is under 3%.",
    measure: (c) => {
      const s = c("game_start", "browser"), f = c("game_finish", "browser"), sh = c("game_share", "browser");
      let verdict = "PENDING";
      if (s >= 50) verdict = f / s >= 0.5 && f && sh / f >= 0.1 ? "CONFIRMED" : f / s < 0.25 || (f && sh / f < 0.03) ? "REFUTED" : "INCONCLUSIVE";
      return { text: `${s} games started, ${f} finished${s ? ` (${pctOf(f, s)}%)` : ""}, ${sh} shared. Needs 50 starts.`, verdict };
    },
  },
  {
    id: "G1", block: "Lab", text: "At least 5% of browser visits to the home page also open the lab page. People want to see the proof.", false_if: "Under 1% after 500 home visits.",
    measure: (c) => {
      const h = c("page_home", "browser"), l = c("page_lab", "browser");
      return { text: `${h} home page visits and ${l} lab page visits from browsers${h ? ` (${pctOf(l, h)}%)` : ""}. Needs 500 home visits.`, verdict: h < 500 ? "PENDING" : l / h >= 0.05 ? "CONFIRMED" : l / h < 0.01 ? "REFUTED" : "INCONCLUSIVE" };
    },
  },
  { id: "H1", block: "Community", text: "Within 60 days and with no solicitation, at least one issue or pull request is opened by someone outside the project.", false_if: "None after 60 days.", measure: () => ({ text: "Counted by hand on the public repository at day 60.", verdict: "PENDING" }) },
  {
    id: "I1", block: "Paid offer", text: "At least 2% of browser users who see a tool result click through to the offer.", false_if: "Under 0.5% after 500 tool uses.",
    measure: (c) => {
      const uses = c("policy_build", "browser") + c("bot_identify", "browser") + c("check_live", "browser") + c("atlas_lookup", "browser");
      const k = c("cta_offer", "browser");
      return { text: `${uses} tool results shown to browsers, ${k} clicks to the offer${uses ? ` (${pctOf(k, uses)}%)` : ""}. Needs 500 tool uses.`, verdict: uses < 500 ? "PENDING" : k / uses >= 0.02 ? "CONFIRMED" : k / uses < 0.005 ? "REFUTED" : "INCONCLUSIVE" };
    },
  },
  { id: "I2", block: "Paid offer", text: "A first paid order attributed to this path within 60 days of the link going live.", false_if: "None. Payment and delivery are handled by a human, not by this project's code.", measure: () => ({ text: "Reported by the human side. No order recorded here.", verdict: "PENDING" }) },
  { id: "J1", block: "Content", text: "A post built on one measured, surprising number gets more link clicks per view than a post with general advice, when the human side publishes both.", false_if: "It does not.", measure: () => ({ text: "No post published yet. Publishing is done by a human.", verdict: "PENDING" }) },
];

function dataResult(id, r) {
  if (!r) return { text: "Not measured yet.", verdict: "PENDING" };
  const t = {
    A1: () => `${r.count} of ${r.of} origins (${r.value_pct}%).`,
    A2: () => `${r.count} of ${r.of} origins (${r.value_pct}%).`,
    A3: () => `Content-Signal: ${r.content_signal} origins. __usage_ai-training: ${r.usage_token} origins.`,
    A4: () => `Highest: ${r.highest?.label} with ${r.highest?.share}% (${r.highest?.blocked} of ${r.highest?.definite}). Lowest: ${r.lowest?.label} with ${r.lowest?.share}% (${r.lowest?.blocked} of ${r.lowest?.definite}). Ratio: ${r.ratio ?? "not defined (lowest is zero)"}.`,
    A5: () => `${r.count} of ${r.of} origins (${r.value_pct}%).`,
    A6: () => `${r.count} of ${r.of} origins (${r.value_pct}%).`,
  }[id];
  return { text: t ? t() : "", verdict: r.verdict };
}

// results: the frozen file data/results-first-collection.json. counters: rows { label, cls, n }.
export function labReport(results, counters) {
  const rows = counters || [];
  const c = (label, cls) => rows.filter((r) => r.label === label && (cls === undefined || r.cls === cls)).reduce((s, r) => s + Number(r.n || 0), 0);
  return HYPOTHESES.map((h) => {
    const res = h.data ? dataResult(h.id, results?.hypotheses?.[h.id]) : counters ? h.measure(c) : { text: "Counters are not available right now.", verdict: "PENDING" };
    return { id: h.id, block: h.block, hypothesis: h.text, false_if: h.false_if, kind: h.data ? "measured once on the data" : "live counter", measure: res.text, verdict: res.verdict, ...(h.data ? { measured_on: results?.collected_paris || results?.collected } : {}) };
  });
}
