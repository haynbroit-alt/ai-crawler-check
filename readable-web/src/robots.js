// robots.txt reading for Readable Web. Pure functions, no network. Shared by the Worker,
// the collector (scripts/collect.mjs) and the tests.
//
// What is implemented:
// - RFC 9309 groups, longest-match Allow/Disallow, "*" and "$" in paths.
// - Lines other than user-agent / allow / disallow / content-signal / content-usage do not split
//   a run of user-agent lines (RFC 9309 says unknown records are ignored).
// - Policy tokens of draft-kelley-aipref-training-preference-signal-01 (User-agent:
//   __usage_ai-training). A "*" group never applies to a policy token.
// - Content-Signal lines (Cloudflare Content Signals Policy, 2025-09-24).
// - Content-Usage rules (draft-ietf-aipref-attach-05, vocabulary draft-ietf-aipref-vocab-08).

export const USAGE_TOKEN_TRAINING = "__usage_ai-training";
const POLICY_PREFIX = "__usage_";

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let cur = null;
  let inAgentRun = false;
  let lines = 0;
  if (typeof text !== "string") text = "";
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (const raw of text.split(/\r\n|\r|\n/)) {
    if (++lines > 50000) break;
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !inAgentRun) {
        cur = { agents: [], rules: [], signals: [], usages: [] };
        groups.push(cur);
      }
      if (val) cur.agents.push(val.toLowerCase());
      inAgentRun = true;
    } else if (key === "allow" || key === "disallow") {
      if (cur) cur.rules.push({ type: key, path: val });
      inAgentRun = false;
    } else if (key === "content-signal") {
      if (cur) { cur.signals.push(val); inAgentRun = false; }
    } else if (key === "content-usage") {
      if (cur) { cur.usages.push(val); inAgentRun = false; }
    } else if (key === "sitemap") {
      sitemaps.push(val);
    }
    // any other record (crawl-delay, host, ...) is ignored and does not end a user-agent run
  }
  return { groups, sitemaps };
}

// Does a robots.txt path pattern match a URL path? "*" matches any run of characters, a final
// "$" anchors the end, otherwise the pattern only has to match the beginning of the path.
// Two-pointer matching, no regular expression: the time is bounded by pattern x path, so a
// hostile pattern cannot stall the reader.
export function matchPattern(pattern, path) {
  let pat = pattern;
  const anchored = pat.endsWith("$");
  if (anchored) pat = pat.slice(0, -1);
  else pat += "*";
  let p = 0, s = 0, star = -1, mark = 0;
  while (s < path.length) {
    if (p < pat.length && pat[p] === "*") { star = p++; mark = s; }
    else if (p < pat.length && pat[p] === path[s]) { p++; s++; }
    else if (star >= 0) { p = star + 1; s = ++mark; }
    else return false;
  }
  while (p < pat.length && pat[p] === "*") p++;
  return p === pat.length;
}

// Longest match wins; Allow wins ties (RFC 9309 2.2.2). An empty Disallow matches nothing.
export function evaluate(rules, path) {
  let best = null;
  for (const r of rules) {
    if (r.path === "") continue;
    if (!r.path.startsWith("/") && !r.path.startsWith("*")) continue;
    if (!matchPattern(r.path, path)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.type === "allow")) best = { len, type: r.type, path: r.path };
  }
  return {
    allowed: !best || best.type === "allow",
    rule: best ? `${best.type === "allow" ? "Allow" : "Disallow"}: ${best.path}` : null,
  };
}

export const isPolicyToken = (token) => String(token).toLowerCase().startsWith(POLICY_PREFIX);

// Rules that apply to a product token: the groups naming it, else the "*" groups.
// Policy tokens never fall back to "*".
export function groupFor(parsed, token) {
  const t = String(token).toLowerCase();
  const exact = parsed.groups.filter((g) => g.agents.includes(t));
  if (exact.length) return { matched: t, rules: exact.flatMap((g) => g.rules), groups: exact };
  if (isPolicyToken(t)) return { matched: null, rules: [], groups: [] };
  const star = parsed.groups.filter((g) => g.agents.includes("*"));
  if (star.length) return { matched: "*", rules: star.flatMap((g) => g.rules), groups: star };
  return { matched: null, rules: [], groups: [] };
}

export function verdictFor(parsed, token, path = "/") {
  const g = groupFor(parsed, token);
  const e = evaluate(g.rules, path);
  return { token, matched_group: g.matched, allowed: e.allowed, rule: e.rule };
}

// "search=yes, ai-train=no" -> { search: "yes", "ai-train": "no" }. Unknown keys are kept,
// values other than yes/no are dropped.
export function parseContentSignal(value) {
  const out = {};
  for (const part of String(value).split(",")) {
    const m = part.trim().match(/^([a-z][a-z0-9-]*)\s*=\s*(yes|no)$/i);
    if (m) out[m[1].toLowerCase()] = m[2].toLowerCase();
  }
  return out;
}

