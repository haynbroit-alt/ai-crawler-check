// The Worker end to end, with fake bindings and no network: pages, API, MCP (both protocol
// eras), counting, security headers, hostile inputs, and consistency of the published data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import crypto from "node:crypto";
import worker, { classOf } from "../src/worker.js";
import stats from "../data/atlas-stats.json" with { type: "json" };
import { TOOLS } from "../src/service.js";
import { parseRobots, verdictFor, verdictFromSummary, isDefinite } from "../src/robots.js";
import { makeEnv, get, post, form, BROWSER } from "./helpers.js";

const root = new URL("..", import.meta.url).pathname;
const SITES = { "example.org": { "/robots.txt": { body: "User-agent: GPTBot\nDisallow: /\n" } } };
const call = async (t, req) => { const r = await worker.fetch(req, t.env, t.ctx); await t.settle(); return r; };
const anyAtlasHost = () => Object.keys(JSON.parse(fs.readFileSync(root + "public/_atlas/00.json", "utf8")))[0];

test("every page answers 200 with strict security headers and no external resource", async () => {
  const t = makeEnv({ sites: SITES });
  for (const p of ["/", "/check", "/policy", "/bot", "/atlas", "/atlas/top10k", "/atlas/top1k", "/atlas/cc-fr", "/bots", "/play", "/lab", "/about", "/api"]) {
    const r = await call(t, get(p, BROWSER));
    assert.equal(r.status, 200, p);
    const html = await r.text();
    const csp = r.headers.get("content-security-policy");
    assert.match(csp, /default-src 'none'/, p);
    assert.match(csp, /script-src 'nonce-[a-f0-9]{32}'/, p);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("set-cookie"), null, "no cookie, ever");
    assert.doesNotMatch(html, /<script(?![^>]*(nonce=|type="application\/ld\+json"))/, p + ": every executable script carries the nonce");
    assert.doesNotMatch(html, /(src|href)="https?:\/\/(?!rw\.test|github\.com|creativecommons\.org|datatracker\.ietf\.org|blog\.cloudflare\.com|openai\.com|developers\.|support\.|docs\.|commoncrawl\.org|duckduckgo\.com|developer\.amazon\.com|www\.bing\.com|blogs\.bing\.com)[^"]*\.(js|css|png|jpg|woff2?)"/, p);
    assert.match(html, /<title>[^<]{10,}<\/title>/);
    assert.doesNotMatch(html, /undefined|NaN|\[object Object\]/, p + ": no rendering leak");
  }
});

test("pages show the measured numbers of the collection, with its date", async () => {
  const t = makeEnv();
  const T = stats.sets.top10k;
  const home = await (await call(t, get("/"))).text();
  const share = ((T.bots.GPTBot.blocked / T.definite) * 100).toFixed(1) + "%";
  assert.ok(home.includes(share), "home shows the GPTBot share computed from the data");
  assert.ok(home.includes(stats.collected_paris));
  const atlas = await (await call(t, get("/atlas"))).text();
  assert.ok(atlas.includes(stats.files.csv));
  assert.ok(atlas.includes(T.bots.ClaudeBot.blocked.toLocaleString("en-US")));
});

test("indexing rule: live results and API docs are noindex, data pages are indexable", async () => {
  const t = makeEnv({ sites: SITES });
  const noindex = async (p) => /<meta name="robots" content="noindex">/.test(await (await call(t, get(p))).text());
  assert.equal(await noindex("/check?site=example.org"), true);
  assert.equal(await noindex("/api"), true);
  assert.equal(await noindex("/nothing-here"), true);
  assert.equal(await noindex("/atlas"), false);
  assert.equal(await noindex(`/site/${anyAtlasHost()}`), false);
  const sm = await (await call(t, get("/sitemap.xml"))).text();
  assert.doesNotMatch(sm, /\/check\?|\/api</);
  assert.match(sm, /<loc>https:\/\/rw\.test\/atlas\/cc-jp<\/loc>/);
});

