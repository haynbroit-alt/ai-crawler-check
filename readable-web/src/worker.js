// Readable Web: Cloudflare Worker entry. Routes pages, the JSON API, the MCP endpoint, the data
// files and the anonymous counters.
import stats from "../data/atlas-stats.json" with { type: "json" };
import gameItems from "../data/game.json" with { type: "json" };
import results from "../data/results-first-collection.json" with { type: "json" };
import * as P from "./pages.js";
import { buildPolicy } from "./policy.js";
import { normalizeHost } from "./robots.js";
import { explainRobots } from "./explain.js";
import { readBodyCapped, TooLarge } from "./body.js";
import { liveCheck, atlasLookup } from "./check.js";
import { identify } from "./identify.js";
import { labReport } from "./lab.js";
import { dailyGame } from "./game.js";
import { runTool, atlasStats, listBots, InputError } from "./service.js";
import { handleMcpHttp } from "./mcp.js";
import { openapi, llmsTxt, apiCatalog } from "./openapi.js";

import { DEFAULT_REPO } from "./config.js";
const PING_EVENTS = new Set(["policy_copy", "policy_download", "game_start", "game_finish", "game_share"]);
const MAX_BODY = 300 * 1024;

// ---------- counting: a day, an event name, an optional detail, a class. Nothing else. ----------
export function classOf(request) {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  if (!ua) return "script";
  if (/bot\b|bot\/|crawl|spider|slurp|preview|fetcher|-user\b|gptbot|claude|perplexity|facebookexternalhit|monitor|headless/.test(ua)) return "bot";
  if (/mozilla\/\d/.test(ua) && /(chrome|safari|firefox|edg)\//.test(ua) && request.headers.get("accept-language")) return "browser";
  return "script";
}

const TABLE = "CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, label TEXT NOT NULL, extra TEXT NOT NULL DEFAULT '', cls TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, label, extra, cls))";
const UPSERT = "INSERT INTO counts (day, label, extra, cls, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT(day, label, extra, cls) DO UPDATE SET n = n + 1";

function count(env, ctx, request, label, extra = "") {
  if (!env.DB) return;
  const day = new Date().toISOString().slice(0, 10);
  const args = [day, label, String(extra).slice(0, 40), classOf(request)];
  const write = () => env.DB.prepare(UPSERT).bind(...args).run();
  // If the table is missing (a fresh database), create it once and write again.
  const job = write().catch(() => env.DB.prepare(TABLE).run().then(write)).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}

let counterCache = { at: 0, rows: null };
async function readCounters(env) {
  if (!env.DB) return null;
  if (counterCache.rows && Date.now() - counterCache.at < 20000) return counterCache.rows;
  try {
    const r = await env.DB.prepare("SELECT label, cls, SUM(n) AS n FROM counts GROUP BY label, cls ORDER BY label, cls").all();
    counterCache = { at: Date.now(), rows: r.results || [] };
    return counterCache.rows;
  } catch { return null; }
}

// ---------- static data helpers ----------
const shardCache = new Map();
async function loadAsset(env, origin, path) {
  if (!env.ASSETS) return null;
  if (shardCache.has(path)) return shardCache.get(path);
  try {
    const res = await env.ASSETS.fetch(new Request(origin + path));
    if (!res.ok) return null;
    const data = await res.json();
    if (shardCache.size > 60) shardCache.clear();
    shardCache.set(path, data);
    return data;
  } catch { return null; }
}

// ---------- responses ----------
const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY", "permissions-policy": "interest-cohort=()" };
function html(body, { status = 200, cache = "public, max-age=300" } = {}) {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const out = body.replaceAll("<script>", `<script nonce="${nonce}">`);
  return new Response(out, { status, headers: { ...SEC, "content-type": "text/html; charset=utf-8", "cache-control": cache, "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` } });
}
const CORS = { "access-control-allow-origin": "*" };
const json = (data, { status = 200, cache = "no-store", type = "application/json; charset=utf-8" } = {}) => new Response(JSON.stringify(data, null, 1) + "\n", { status, headers: { ...SEC, ...CORS, "content-type": type, "cache-control": cache } });
const text = (body, { status = 200, type = "text/plain; charset=utf-8", cache = "public, max-age=3600" } = {}) => new Response(body, { status, headers: { ...SEC, ...CORS, "content-type": type, "cache-control": cache } });
const redirect = (to, status = 302) => new Response(null, { status, headers: { location: to, "cache-control": "no-store" } });
const apiError = (message, status = 400, error = "invalid_input") => json({ error, message }, { status });

// Our own forms post application/x-www-form-urlencoded. Anything else is refused as invalid input.
async function readForm(request) {
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  if (!ct.startsWith("application/x-www-form-urlencoded")) throw new InputError("Send the form as application/x-www-form-urlencoded.");
  const t = await readBodyCapped(request, MAX_BODY * 3);
  const o = {};
  for (const [k, v] of new URLSearchParams(t)) { if (v.length > MAX_BODY) throw new TooLarge("The text is too long (limit: 300 KB)."); o[k] = v; }
  return o;
}
async function readJson(request) {
  const t = await readBodyCapped(request, 600000);
  let v;
  try { v = JSON.parse(t); } catch { throw new InputError("The request body must be JSON."); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new InputError("The request body must be a JSON object.");
  return v;
}

// A live check is cached for five minutes, so that repeated requests do not hit the same site.
// The cache key is the host alone: asking for another path never triggers a new request to the
// site. The robots.txt text is kept in the cache entry and the path is evaluated here.
async function cachedLiveCheck(site, path, ctx, fetchImpl) {
  const host = normalizeHost(site);
  if (!host) return liveCheck(site, { fetchImpl });
  const key = new Request(`https://live-check.invalid/${host}`);
  let cache = null, base = null;
  try { cache = caches.default; const hit = await cache.match(key); if (hit) base = await hit.json(); } catch {}
  if (!base) {
    base = await liveCheck(host, { fetchImpl, keepText: true });
    if (cache && !base.error) { const put = cache.put(key, new Response(JSON.stringify(base), { headers: { "content-type": "application/json", "cache-control": "max-age=300" } })).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(put); }
  }
  const { robots_text, ...out } = base;
  if (out.definite && path && path !== "/") Object.assign(out, explainRobots(robots_text || "", { path }));
  return out;
}

function ownRobots(origin) {
  const mine = `# Readable Web is open to every crawler. Written with our own AI Policy Builder.\nUser-agent: *\nDisallow: /go/\nDisallow: /ping\n\nSitemap: ${origin}/sitemap.xml\n`;
  return buildPolicy({ training: "yes", answers: "yes", user: "yes", existing: mine }, { date: stats.collected }).robots_txt;
}

function sitemap(origin) {
  const paths = ["/", "/check", "/policy", "/bot", "/atlas", "/bots", "/play", "/lab", "/about", ...Object.keys(stats.sets).map((k) => `/atlas/${k}`), ...gameItems.map((g) => `/site/${g.o}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${origin}${p}</loc><lastmod>${stats.collected}</lastmod></url>`).join("\n")}\n</urlset>\n`;
}

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const origin = url.origin;
  let path = url.pathname;
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  const method = request.method === "HEAD" ? "GET" : request.method;
  const x = { origin, repo: env.REPO_URL || DEFAULT_REPO, offerUrl: env.OFFER_URL || "", stats, results };
  const fetchImpl = env.__fetch || fetch;
  const deps = { stats, results, fetchImpl, liveCheck: (s, p) => cachedLiveCheck(s, p, ctx, fetchImpl), loadShard: (k) => loadAsset(env, origin, `/_atlas/${k}.json`), counters: () => readCounters(env) };
  const hit = (label, extra) => count(env, ctx, request, label, extra);

  if (path === "/mcp") return handleMcpHttp(request, deps, hit);

  // ----- JSON API -----
  if (path.startsWith("/api/")) {
    if (method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" } });
    if (method !== "GET" && method !== "POST") return apiError("Use GET or POST.", 405, "method_not_allowed");
    const qp = Object.fromEntries(url.searchParams);
    try {
      const body = method === "POST" ? await readJson(request) : {};
      const a = { ...qp, ...body };
      const route = {
        "/api/check": () => ["check_site", { site: a.site, path: a.path }],
        "/api/site": () => ["get_atlas_site", { site: a.host ?? a.site }],
        "/api/policy": () => ["build_ai_policy", a],
        "/api/explain": () => ["explain_robots_txt", { robots_txt: a.robots_txt, path: a.path }],
        "/api/bot": () => ["identify_bot", { user_agent: a.ua ?? a.user_agent }],
        "/api/bots": () => ["list_bots", {}],
        "/api/atlas": () => ["get_atlas_stats", { set: a.set }],
        "/api/lab": () => ["get_lab", {}],
      }[path];
      if (!route) return apiError("Unknown API path. See /openapi.json", 404, "not_found");
      const [tool, args] = route();
      hit("api_call", tool);
      const out = await runTool(tool, args, deps);
      if (tool === "get_atlas_site" && out.found === false) return json(out, { status: 404 });
      return json(out, { cache: tool === "list_bots" || tool === "get_atlas_stats" ? "public, max-age=3600" : "no-store" });
    } catch (e) {
      if (e instanceof TooLarge) return apiError(e.message, 413, "too_large");
      if (e instanceof InputError) return apiError(e.message);
      throw e;
    }
  }

  if (path === "/ping") {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
    const e = url.searchParams.get("e");
    if (PING_EVENTS.has(e)) {
      const xv = url.searchParams.get("x");
      hit(e, e === "game_finish" && /^[0-8]$/.test(xv || "") ? xv : "");
    }
    return new Response(null, { status: 204 });
  }

  if (method !== "GET" && !(method === "POST" && (path === "/policy" || path === "/bot"))) return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });

  switch (path) {
    case "/": hit("page_home"); return html(P.home(x));
    case "/check": {
      const site = (url.searchParams.get("site") || "").slice(0, 300);
      if (!site) { hit("page_check"); return html(P.checkPage(x)); }
      const live = await cachedLiveCheck(site, "/", ctx, fetchImpl);
      let atlas = null;
      if (!live.error) { atlas = await atlasLookup(live.site, deps.loadShard, stats.columns); hit(atlas.found ? "atlas_lookup" : "check_live"); }
      return html(P.checkPage(x, { site, live, atlas }), { cache: "no-store", status: live.error ? 400 : 200 });
    }
    case "/site": {
      const h = normalizeHost(url.searchParams.get("host") || "");
      return h ? redirect(`/site/${h}`) : redirect("/atlas");
    }
    case "/policy": {
      if (method === "POST" || url.searchParams.has("training") || url.searchParams.has("answers") || url.searchParams.has("user")) {
        let input;
        try { input = method === "POST" ? await readForm(request) : Object.fromEntries(url.searchParams); } catch (e) { if (e instanceof TooLarge) return html(P.policyPage(x), { status: 413, cache: "no-store" }); if (e instanceof InputError) return html(P.policyPage(x), { status: 400, cache: "no-store" }); throw e; }
        hit("policy_build");
        return html(P.policyPage(x, { input, result: buildPolicy(input) }), { cache: "no-store" });
      }
      hit("page_policy");
      return html(P.policyPage(x));
    }
    case "/bot": {
      let ua = url.searchParams.get("ua") || "";
      if (method === "POST") { try { ua = (await readForm(request)).ua || ""; } catch (e) { if (e instanceof TooLarge) return html(P.botPage(x), { status: 413, cache: "no-store" }); if (e instanceof InputError) return html(P.botPage(x), { status: 400, cache: "no-store" }); throw e; } }
      if (ua.trim()) { hit("bot_identify"); return html(P.botPage(x, { ua: ua.slice(0, 4000), result: identify(ua) }), { cache: "no-store" }); }
      hit("page_bot");
      return html(P.botPage(x));
    }
    case "/atlas": hit("page_atlas"); return html(P.atlasPage(x));
    case "/bots": hit("page_bots"); return html(P.botsPage(x));
    case "/play": hit("page_play"); return html(P.playPage(x, dailyGame(gameItems, new Date().toISOString().slice(0, 10))), { cache: "public, max-age=120" });
    case "/lab": { hit("page_lab"); const counters = await readCounters(env); return html(P.labPage(x, labReport(results, counters), counters), { cache: "no-store" }); }
    case "/about": hit("page_about"); return html(P.aboutPage(x));
    case "/api": hit("page_api"); return html(P.apiPage(x));
    case "/openapi.json": hit("agent_file", "openapi"); return json(openapi(origin, stats), { cache: "public, max-age=3600" });
    case "/llms.txt": hit("agent_file", "llms"); return text(llmsTxt(origin, stats), { type: "text/markdown; charset=utf-8" });
    case "/.well-known/api-catalog": hit("agent_file", "api-catalog"); return json(apiCatalog(origin), { cache: "public, max-age=3600", type: "application/linkset+json" });
    case "/robots.txt": return text(ownRobots(origin));
    case "/sitemap.xml": return text(sitemap(origin), { type: "application/xml; charset=utf-8" });
    case "/favicon.ico": return new Response(null, { status: 204, headers: { "cache-control": "public, max-age=86400" } });
    case "/go/offer": {
      if (!x.offerUrl) return html(P.notFound(x, path), { status: 404 });
      const from = url.searchParams.get("from");
      hit("cta_offer", ["check", "policy", "bot", "site", "home"].includes(from) ? from : "");
      return redirect(x.offerUrl);
    }
  }

  if (path.startsWith("/atlas/")) {
    const key = path.slice(7);
    if (!Object.prototype.hasOwnProperty.call(stats.sets, key)) return html(P.notFound(x, path), { status: 404 });
    hit("page_set", key);
    return html(P.atlasSetPage(x, key, key === "top10k" ? null : await loadAsset(env, origin, `/_sets/${key}.json`)));
  }
  if (path.startsWith("/site/")) {
    let raw = path.slice(6, 306);
    try { raw = decodeURIComponent(raw); } catch { raw = ""; }
    const host = normalizeHost(raw);
    if (!host) return html(P.notFound(x, path), { status: 404 });
    const at = await atlasLookup(host, deps.loadShard, stats.columns);
    if (!at.found) return html(P.siteMissing(x, host), { status: 404 });
    if (at.host !== path.slice(6)) return redirect(`/site/${at.host}`, 301);
    hit("atlas_lookup");
    return html(P.sitePage(x, at.host, at.row), { cache: "public, max-age=3600" });
  }
  if (path.startsWith("/data/") && env.ASSETS) {
    const res = await env.ASSETS.fetch(request);
    if (res.ok) {
      if (path.endsWith(".csv")) hit("data_download", "csv");
      const h = new Headers(res.headers);
      h.set("access-control-allow-origin", "*");
      h.set("cache-control", "public, max-age=3600");
      if (path.endsWith(".csv")) h.set("content-disposition", `attachment; filename="${path.split("/").pop()}"`);
      return new Response(res.body, { status: res.status, headers: h });
    }
  }
  return html(P.notFound(x, path), { status: 404, cache: "no-store" });
}

export default {
  async fetch(request, env, ctx) {
    try {
      const res = await handle(request, env, ctx);
      if (request.method === "HEAD") return new Response(null, { status: res.status, headers: res.headers });
      return res;
    } catch (e) {
      console.error("unhandled", e && e.stack ? e.stack : String(e));
      return new Response("Something went wrong on our side. Please try again.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }
  },
};