// "train-ai=n" or "/path/ train-ai=y, search=n" -> { path, prefs: { "train-ai": "n" } }.
// Follows the vocabulary draft: only bare y / n count; a key repeated with a different or an
// invalid value becomes unknown and is dropped.
export function parseContentUsage(value) {
  let v = String(value).trim();
  let path = "/";
  const pm = v.match(/^([/*]\S*)\s+(.*)$/);
  if (pm) { path = pm[1]; v = pm[2]; }
  const seen = {};
  for (const part of v.split(",")) {
    const item = part.trim();
    if (!item) continue;
    const m = item.match(/^([a-z*][a-z0-9_.*-]*)(?:;[^=]*)?(?:=(.*))?$/);
    if (!m) continue;
    const key = m[1];
    const val = m[2] === undefined ? null : m[2].split(";")[0].trim();
    seen[key] = val === "y" || val === "n" ? val : "invalid";
  }
  const prefs = {};
  for (const [k, val] of Object.entries(seen)) if (val !== "invalid") prefs[k] = val;
  return { path, prefs };
}

// Everything the Atlas records about one robots.txt, for the path "/".
// named[token]: 1 = "/" disallowed for that named group, 2 = "/" allowed but the group has at
// least one effective Disallow (partial block), 0 = named with no effective Disallow.
export function summarize(text, { maxNamed = 600 } = {}) {
  const parsed = parseRobots(text);
  const named = {};
  let starBlocksHome = false;
  let starHasGroup = false;
  const tokens = new Set();
  for (const g of parsed.groups) for (const a of g.agents) tokens.add(a);
  for (const t of tokens) {
    if (t === "*") {
      starHasGroup = true;
      starBlocksHome = !verdictFor(parsed, "*", "/").allowed;
      continue;
    }
    if (Object.keys(named).length >= maxNamed) continue;
    const g = groupFor(parsed, t);
    const home = evaluate(g.rules, "/");
    const anyDisallow = g.rules.some((r) => r.type === "disallow" && r.path !== "");
    named[t] = !home.allowed ? 1 : anyDisallow ? 2 : 0;
  }
  const signals = {};
  const usages = {};
  for (const g of parsed.groups) {
    if (!g.agents.includes("*")) continue;
    for (const s of g.signals) Object.assign(signals, parseContentSignal(s));
    for (const u of g.usages) {
      const cu = parseContentUsage(u);
      if (cu.path === "/" || cu.path === "/*" || cu.path === "*") Object.assign(usages, cu.prefs);
    }
  }
  const anySignalLine = parsed.groups.some((g) => g.signals.length > 0);
  const anyUsageLine = parsed.groups.some((g) => g.usages.length > 0);
  let usageTraining = null;
  if (tokens.has(USAGE_TOKEN_TRAINING)) usageTraining = verdictFor(parsed, USAGE_TOKEN_TRAINING, "/").allowed ? "y" : "n";
  return {
    groups: parsed.groups.length,
    named_tokens: tokens.size - (starHasGroup ? 1 : 0),
    star_group: starHasGroup,
    star_blocks_home: starBlocksHome,
    named,
    usage_ai_training: usageTraining,
    content_signal: anySignalLine ? signals : null,
    content_usage: anyUsageLine ? usages : null,
    sitemaps: parsed.sitemaps.length,
  };
}

// Verdict for a bot from a summary (no need to keep the robots.txt text):
// "blocked" | "partial" | "allowed", and where the answer comes from.
export function verdictFromSummary(sum, token) {
  const t = String(token).toLowerCase();
  if (sum.named && Object.prototype.hasOwnProperty.call(sum.named, t)) {
    const v = sum.named[t];
    return { state: v === 1 ? "blocked" : v === 2 ? "partial" : "allowed", by: "named" };
  }
  if (isPolicyToken(t)) return { state: "unstated", by: null };
  if (sum.star_blocks_home) return { state: "blocked", by: "*" };
  return { state: "allowed", by: sum.star_group ? "*" : null };
}

// How a fetch result is read (RFC 9309 2.3.1): which answers give us a definite reading.
export function classifyFetch(status, contentType, bodyStart) {
  if (status === null || status === undefined) return "network_error";
  if (status >= 200 && status < 300) {
    const ct = String(contentType || "").toLowerCase();
    if (ct.includes("text/html") || /^\s*<(!doctype|html|head|body)/i.test(String(bodyStart || "").slice(0, 400))) return "html_not_robots";
    return "parsed";
  }
  if (status === 404 || status === 410) return "no_file";
  if (status === 401 || status === 403 || status === 429) return "access_denied";
  if (status >= 400 && status < 500) return "other_4xx";
  return "server_error";
}

// A reading is "definite" when we know what a crawler would be told: a parsed file, or no file.
export const isDefinite = (kind) => kind === "parsed" || kind === "no_file" || kind === "html_not_robots";

export function normalizeHost(input) {
  if (!input || typeof input !== "string") return null;
  let s = input.trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^[^@]*@/, "").replace(/:\d+$/, "").replace(/\.$/, "");
  if (s.length > 253 || !/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(s)) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(s)) return null;
  return s;
}