test("our own robots.txt is written by our own builder and opens the site to all crawlers", async () => {
  const t = makeEnv();
  const txt = await (await call(t, get("/robots.txt"))).text();
  const parsed = parseRobots(txt);
  for (const bot of ["GPTBot", "ClaudeBot", "Googlebot", "PerplexityBot"]) assert.equal(verdictFor(parsed, bot, "/").allowed, true, bot);
  assert.equal(verdictFor(parsed, "GPTBot", "/go/offer").allowed, false);
  assert.match(txt, /Content-Signal: ai-train=yes, ai-input=yes/);
  assert.match(txt, /Sitemap: https:\/\/rw\.test\/sitemap\.xml/);
});

test("check page: live result, invalid address, escaping of hostile input", async () => {
  const t = makeEnv({ sites: SITES });
  const ok = await call(t, get("/check?site=example.org", BROWSER));
  const html = await ok.text();
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.match(html, /<h2>example\.org<\/h2>/);
  assert.match(html, /<code>GPTBot<\/code>[\s\S]*?<span class="tag closed">Closed<\/span>/);
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(1)>';
  const bad = await call(t, get("/check?site=" + encodeURIComponent(evil)));
  const badHtml = await bad.text();
  assert.equal(bad.status, 400);
  assert.doesNotMatch(badHtml, /<script>alert|<img src=x/);
  assert.match(badHtml, /&lt;script&gt;alert\(1\)/);
  assert.equal(t.calls.filter((c) => !c.url.includes("example.org")).length, 0);
});

test("policy builder page: form post, merge with an existing file, hostile content escaped", async () => {
  const t = makeEnv();
  const r = await call(t, form("/policy", { training: "no", answers: "yes", user: "yes", existing: "User-agent: *\nDisallow: /cart\n# </pre><script>alert(1)</script>\n" }, BROWSER));
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /User-agent: __usage_ai-training\nDisallow: \//);
  assert.match(html, /Disallow: \/cart/);
  assert.match(html, /all lines do what you chose/);
  assert.doesNotMatch(html, /<script>alert/);
  const conflict = await (await call(t, form("/policy", { training: "no", existing: "User-agent: GPTBot\nAllow: /\n" }))).text();
  assert.match(conflict, /something needs your attention/);
  assert.match(conflict, /GPTBot is still allowed because of your own line 2/);
  const huge = await call(t, new Request("https://rw.test/policy", { method: "POST", body: new URLSearchParams({ existing: "x".repeat(400000) }), headers: { "content-type": "application/x-www-form-urlencoded", "content-length": "400100" } }));
  assert.equal(huge.status, 413);
});

test("bot page and API agree", async () => {
  const t = makeEnv();
  const html = await (await call(t, form("/bot", { ua: "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" }, BROWSER))).text();
  assert.match(html, /<code>ClaudeBot<\/code> · Anthropic/);
  const api = await (await call(t, get("/api/bot?ua=" + encodeURIComponent("ClaudeBot/1.0")))).json();
  assert.equal(api.matches[0].token, "ClaudeBot");
  assert.equal((await call(t, get("/api/bot"))).status, 400);
});

test("site pages: Atlas snapshot, canonical redirect, unknown site, hostile path", async () => {
  const t = makeEnv();
  const host = anyAtlasHost();
  const r = await call(t, get(`/site/${host}`, BROWSER));
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(html.includes(`<h1>${host}</h1>`));
  assert.match(html, /Read once on 20\d\d-\d\d-\d\d \d\d:\d\d UTC/);
  assert.equal((await call(t, get("/site/not-in-the-atlas.example.net"))).status, 404);
  assert.equal((await call(t, get("/site/..%2F..%2Fetc%2Fpasswd"))).status, 404);
  assert.equal((await call(t, get("/site/%3Cscript%3E"))).status, 404);
  assert.equal((await call(t, get("/_atlas/00.json"))).status, 404, "internal shard files are not served directly");
  const api = await (await call(t, get(`/api/site?host=${host}`))).json();
  assert.equal(api.found, true);
  assert.equal(api.origin, `https://${host}`);
  assert.equal(api.license, "CC BY-SA 4.0");
  assert.equal((await call(t, get("/api/site?host=not-in-the-atlas.example.net"))).status, 404);
});

