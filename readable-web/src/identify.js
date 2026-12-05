// Bot ID: who is behind a user-agent string or an access-log line.
// Three sources, in this order of trust:
//   1. the crawlers Readable Web tracks, each documented by its operator (src/bots.js)
//   2. the community list ai.robots.txt (MIT), not verified by us (data/community-bots.json)
//   3. a short list of well-known non-AI bots and tools, matched by name only
// A user-agent string is a claim made by the client. It can be faked. We say so in every answer.
import { BOTS, ROLE_LABEL } from "./bots.js";
import community from "../data/community-bots.json" with { type: "json" };

const CLASSIC = [
  ["Googlebot", "Google", "Search engine crawler"], ["bingbot", "Microsoft", "Search engine crawler"],
  ["YandexBot", "Yandex", "Search engine crawler"], ["Baiduspider", "Baidu", "Search engine crawler"],
  ["DuckDuckBot", "DuckDuckGo", "Search engine crawler"], ["Slurp", "Yahoo", "Search engine crawler"],
  ["Sogou", "Sogou", "Search engine crawler"], ["SeznamBot", "Seznam", "Search engine crawler"],
  ["Qwantbot", "Qwant", "Search engine crawler"], ["AhrefsBot", "Ahrefs", "SEO tool crawler"],
  ["SemrushBot", "Semrush", "SEO tool crawler"], ["MJ12bot", "Majestic", "SEO tool crawler"],
  ["DotBot", "Moz", "SEO tool crawler"], ["Screaming Frog", "Screaming Frog", "SEO tool crawler"],
  ["facebookexternalhit", "Meta", "Link preview fetcher"], ["Twitterbot", "X", "Link preview fetcher"],
  ["LinkedInBot", "LinkedIn", "Link preview fetcher"], ["Slackbot", "Slack", "Link preview fetcher"],
  ["Discordbot", "Discord", "Link preview fetcher"], ["WhatsApp", "WhatsApp", "Link preview fetcher"],
  ["TelegramBot", "Telegram", "Link preview fetcher"], ["Pinterestbot", "Pinterest", "Link preview fetcher"],
  ["UptimeRobot", "UptimeRobot", "Uptime monitor"], ["Pingdom", "Pingdom", "Uptime monitor"],
  ["ia_archiver", "Internet Archive", "Web archive crawler"], ["archive.org_bot", "Internet Archive", "Web archive crawler"],
  ["HeadlessChrome", "", "Automated browser"], ["PhantomJS", "", "Automated browser"],
  ["python-requests", "", "Script or program (HTTP library)"], ["python-httpx", "", "Script or program (HTTP library)"],
  ["aiohttp", "", "Script or program (HTTP library)"], ["Scrapy", "", "Script or program (scraping framework)"],
  ["Go-http-client", "", "Script or program (HTTP library)"], ["okhttp", "", "Script or program (HTTP library)"],
  ["axios", "", "Script or program (HTTP library)"], ["node-fetch", "", "Script or program (HTTP library)"],
  ["undici", "", "Script or program (HTTP library)"], ["curl", "", "Command-line tool"], ["Wget", "", "Command-line tool"],
  ["Java/", "", "Script or program (HTTP library)"], ["libwww-perl", "", "Script or program (HTTP library)"],
];

const tracked = new Set(BOTS.map((b) => b.token.toLowerCase()));
const CANDIDATES = [
  ...BOTS.map((b) => ({ token: b.token, operator: b.operator, purpose: `${ROLE_LABEL[b.role]}: ${b.product}`, role: b.role, source: "operator documentation", documented: true, doc: b.doc, note: b.note })),
  ...community.bots.filter((b) => !tracked.has(b.t.toLowerCase()) && !b.t.startsWith("__")).map((b) => ({ token: b.t, operator: b.op || null, purpose: b.fn || "AI-related agent", description: b.d, source: "community list ai.robots.txt (not verified by Readable Web)", documented: false, ai: true })),
  ...CLASSIC.filter(([t]) => !tracked.has(t.toLowerCase())).map(([t, op, purpose]) => ({ token: t, operator: op || null, purpose, source: "well-known name", documented: false, ai: false })),
].map((c) => ({ ...c, lower: c.token.toLowerCase() })).sort((a, b) => b.lower.length - a.lower.length);

const isWordChar = (ch) => /[a-z0-9]/.test(ch || "");

// A token counts when it is not glued inside a longer word: "bingbot/2.0" yes, "mybingbotx" no.
function find(hay, needle) {
  let from = 0;
  while (true) {
    const i = hay.indexOf(needle, from);
    if (i < 0) return -1;
    const before = hay[i - 1];
    const after = hay[i + needle.length];
    const startsClean = !isWordChar(needle[0]) || !isWordChar(before);
    const endsClean = !isWordChar(needle[needle.length - 1]) || !isWordChar(after);
    if (startsClean && endsClean) return i;
    from = i + 1;
  }
}

export function identify(input) {
  const text = String(input ?? "").slice(0, 4000);
  const hay = text.toLowerCase();
  const matches = [];
  const taken = [];
  if (hay.trim()) {
    for (const c of CANDIDATES) {
      const i = find(hay, c.lower);
      if (i < 0) continue;
      // skip a shorter name that sits inside a longer one already matched (Applebot in Applebot-Extended)
      if (taken.some(([s, e]) => i >= s && i + c.lower.length <= e)) continue;
      taken.push([i, i + c.lower.length]);
      const controllable = c.documented || c.ai || /crawler|fetcher|archive/i.test(c.purpose);
      matches.push({
        token: c.token,
        operator: c.operator,
        purpose: c.purpose,
        ...(c.description ? { description: c.description } : {}),
        is_ai_related: Boolean(c.documented ? c.role !== "search" : c.ai),
        documented_by_operator: c.documented,
        ...(c.doc ? { documentation: c.doc } : {}),
        source: c.source,
        ...(c.note ? { note: c.note } : {}),
        ...(controllable ? { robots_txt_to_block: `User-agent: ${c.token}\nDisallow: /` } : {}),
      });
      if (matches.length >= 6) break;
    }
  }
  let kind = "unknown";
  if (matches.length) kind = matches[0].is_ai_related ? "ai_bot" : "bot_or_tool";
  else if (/bot\b|crawl|spider|scrap|fetch|monitor|http|preview/.test(hay)) kind = "unlisted_bot";
  else if (/mozilla\/\d/.test(hay) && /(chrome|safari|firefox|edg|opr)\//.test(hay)) kind = "browser";
  const summary = {
    ai_bot: `This looks like ${matches[0]?.token}${matches[0]?.operator ? `, operated by ${matches[0].operator}` : ""}.`,
    bot_or_tool: `This looks like ${matches[0]?.token}${matches[0]?.operator ? ` (${matches[0].operator})` : ""}: ${matches[0]?.purpose.toLowerCase()}.`,
    unlisted_bot: "This looks like an automated client, but its name is not in our lists.",
    browser: "This looks like a regular web browser used by a person. No known bot name was found.",
    unknown: hay.trim() ? "No known bot name was found in this text." : "Nothing to identify: the text is empty.",
  }[kind];
  return {
    kind,
    summary,
    matches,
    caution: "A user-agent string is written by the client and can be faked. To be sure a request really comes from an operator, compare its IP address with the address ranges that operator publishes.",
    lists: { tracked_and_documented: BOTS.length, community: community.bots.length, community_source: community.source, community_retrieved: community.retrieved },
  };
}
