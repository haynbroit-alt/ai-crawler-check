// Core logic of AI Crawler Access Check (AnswerRank team). Shared by the Worker and the seed script.
export const TOOL_VERSION = "1.0.0";
export const CHECKER_UA = "AnswerRankCrawlerCheck/1.0 (+https://ai-crawler-check.lasto.workers.dev/about)";

// role: "answers" = feeds an AI answer/search index; "training" = model training or a training opt-out token;
// "user" = fetches a page when a person asks the assistant; "search" = classic web search index (also used by AI features).
export const BOTS = [
  { token: "OAI-SearchBot", operator: "OpenAI", role: "answers", product: "ChatGPT search", doc: "https://platform.openai.com/docs/bots" },
  { token: "ChatGPT-User", operator: "OpenAI", role: "user", product: "ChatGPT (user-triggered fetch)", doc: "https://platform.openai.com/docs/bots" },
  { token: "GPTBot", operator: "OpenAI", role: "training", product: "OpenAI model training", doc: "https://platform.openai.com/docs/bots" },
  { token: "Claude-SearchBot", operator: "Anthropic", role: "answers", product: "Claude search", doc: "https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler" },
  { token: "Claude-User", operator: "Anthropic", role: "user", product: "Claude (user-triggered fetch)", doc: "https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler" },
  { token: "ClaudeBot", operator: "Anthropic", role: "training", product: "Anthropic model training", doc: "https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler" },
  { token: "PerplexityBot", operator: "Perplexity", role: "answers", product: "Perplexity search index", doc: "https://docs.perplexity.ai/guides/bots" },
  { token: "Perplexity-User", operator: "Perplexity", role: "user", product: "Perplexity (user-triggered fetch)", doc: "https://docs.perplexity.ai/guides/bots" },
  { token: "Googlebot", operator: "Google", role: "search", product: "Google Search, incl. AI Overviews and AI Mode", doc: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers" },
  { token: "Google-Extended", operator: "Google", role: "training", product: "Gemini training and grounding opt-out token", doc: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers" },
  { token: "Bingbot", operator: "Microsoft", role: "search", product: "Bing, incl. Copilot answers", doc: "https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0" },
  { token: "Applebot", operator: "Apple", role: "search", product: "Siri and Spotlight suggestions", doc: "https://support.apple.com/en-us/119829" },
  { token: "Applebot-Extended", operator: "Apple", role: "training", product: "Apple model training opt-out token", doc: "https://support.apple.com/en-us/119829" },
  { token: "DuckAssistBot", operator: "DuckDuckGo", role: "answers", product: "DuckDuckGo AI answers", doc: "https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot" },
  { token: "Amazonbot", operator: "Amazon", role: "answers", product: "Alexa and Amazon AI answers", doc: "https://developer.amazon.com/amazonbot" },
  { token: "meta-externalagent", operator: "Meta", role: "training", product: "Meta AI training and products", doc: "https://developers.facebook.com/docs/sharing/webmasters/web-crawlers" },
  { token: "CCBot", operator: "Common Crawl", role: "training", product: "Common Crawl open web corpus", doc: "https://commoncrawl.org/ccbot" },
];

export function normalizeDomain(input) {
  if (!input || typeof input !== "string") return null;
  let s = input.trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[\/?#]/)[0];
  s = s.replace(/:\d+$/, "").replace(/\.$/, "");
  if (s.length > 253 || !/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(s)) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(s)) return null;
  return s;
}

// ---- robots.txt (RFC 9309) ----
export function parseRobots(text) {
  const groups = []; const sitemaps = [];
  let cur = null; let lastWasAgent = false;
  for (let raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(); const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      if (cur) cur.rules.push({ type: key, path: val });
      lastWasAgent = false;
    } else if (key === "sitemap") {
      sitemaps.push(val); 
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

function patternToRegex(p) {
  let anchored = p.endsWith("$");
  if (anchored) p = p.slice(0, -1);
  const esc = p.split("*").map(s => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + esc + (anchored ? "$" : ""));
}

export function groupFor(parsed, token) {
  const t = token.toLowerCase();
  const exact = parsed.groups.filter(g => g.agents.includes(t));
  if (exact.length) return { matched: token, rules: exact.flatMap(g => g.rules) };
  const star = parsed.groups.filter(g => g.agents.includes("*"));
  if (star.length) return { matched: "*", rules: star.flatMap(g => g.rules) };
  return { matched: null, rules: [] };
}

export function isAllowed(rules, path) {
  let best = null;
  for (const r of rules) {
    if (r.type === "disallow" && r.path === "") continue;
    let re; try { re = patternToRegex(r.path); } catch { continue; }
    if (!re.test(path)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.type === "allow")) best = { len, type: r.type, path: r.path };
  }
  return { allowed: !best || best.type === "allow", rule: best ? `${best.type === "allow" ? "Allow" : "Disallow"}: ${best.path}` : null };
}

async function timedFetch(url, opts = {}, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctrl.signal, headers: { "user-agent": CHECKER_UA, "accept": "text/html,text/plain,*/*", ...(opts.headers || {}) } }); }
  finally { clearTimeout(t); }
}