test("JSON API: every documented path answers, errors are clean JSON, CORS is open", async () => {
  const t = makeEnv({ sites: SITES });
  const spec = await (await call(t, get("/openapi.json"))).json();
  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec.servers[0].url, "https://rw.test");
  assert.deepEqual(Object.keys(spec.paths).sort(), ["/api/atlas", "/api/bot", "/api/bots", "/api/check", "/api/explain", "/api/lab", "/api/policy", "/api/site"]);
  const check = await call(t, get("/api/check?site=example.org"));
  assert.equal(check.headers.get("access-control-allow-origin"), "*");
  const cj = await check.json();
  assert.equal(cj.by_role.training.state, "mixed");
  assert.equal(cj.in_atlas, false);
  const pol = await (await call(t, post("/api/policy", { training: "no", answers: "no", user: "no" }))).json();
  assert.equal(pol.self_check.all_ok, true);
  assert.equal(pol.self_check.crawlers.every((c) => c.result === "blocked"), true);
  const exp = await (await call(t, post("/api/explain", { robots_txt: "User-agent: *\nDisallow: /\n" }))).json();
  assert.equal(exp.by_role.training.state, "closed");
  assert.equal((await call(t, post("/api/explain", {}))).status, 400);
  assert.equal((await call(t, post("/api/explain", "not json"))).status, 400);
  assert.equal((await call(t, post("/api/explain", "[1,2]"))).status, 400);
  assert.equal((await call(t, get("/api/unknown"))).status, 404);
  assert.equal((await call(t, new Request("https://rw.test/api/bots", { method: "DELETE" }))).status, 405);
  assert.equal((await call(t, get("/api/check?site=localhost"))).status, 400);
  const lab = await (await call(t, get("/api/lab"))).json();
  assert.equal(lab.hypotheses.length, 17);
  const at = await (await call(t, get("/api/atlas?set=cc-fr"))).json();
  assert.equal(at.set, "cc-fr");
  assert.equal(at.origins, stats.sets["cc-fr"].origins);
  const cat = await call(t, get("/.well-known/api-catalog"));
  assert.match(cat.headers.get("content-type"), /application\/linkset\+json/);
  assert.equal((await cat.json()).linkset[0]["service-desc"][0].href, "https://rw.test/openapi.json");
});

const M = { pv: "io.modelcontextprotocol/protocolVersion" };
const modern = (method, params = {}, headers = {}) => post("/mcp", { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: { [M.pv]: "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } }, { "mcp-protocol-version": "2026-07-28", "mcp-method": method, ...headers });

test("MCP, revision 2026-07-28: discover, list and call without any handshake", async () => {
  const t = makeEnv({ sites: SITES });
  const d = await (await call(t, modern("server/discover"))).json();
  assert.equal(d.result.resultType, "complete");
  assert.ok(d.result.supportedVersions.includes("2026-07-28") && d.result.supportedVersions.includes("2025-06-18"));
  assert.deepEqual(d.result.capabilities, { tools: {} });
  assert.equal(d.result.cacheScope, "public");
  assert.equal(typeof d.result.ttlMs, "number");
  assert.equal(d.result._meta["io.modelcontextprotocol/serverInfo"].name, "readable-web");
  const l = await (await call(t, modern("tools/list"))).json();
  assert.deepEqual(l.result.tools.map((x) => x.name), TOOLS.map((x) => x.name));
  assert.equal(l.result.resultType, "complete");
  assert.equal(l.result.cacheScope, "public");
  for (const tool of l.result.tools) { assert.equal(tool.inputSchema.type, "object"); assert.ok(tool.description.length > 40); }
  const c = await call(t, modern("tools/call", { name: "check_site", arguments: { site: "example.org" } }, { "mcp-name": "check_site" }));
  assert.equal(c.status, 200);
  const cj = await c.json();
  assert.equal(cj.result.resultType, "complete");
  assert.equal(cj.result.isError, false);
  assert.equal(cj.result.structuredContent.site, "example.org");
  assert.deepEqual(JSON.parse(cj.result.content[0].text), cj.result.structuredContent);
  const b64 = await call(t, modern("tools/call", { name: "list_bots", arguments: {} }, { "mcp-name": "=?base64?" + btoa("list_bots") + "?=" }));
  assert.equal(b64.status, 200);
});

test("MCP, revision 2026-07-28: header validation and version errors follow the specification", async () => {
  const t = makeEnv();
  const noHeader = await call(t, post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { [M.pv]: "2026-07-28" } } }));
  assert.equal(noHeader.status, 400);
  assert.equal((await noHeader.json()).error.code, -32020);
  const wrongMethod = await call(t, modern("tools/list", {}, { "mcp-method": "tools/call" }));
  assert.equal(wrongMethod.status, 400);
  assert.equal((await wrongMethod.json()).error.code, -32020);
  const wrongName = await call(t, modern("tools/call", { name: "list_bots", arguments: {} }, { "mcp-name": "get_lab" }));
  assert.equal((await wrongName.json()).error.code, -32020);
  const noName = await call(t, modern("tools/call", { name: "list_bots", arguments: {} }));
  assert.equal(noName.status, 400);
  const future = await call(t, post("/mcp", { jsonrpc: "2.0", id: 7, method: "tools/list", params: { _meta: { [M.pv]: "2099-01-01" } } }, { "mcp-protocol-version": "2099-01-01", "mcp-method": "tools/list" }));
  assert.equal(future.status, 400);
  const fj = await future.json();
  assert.equal(fj.error.code, -32022);
  assert.equal(fj.error.data.requested, "2099-01-01");
  assert.ok(fj.error.data.supported.includes("2026-07-28"));
  const unknown = await call(t, modern("ping"));
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).error.code, -32601);
  assert.equal((await call(t, get("/mcp"))).status, 405);
  assert.equal((await call(t, new Request("https://rw.test/mcp", { method: "DELETE" }))).status, 405);
});

