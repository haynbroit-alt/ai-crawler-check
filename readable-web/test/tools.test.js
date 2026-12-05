// Bot ID, robots.txt explanation, live check, game and lab: normal, limit and hostile inputs.
import test from "node:test";
import assert from "node:assert/strict";
import { identify } from "../src/identify.js";
import { explainRobots } from "../src/explain.js";
import { liveCheck, atlasLookup, shardKey, LIVE_UA } from "../src/check.js";
import { dailyGame } from "../src/game.js";
import { labReport, HYPOTHESES } from "../src/lab.js";
import { makeEnv } from "./helpers.js";

test("Bot ID: documented AI crawlers are recognized from a full user agent", () => {
  const r = identify("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.3; +https://openai.com/gptbot)");
  assert.equal(r.kind, "ai_bot");
  assert.equal(r.matches[0].token, "GPTBot");
  assert.equal(r.matches[0].operator, "OpenAI");
  assert.equal(r.matches[0].documented_by_operator, true);
  assert.match(r.matches[0].robots_txt_to_block, /User-agent: GPTBot\nDisallow: \//);
  assert.match(r.caution, /can be faked/);
});

test("Bot ID: a log line, a longer name wins over the shorter one inside it", () => {
  const r = identify('66.249.66.1 - - [05/Dec/2026:00:10:00 +0000] "GET / HTTP/1.1" 200 512 "-" "Mozilla/5.0 (compatible; Applebot-Extended/0.1)"');
  assert.deepEqual(r.matches.map((m) => m.token), ["Applebot-Extended"]);
  const g = identify("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)");
  assert.equal(g.matches[0].token, "Googlebot");
  assert.equal(g.matches[0].is_ai_related, false);
});

test("Bot ID: a browser, an unknown bot, a glued name, empty and huge inputs", () => {
  assert.equal(identify("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36").kind, "browser");
  assert.equal(identify("AcmeCrawler/2.0 (+https://acme.test/bot)").kind, "unlisted_bot");
  assert.equal(identify("notgptbotx/1.0 agent").matches.length, 0, "a name glued inside a longer word is not a match");
  assert.equal(identify("").kind, "unknown");
  assert.equal(identify(null).kind, "unknown");
  const big = identify("x".repeat(200000) + " GPTBot");
  assert.equal(big.matches.length, 0, "only the first 4,000 characters are read");
  assert.ok(identify("curl/8.5.0").matches.some((m) => m.token === "curl"));
});

test("Bot ID: community entries are marked as not verified", () => {
  const r = identify("Mozilla/5.0 (compatible; Bytespider; spider-feedback@bytedance.com)");
  assert.equal(r.matches[0].token, "Bytespider");
  assert.equal(r.matches[0].documented_by_operator, false);
  assert.match(r.matches[0].source, /not verified/);
});

test("Explain: training closed, search open, with the rule that decides", () => {
  const r = explainRobots("User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: Google-Extended\nUser-agent: Applebot-Extended\nUser-agent: meta-externalagent\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private/\n");
  assert.equal(r.by_role.training.state, "closed");
  assert.equal(r.by_role.answers.state, "open");
  const gpt = r.crawlers.find((c) => c.token === "GPTBot");
  assert.equal(gpt.allowed, false);
  assert.equal(gpt.rule, "Disallow: /");
  assert.match(gpt.decided_by, /naming GPTBot/);
  assert.equal(r.signals.usage_token_ai_training, "not declared");
  assert.ok(r.summary.some((l) => /does not declare the shared/.test(l)));
});

test("Explain: path matters, signals are read, empty and odd inputs do not throw", () => {
  const txt = "User-agent: *\nDisallow: /private/\nContent-Signal: ai-train=no, search=yes\n\nUser-agent: __usage_ai-training\nDisallow: /\n";
  assert.equal(explainRobots(txt, { path: "/private/x" }).by_role.search.state, "closed");
  const home = explainRobots(txt);
  assert.equal(home.by_role.search.state, "open");
  assert.equal(home.signals.usage_token_ai_training, "declared: no AI training");
  assert.deepEqual(home.signals.content_signal, { "ai-train": "no", search: "yes" });
  assert.equal(explainRobots("").by_role.training.state, "open");
  assert.equal(explainRobots(undefined).crawlers.length, 17);
  assert.equal(explainRobots("x", { path: "no-slash" }).path, "/no-slash");
  assert.doesNotThrow(() => explainRobots("User-agent: *\nDisallow: /(((((((((((((((((((((((((a*)*)*)*)*)*)*$\n".repeat(200), { path: "/" + "a".repeat(400) }));
});

test("Live check: reads the file, says who decided, uses a generic client name", async () => {
  const t = makeEnv({ sites: { "example.org": { "/robots.txt": { body: "User-agent: GPTBot\nDisallow: /\n" }, "/llms.txt": { body: "# Example\n" } } } });
  const r = await liveCheck("https://Example.org/some/page?x=1", { fetchImpl: t.env.__fetch });
  assert.equal(r.site, "example.org");
  assert.equal(r.reading, "parsed");
  assert.equal(r.llms_txt, "present");
  assert.equal(r.crawlers.find((c) => c.token === "GPTBot").allowed, false);
  assert.equal(r.crawlers.find((c) => c.token === "ClaudeBot").allowed, true);
  assert.deepEqual(t.calls.map((c) => c.url).sort(), ["https://example.org/llms.txt", "https://example.org/robots.txt"]);
  assert.equal(t.calls[0].ua, LIVE_UA);
  assert.doesNotMatch(LIVE_UA, /@|github|https?:/, "the client name carries no contact detail");
});

test("Live check: never guesses when the site refuses, fails or times out", async () => {
  const sites = {
    "denied.example.org": { "/robots.txt": { status: 403 } },
    "broken.example.org": { "/robots.txt": { status: 503 } },
    "slow.example.org": { "/robots.txt": { throw: "TimeoutError" } },
    "nofile.example.org": {},
    "html.example.org": { "/robots.txt": { body: "<!doctype html><html><body>Hello</body></html>", type: "text/html" } },
  };
  const t = makeEnv({ sites });
  for (const [host, reading] of [["denied.example.org", "access_denied"], ["broken.example.org", "server_error"], ["slow.example.org", "network_error"], ["unknown.example.org", "network_error"]]) {
    const r = await liveCheck(host, { fetchImpl: t.env.__fetch });
    assert.equal(r.reading, reading, host);
    assert.equal(r.definite, false);
    assert.equal(r.crawlers, undefined, "no verdict without a definite reading");
  }
  const none = await liveCheck("nofile.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(none.reading, "no_file");
  assert.equal(none.by_role.training.state, "open");
  const html = await liveCheck("html.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(html.reading, "html_not_robots");
  assert.equal(html.definite, false, "an HTML page may be a block page shown to our reader");
});

test("Live check: RFC 9309 readings for other 4xx answers and for robots.txt served as text/html", async () => {
  const t = makeEnv({ sites: {
    "gone.example.org": { "/robots.txt": { status: 451 } },
    "typed.example.org": { "/robots.txt": { body: "User-agent: *\nDisallow: /\n", type: "text/html; charset=utf-8" } },
  } });
  const gone = await liveCheck("gone.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(gone.reading, "other_4xx");
  assert.equal(gone.definite, true);
  assert.equal(gone.by_role.training.state, "open");
  const typed = await liveCheck("typed.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(typed.reading, "parsed", "decided on the body, not the content type");
  assert.equal(typed.by_role.training.state, "closed");
});

test("Live check: redirects are followed only to public https addresses", async () => {
  const t = makeEnv({ sites: {
    "moved.example.org": { "/robots.txt": { status: 301, location: "https://www.moved.example.org/robots.txt" } },
    "www.moved.example.org": { "/robots.txt": { body: "User-agent: GPTBot\nDisallow: /\n" } },
    "evil.example.org": { "/robots.txt": { status: 302, location: "http://10.0.0.5:8080/internal/status?x=1" } },
    "evil2.example.org": { "/robots.txt": { status: 302, location: "https://127.0.0.1.nip.io/robots.txt" } },
    "loop.example.org": { "/robots.txt": { status: 302, location: "/robots.txt" } },
  } });
  const ok = await liveCheck("moved.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(ok.reading, "parsed");
  assert.equal(ok.redirected_to_host, "www.moved.example.org");
  for (const h of ["evil.example.org", "evil2.example.org", "loop.example.org"]) {
    const r = await liveCheck(h, { fetchImpl: t.env.__fetch });
    assert.equal(r.reading, "network_error", h);
    assert.equal(r.definite, false);
  }
  assert.ok(!t.calls.some((c) => /10\.0\.0\.5|127\.0\.0\.1/.test(c.url)), "no request to a private address");
  assert.ok(t.calls.filter((c) => c.url.includes("loop.example.org/robots.txt")).length <= 6, "at most 5 redirects followed");
});

test("Parser: hostile lines cost linear time", async () => {
  const { parseRobots, summarize } = await import("../src/robots.js");
  const { buildPolicy } = await import("../src/policy.js");
  const t0 = Date.now();
  parseRobots("#".repeat(160000) + "\u2028x");
  summarize("#".repeat(160000) + "\u2028x\nUser-agent: *\nDisallow: /" + "*a".repeat(3000) + "\n");
  buildPolicy({ training: "no", existing: "#".repeat(80000) + "\u2028x" });
  explainRobots("User-agent: *\n" + ("Disallow: /*" + "a".repeat(70) + "b\n").repeat(1300), { path: "/" + "a".repeat(499) });
  assert.ok(Date.now() - t0 < 2000, `took ${Date.now() - t0} ms`);
});

test("Live check: refuses addresses that are not public domain names", async () => {
  const t = makeEnv();
  for (const bad of ["", "localhost", "127.0.0.1", "10.0.0.1", "[::1]", "http://169.254.169.254/latest/meta-data", "intranet", "a.local", "foo.internal", "exa mple.org", "javascript:alert(1)", "-bad-.org", "x".repeat(300) + ".org", "user:pass@", "metadata.google.internal"]) {
    const r = await liveCheck(bad, { fetchImpl: t.env.__fetch });
    assert.equal(r.error, "invalid_site", JSON.stringify(bad));
  }
  assert.equal(t.calls.length, 0, "no request leaves for an invalid address");
});

test("Live check: a huge robots.txt is cut at 512 KB and still answered", async () => {
  const body = "User-agent: GPTBot\nDisallow: /\n" + "# filler line to make the file large\n".repeat(40000);
  const t = makeEnv({ sites: { "big.example.org": { "/robots.txt": { body } } } });
  const r = await liveCheck("big.example.org", { fetchImpl: t.env.__fetch });
  assert.equal(r.reading, "parsed");
  assert.ok(r.file.bytes <= 512 * 1024);
  assert.equal(r.crawlers.find((c) => c.token === "GPTBot").allowed, false);
});

test("Atlas lookup: shard name is the first byte of SHA-1, www variant is tried", async () => {
  assert.equal(await shardKey("example.org"), "20"); // first byte of sha1("example.org"), computed with node:crypto
  const cols = ["origin", "GPTBot"];
  const shards = { [await shardKey("www.site.org")]: { "www.site.org": ["https://www.site.org", "blocked"] } };
  const load = async (k) => shards[k] || null;
  const r = await atlasLookup("site.org", load, cols);
  assert.deepEqual(r, { found: true, host: "www.site.org", row: { origin: "https://www.site.org", GPTBot: "blocked" } });
  assert.equal((await atlasLookup("other.org", load, cols)).found, false);
  assert.equal((await atlasLookup("__proto__", load, cols)).error, "invalid_site");
});

test("Game: same day, same game; eight distinct sites; answers match the data", () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ h: `site${i}.org`, o: `www.site${i}.org`, b: { GPTBot: i % 3 === 0 ? "blocked" : "allowed", ClaudeBot: i % 4 === 0 ? "blocked" : "allowed", "Google-Extended": "allowed", CCBot: "partial", "OAI-SearchBot": "allowed", PerplexityBot: "allowed", "ChatGPT-User": "allowed" }, all: 0, n: i % 3 === 0 ? 2 : 0 }));
  const a = dailyGame(items, "2026-12-05"), b = dailyGame(items, "2026-12-05"), c = dailyGame(items, "2026-12-06");
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.q.map((q) => q.h), c.q.map((q) => q.h));
  assert.equal(a.q.length, 8);
  assert.equal(new Set(a.q.map((q) => q.h)).size, 8);
  assert.equal(a.q.filter((q) => !q.a).length, 4, "half of the questions are closed cases when the data allows");
  for (const q of a.q) {
    const it = items.find((i) => i.h === q.h);
    assert.equal(it.b[q.t], q.a ? "allowed" : "blocked");
  }
  assert.equal(dailyGame([], "2026-12-05").q.length, 0);
  assert.equal(dailyGame(items.slice(0, 3), "2026-12-05").q.length, 3);
});

test("Lab: every hypothesis of HYPOTHESES.md is present, verdicts follow the pre-set rules", () => {
  assert.deepEqual(HYPOTHESES.map((h) => h.id), ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "B1", "C1", "D1", "E1", "F1", "G1", "H1", "I1", "I2", "J1"]);
  const results = { collected_paris: "test", hypotheses: { A1: { count: 5, of: 1000, value_pct: 0.5, verdict: "CONFIRMED" }, A2: { count: 100, of: 1000, value_pct: 10, verdict: "REFUTED" } } };
  const rep = labReport(results, []);
  assert.equal(rep.find((r) => r.id === "A2").verdict, "REFUTED");
  assert.equal(rep.find((r) => r.id === "A3").verdict, "PENDING", "a hypothesis without a measure stays pending");
  assert.ok(rep.filter((r) => r.kind === "live counter").every((r) => r.verdict === "PENDING"));
  const counters = [{ label: "page_policy", cls: "browser", n: 100 }, { label: "policy_copy", cls: "browser", n: 5 }, { label: "policy_copy", cls: "script", n: 500 }, { label: "game_start", cls: "browser", n: 50 }, { label: "game_finish", cls: "browser", n: 30 }, { label: "game_share", cls: "browser", n: 6 }, { label: "check_live", cls: "browser", n: 90 }, { label: "atlas_lookup", cls: "browser", n: 110 }];
  const rep2 = labReport(results, counters);
  assert.equal(rep2.find((r) => r.id === "B1").verdict, "REFUTED", "5% of 100 browser visits is under 10%; script events do not count");
  assert.equal(rep2.find((r) => r.id === "F1").verdict, "CONFIRMED");
  assert.equal(rep2.find((r) => r.id === "D1").verdict, "REFUTED");
  assert.equal(labReport(results, null).find((r) => r.id === "B1").verdict, "PENDING", "no counters: nothing is concluded");
});