async function readCapped(res, cap) {
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  if (!reader) return await res.text();
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); size += value.byteLength;
    if (size >= cap) { try { await reader.cancel(); } catch {} break; }
  }
  const all = new Uint8Array(Math.min(size, cap)); let off = 0;
  for (const c of chunks) { const take = Math.min(c.byteLength, all.length - off); all.set(c.subarray(0, take), off); off += take; if (off >= all.length) break; }
  return new TextDecoder("utf-8", { fatal: false }).decode(all);
}

function analyzeHtml(html) {
  const pick = (re) => { const m = html.match(re); return m ? m[1].trim() : null; };
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let metaRobots = null; let canonical = null;
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (/name\s*=\s*["']?robots["']?/i.test(tag)) { const c = tag.match(/content\s*=\s*["']([^"']*)["']/i); if (c) metaRobots = c[1]; }
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    if (/rel\s*=\s*["']?canonical["']?/i.test(tag)) { const h = tag.match(/href\s*=\s*["']([^"']*)["']/i); if (h) canonical = h[1]; }
  }
  const types = new Set();
  const ld = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of ld) {
    for (const m of block.matchAll(/"@type"\s*:\s*(\[[^\]]*\]|"[^"]*")/g)) {
      try { const v = JSON.parse(m[1]); (Array.isArray(v) ? v : [v]).forEach(x => types.add(String(x))); } catch {}
    }
  }
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
  const words = text ? text.split(" ").length : 0;
  return { title: title ? title.slice(0, 200) : null, meta_robots: metaRobots, canonical, jsonld_blocks: ld.length, jsonld_types: [...types].slice(0, 20), visible_words: words };
}

export async function checkDomain(domainInput) {
  const domain = normalizeDomain(domainInput);
  if (!domain) return { ok: false, error: "invalid_domain", message: "Give a public domain name such as example.com." };
  const checked_at = new Date().toISOString();
  const out = { ok: true, domain, checked_at, tool: "AI Crawler Access Check", tool_version: TOOL_VERSION, method: "https://ai-crawler-check.lasto.workers.dev/about" };

  // robots.txt
  const robots = { url: `https://${domain}/robots.txt`, status: null, interpretation: null, bytes: 0, sitemaps: [] };
  let parsed = { groups: [], sitemaps: [] };
  try {
    const r = await timedFetch(robots.url, { redirect: "follow" });
    robots.status = r.status; robots.final_url = r.url || robots.url;
    if (r.ok) {
      const txt = await readCapped(r, 500 * 1024);
      robots.bytes = txt.length;
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      if (ct.includes("text/html") && /<html/i.test(txt.slice(0, 2000))) {
        robots.interpretation = "html_instead_of_robots_treated_as_no_rules";
      } else {
        parsed = parseRobots(txt); robots.interpretation = "parsed";
      }
      robots.sitemaps = parsed.sitemaps.slice(0, 10);
      robots.groups = parsed.groups.length;
    } else if (r.status >= 400 && r.status < 500) {
      robots.interpretation = "unavailable_4xx_all_allowed"; // RFC 9309 2.3.1.3
    } else {
      robots.interpretation = "unreachable_5xx_all_disallowed"; // RFC 9309 2.3.1.4
    }
  } catch (e) {
    robots.interpretation = "unreachable_network_all_disallowed"; robots.error = String(e && e.name || e);
  }
  out.robots_txt = robots;

  const fullBlock = robots.interpretation && robots.interpretation.endsWith("all_disallowed");
  out.bots = BOTS.map(b => {
    if (fullBlock) return { ...b, allowed_home: false, matched_group: null, rule: "robots.txt unreachable (RFC 9309: assume disallowed)" };
    const g = groupFor(parsed, b.token);
    const a = isAllowed(g.rules, "/");
    return { ...b, allowed_home: a.allowed, matched_group: g.matched, rule: a.rule };
  });
  const by = (role) => out.bots.filter(b => b.role === role);
  const cnt = (arr) => ({ allowed: arr.filter(b => b.allowed_home).length, total: arr.length });
  out.summary = {
    answers_and_search: cnt([...by("answers"), ...by("search")]),
    user_triggered: cnt(by("user")),
    training: cnt(by("training")),
    all: cnt(out.bots),
    blocked_tokens: out.bots.filter(b => !b.allowed_home).map(b => b.token),
    named_in_robots: out.bots.filter(b => b.matched_group && b.matched_group !== "*").map(b => b.token),
  };

  // homepage
  const home = { url: `https://${domain}/`, status: null };
  try {
    const r = await timedFetch(home.url, { redirect: "follow" });
    home.status = r.status; home.final_url = r.url || home.url;
    home.x_robots_tag = r.headers.get("x-robots-tag");
    home.content_type = r.headers.get("content-type");
    home.server = r.headers.get("server");
    if ((home.content_type || "").includes("html")) Object.assign(home, analyzeHtml(await readCapped(r, 1500 * 1024)));
    else { try { await r.body?.cancel(); } catch {} }
    const mr = (home.meta_robots || "") + "," + (home.x_robots_tag || "");
    home.noindex = /\b(noindex|none)\b/i.test(mr);
    home.nosnippet = /nosnippet/i.test(mr);
  } catch (e) { home.error = String(e && e.name || e); }
  out.homepage = home;

  // llms.txt (informational only)
  try {
    const r = await timedFetch(`https://${domain}/llms.txt`, { redirect: "follow" }, 5000);
    const ct = (r.headers.get("content-type") || "").toLowerCase();
    let isText = false;
    if (r.ok) { const t = await readCapped(r, 4096); isText = !ct.includes("html") && !/<html/i.test(t.slice(0, 500)); } else { try { await r.body?.cancel(); } catch {} }
    out.llms_txt = { status: r.status, present: r.ok && isText };
  } catch (e) { out.llms_txt = { status: null, present: false, error: String(e && e.name || e) }; }

  out.notes = notesFor(out);
  return out;
}

function notesFor(r) {
  const n = [];
  const s = r.summary;
  if (r.robots_txt.interpretation?.endsWith("all_disallowed")) n.push("Your robots.txt could not be fetched (server error or timeout). Under RFC 9309 crawlers should then assume the whole site is disallowed. Fixing this comes first.");
  const blockedAnswer = r.bots.filter(b => !b.allowed_home && (b.role === "answers" || b.role === "search")).map(b => b.token);
  if (blockedAnswer.length) n.push(`These answer or search crawlers are blocked from your homepage: ${blockedAnswer.join(", ")}. Blocking them can keep your pages out of the matching AI answers.`);
  const blockedTrain = r.bots.filter(b => !b.allowed_home && b.role === "training").map(b => b.token);
  if (blockedTrain.length && !blockedAnswer.length) n.push(`You block training crawlers (${blockedTrain.join(", ")}) but allow the answer crawlers. That is a common, deliberate setup: it does not by itself stop AI search from citing you.`);
  if (r.homepage.noindex) n.push("Your homepage carries noindex (meta robots or X-Robots-Tag). Search engines and AI search built on them will not index it.");
  if (r.homepage.status && r.homepage.status >= 400) n.push(`Our fetch of your homepage got HTTP ${r.homepage.status}. Some firewalls block unknown tools; check that real crawlers are not blocked the same way (this tool cannot see that).`);
  if (typeof r.homepage.visible_words === "number" && r.homepage.status === 200 && r.homepage.visible_words < 80) n.push(`Only ${r.homepage.visible_words} words of text are in the raw HTML. If your content is drawn by JavaScript, some AI crawlers may see an almost empty page.`);
  if (r.homepage.status === 200 && r.homepage.jsonld_blocks === 0) n.push("No JSON-LD structured data on the homepage. It is optional; it helps machines read who you are (Organization) and what you sell.");
  if (!n.length) n.push("No access blocker found for the crawlers we check. Access is only step one: being named in AI answers depends on what is on your pages and what other sites say about you.");
  return n;
}