test("MCP, earlier revisions: initialize handshake, notifications, tool errors", async () => {
  const t = makeEnv({ sites: SITES });
  const init = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } }))).json();
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.equal(init.result.serverInfo.name, "readable-web");
  const unknownVersion = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }))).json();
  assert.equal(unknownVersion.result.protocolVersion, "2025-11-25");
  const note = await call(t, post("/mcp", { jsonrpc: "2.0", method: "notifications/initialized" }));
  assert.equal(note.status, 202);
  assert.equal(await note.text(), "");
  const list = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-protocol-version": "2025-06-18" }))).json();
  assert.equal(list.result.tools.length, 8);
  assert.equal(list.result.resultType, undefined, "fields of the 2026 revision are not sent to earlier clients");
  const pol = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "build_ai_policy", arguments: { training: "no" } } }))).json();
  assert.match(pol.result.structuredContent.robots_txt, /__usage_ai-training/);
  const bad = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "check_site", arguments: { site: "127.0.0.1" } } }))).json();
  assert.equal(bad.result.isError, true);
  const missing = await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "rm_rf", arguments: {} } }))).json();
  assert.equal(missing.error.code, -32602);
  assert.equal((await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 6, method: "ping" }))).json()).result !== undefined, true);
  assert.equal((await (await call(t, post("/mcp", { jsonrpc: "2.0", id: 7, method: "nope/nope" }))).json()).error.code, -32601);
  assert.equal((await call(t, post("/mcp", "{broken"))).status, 400);
  assert.equal((await (await call(t, post("/mcp", { id: 1, method: "tools/list" }))).json()).error.code, -32600);
  const batch = await (await call(t, post("/mcp", [{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }]))).json();
  assert.equal(batch.length, 1);
  assert.deepEqual(t.rows.get([new Date().toISOString().slice(0, 10), "mcp_initialize", "", "script"].join("|")), 2);
});

test("counting: a day, an event and a class; nothing personal; browsers, scripts and bots apart", async () => {
  const t = makeEnv({ sites: SITES });
  await call(t, get("/", { ...BROWSER, "x-forwarded-for": "203.0.113.9", cookie: "id=secret" }));
  await call(t, get("/", { "user-agent": "curl/8.5.0" }));
  await call(t, get("/", { "user-agent": "Mozilla/5.0 (compatible; GPTBot/1.3; +https://openai.com/gptbot)" }));
  await call(t, get("/check?site=example.org", BROWSER));
  await call(t, new Request("https://rw.test/ping?e=game_finish&x=6", { method: "POST", headers: BROWSER }));
  await call(t, new Request("https://rw.test/ping?e=game_finish&x=999", { method: "POST", headers: BROWSER }));
  await call(t, new Request("https://rw.test/ping?e=made_up_event", { method: "POST", headers: BROWSER }));
  assert.equal((await call(t, get("/ping?e=game_start"))).status, 405);
  const day = new Date().toISOString().slice(0, 10);
  const keys = [...t.rows.keys()];
  assert.deepEqual(keys.sort(), [`${day}|check_live||browser`, `${day}|game_finish|6|browser`, `${day}|game_finish||browser`, `${day}|page_home||bot`, `${day}|page_home||browser`, `${day}|page_home||script`].sort());
  const stored = JSON.stringify([...t.rows]);
  assert.doesNotMatch(stored, /203\.0\.113|secret|Mozilla|example\.org|curl/, "no IP, cookie, user agent or checked site is stored");
  assert.equal(classOf(get("/", { "user-agent": BROWSER["user-agent"] })), "script", "a browser user agent without accept-language is not counted as a browser");
});

