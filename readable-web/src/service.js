// The eight operations of Readable Web. The web pages, the JSON API and the MCP server all call
// these same functions, so a person and an agent always get the same answer.
import { buildPolicy } from "./policy.js";
import { explainRobots } from "./explain.js";
import { liveCheck, atlasLookup } from "./check.js";
import { identify } from "./identify.js";
import { labReport } from "./lab.js";
import { BOTS, ROLE_LABEL, SIGNALS } from "./bots.js";

export class InputError extends Error {}
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" || typeof v === "boolean" ? String(v).slice(0, max) : "");

export const TOOLS = [
  {
    name: "build_ai_policy",
    title: "Build an AI policy for robots.txt",
    description: "Writes the robots.txt lines that state a website's AI policy from three yes/no choices (AI training, AI answers and AI search, fetch on a user's request). Covers per-crawler rules, the shared __usage_ai-training token, Content-Signal and Content-Usage. Can merge with an existing robots.txt without changing the owner's lines, and returns a self-check of the result.",
    inputSchema: { type: "object", properties: { training: { type: "string", enum: ["yes", "no"], description: "Allow use of the site for AI model training. Default: no." }, answers: { type: "string", enum: ["yes", "no"], description: "Allow AI answer and AI search crawlers. Default: yes." }, user: { type: "string", enum: ["yes", "no"], description: "Allow assistants to fetch a page when a person asks. Default: yes." }, existing: { type: "string", description: "The site's current robots.txt, if any. Its lines are kept." } }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "explain_robots_txt",
    title: "Explain a robots.txt for AI crawlers",
    description: "Reads a robots.txt text and says, for each documented AI crawler, whether it may read a given path (default /), which rule decides it, and which AI preference signals the file declares.",
    inputSchema: { type: "object", properties: { robots_txt: { type: "string", description: "The content of the robots.txt file." }, path: { type: "string", description: "Path to evaluate. Default: /" } }, required: ["robots_txt"], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "check_site",
    title: "Check a site live",
    description: "Fetches the robots.txt and llms.txt of a public website now and explains what it tells each AI crawler. Says so plainly when the site refused or did not answer.",
    inputSchema: { type: "object", properties: { site: { type: "string", description: "Domain name, for example wikipedia.org" }, path: { type: "string", description: "Path to evaluate. Default: /" } }, required: ["site"], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "identify_bot",
    title: "Identify a bot from a user agent",
    description: "Finds which known crawler, AI agent or tool a user-agent string or an access-log line claims to be: operator, purpose, documentation, and the robots.txt lines to refuse it.",
    inputSchema: { type: "object", properties: { user_agent: { type: "string", description: "A user-agent string or a log line." } }, required: ["user_agent"], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_atlas_site",
    title: "Atlas snapshot of a site",
    description: "Returns the dated Atlas reading of one of the most visited websites: state for 17 crawlers on the home page, AI preference signals, HTTP status and time of the reading.",
    inputSchema: { type: "object", properties: { site: { type: "string", description: "Domain name, for example nytimes.com" } }, required: ["site"], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_atlas_stats",
    title: "Atlas statistics",
    description: "Measured statistics on what the most visited websites tell AI crawlers: for the world top 10,000 by default, or for one sample (for example cc-fr, cc-jp, tld-gov, top1k). Without a valid set, also lists the available samples.",
    inputSchema: { type: "object", properties: { set: { type: "string", description: "Sample key. Default: top10k" } }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_bots",
    title: "Crawlers and signals",
    description: "Lists the AI crawlers Readable Web reports on (operator, purpose, operator documentation) and the four robots.txt AI preference signals with who says they honor each, with sources and dates.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_lab",
    title: "Hypotheses and results",
    description: "Returns the pre-registered hypotheses of the Readable Web experiment with their measures and verdicts (CONFIRMED, REFUTED, PENDING).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const cite = (d) => ({ source: "Readable Web Atlas", collected: d.stats.collected_paris, license: d.stats.license, method: "/about" });

export function atlasStats(d, set) {
  const key = set && Object.prototype.hasOwnProperty.call(d.stats.sets, set) ? set : null;
  if (set && !key) throw new InputError(`Unknown sample "${str(set, 40)}". Available: ${Object.keys(d.stats.sets).join(", ")}`);
  const k = key || "top10k";
  const out = { set: k, ...d.stats.sets[k], ...cite(d) };
  if (!key) {
    out.samples = Object.fromEntries(Object.entries(d.stats.sets).map(([s, v]) => [s, v.label]));
    out.most_closed_out_names = d.stats.top_blocked_tokens.slice(0, 25);
    out.country_gptbot = d.stats.country_gptbot;
    out.files = d.stats.files;
  }
  return out;
}

export const listBots = () => ({
  crawlers: BOTS.map((b) => ({ token: b.token, operator: b.operator, role: b.role, role_label: ROLE_LABEL[b.role], product: b.product, documentation: b.doc, documentation_opened: b.checked, ...(b.note ? { note: b.note } : {}) })),
  signals: SIGNALS,
});

// d: { stats, results, loadShard(key), counters(), fetchImpl }
export async function runTool(name, args, d) {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "build_ai_policy":
      return buildPolicy({ training: a.training, answers: a.answers, user: a.user, existing: typeof a.existing === "string" ? a.existing : "" });
    case "explain_robots_txt":
      if (typeof a.robots_txt !== "string") throw new InputError("robots_txt is required: send the content of the file as text.");
      return explainRobots(a.robots_txt, { path: a.path });
    case "check_site": {
      const r = d.liveCheck ? await d.liveCheck(str(a.site, 300), str(a.path, 500) || "/") : await liveCheck(str(a.site, 300), { fetchImpl: d.fetchImpl, path: str(a.path, 500) || "/" });
      if (r.error) throw new InputError(r.message);
      const at = await atlasLookup(r.site, d.loadShard, d.stats.columns);
      r.in_atlas = Boolean(at.found);
      return r;
    }
    case "identify_bot":
      if (!str(a.user_agent, 10).trim()) throw new InputError("user_agent is required: send a user-agent string or a log line.");
      return identify(str(a.user_agent, 4000));
    case "get_atlas_site": {
      const at = await atlasLookup(str(a.site, 300), d.loadShard, d.stats.columns);
      if (at.error) throw new InputError(at.message);
      if (!at.found) return { found: false, site: at.host, message: "This site is not in the Atlas snapshot. Use check_site for a live reading." };
      return { found: true, site: at.host, ...at.row, ...cite(d) };
    }
    case "get_atlas_stats":
      return atlasStats(d, a.set);
    case "list_bots":
      return listBots();
    case "get_lab":
      return { first_committed: "2026-12-05 00:32 Europe/Paris", hypotheses: labReport(d.results, await d.counters()) };
    default:
      throw new InputError(`Unknown tool: ${str(name, 60)}`);
  }
}