test("the site still works when the database or the data files are missing", async () => {
  const t = makeEnv({ db: false });
  assert.equal((await call(t, get("/"))).status, 200);
  const lab = await (await call(t, get("/lab"))).text();
  assert.match(lab, /Counters are not available right now/);
  delete t.env.ASSETS;
  assert.equal((await call(t, get("/atlas/cc-fr"))).status, 200);
  assert.equal((await call(t, get("/site/wikipedia.org"))).status, 404);
  assert.equal((await call(t, get("/data/x.csv"))).status, 404);
});

test("offer link: counted redirect, absent when no offer is configured", async () => {
  const t = makeEnv({ sites: SITES });
  const r = await call(t, get("/go/offer?from=check", BROWSER));
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "https://offer.example/audit");
  assert.match(await (await call(t, get("/check?site=example.org"))).text(), /\/go\/offer\?from=check/);
  const none = makeEnv({ sites: SITES, offer: "" });
  assert.equal((await call(none, get("/go/offer"))).status, 404);
  assert.doesNotMatch(await (await call(none, get("/check?site=example.org"))).text(), /go\/offer/);
});

test("methods: HEAD has no body, unknown methods are refused, the worker never throws", async () => {
  const t = makeEnv();
  const head = await call(t, new Request("https://rw.test/atlas", { method: "HEAD" }));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.equal((await call(t, new Request("https://rw.test/atlas", { method: "PUT" }))).status, 405);
  for (const p of ["/site/%E0%A4%A", "/atlas/__proto__", "/atlas/constructor", "/api/atlas?set=__proto__", "/check?site=%00", "/%2e%2e/%2e%2e/etc/passwd", "/data/../wrangler.jsonc", "/bot?ua=" + "A".repeat(9000)]) {
    const r = await call(t, get(p));
    assert.ok(r.status < 500, `${p} -> ${r.status}`);
  }
});

test("published data is exactly what the raw collection says", async () => {
  const rawDir = root + "data/raw/";
  const file = fs.readdirSync(rawDir).filter((f) => /^atlas-\d{4}-\d{2}-\d{2}\.jsonl\.gz$/.test(f)).sort().pop();
  assert.ok(file, "a raw collection is committed");
  assert.equal(file, `atlas-${stats.collected}.jsonl.gz`, "the statistics come from the latest raw collection");
  const rows = zlib.gunzipSync(fs.readFileSync(rawDir + file)).toString("utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(rows.length, stats.origins);
  const top = rows.filter((r) => r.sets.includes("top10k") && isDefinite(r.k));
  assert.equal(top.length, stats.sets.top10k.definite);
  const blocked = top.filter((r) => verdictFromSummary(r.k === "parsed" ? r : { named: {} }, "GPTBot").state === "blocked").length;
  assert.equal(blocked, stats.sets.top10k.bots.GPTBot.blocked);
  assert.equal(top.filter((r) => r.usage_ai_training != null).length, stats.sets.top10k.usage_token.declared);
  const csvPath = root + "public" + stats.files.csv;
  const csv = fs.readFileSync(csvPath, "utf8");
  assert.equal(csv.trim().split("\n").length, rows.length + 1);
  const sums = fs.readFileSync(root + "public/data/SHA256SUMS", "utf8");
  assert.ok(sums.includes(crypto.createHash("sha256").update(fs.readFileSync(csvPath)).digest("hex")));
  const rawSums = fs.readFileSync(rawDir + "SHA256SUMS", "utf8");
  assert.ok(rawSums.includes(crypto.createHash("sha256").update(fs.readFileSync(rawDir + file)).digest("hex")), "the raw file matches the checksum written by the collection run");
});
