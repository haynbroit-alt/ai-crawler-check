import test from "node:test";
import assert from "node:assert/strict";
import { buildPolicy, policyBlock, BEGIN } from "../src/policy.js";
import { parseRobots, verdictFor, summarize } from "../src/robots.js";

const D = { date: "2026-12-05" };

test("default choice: no training, AI answers yes, user fetch yes", () => {
  const r = buildPolicy({}, D);
  assert.equal(r.self_check.all_ok, true);
  const p = parseRobots(r.robots_txt);
  for (const t of ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "CCBot"]) assert.equal(verdictFor(p, t).allowed, false, t);
  for (const t of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User", "Googlebot", "Bingbot"]) assert.equal(verdictFor(p, t).allowed, true, t);
  const s = summarize(r.robots_txt);
  assert.equal(s.usage_ai_training, "n");
  assert.deepEqual(s.content_signal, { "ai-train": "no", "ai-input": "yes" });
  assert.deepEqual(s.content_usage, { "train-ai": "n", "ai-use": "y" });
  assert.equal(/^\s*Allow\s*:/im.test(r.added_block), false, "the block never writes an Allow line");
});

test("all eight combinations pass their own check on an empty file", () => {
  for (const training of [true, false]) for (const answers of [true, false]) for (const user of [true, false]) {
    const r = buildPolicy({ training, answers, user }, D);
    assert.equal(r.self_check.all_ok, true, JSON.stringify({ training, answers, user }));
    assert.equal(r.self_check.crawlers.length, 13);
  }
});

test("merge keeps the owner's rules and does not touch other crawlers", () => {
  const existing = "User-agent: *\nDisallow: /admin/\nDisallow: /cart\n\nUser-agent: Googlebot\nAllow: /\n\nSitemap: https://shop.example/sitemap.xml\n";
  const r = buildPolicy({ existing, training: "no" }, D);
  assert.equal(r.self_check.all_ok, true);
  assert.ok(r.robots_txt.startsWith(existing.trim()));
  const p = parseRobots(r.robots_txt);
  assert.equal(verdictFor(p, "OAI-SearchBot", "/admin/x").allowed, false, "AI search bots still follow the owner's general rules");
  assert.equal(verdictFor(p, "OAI-SearchBot", "/").allowed, true);
  assert.equal(verdictFor(p, "Bingbot", "/cart").allowed, false);
  assert.equal(verdictFor(p, "Googlebot", "/admin/").allowed, true);
  assert.equal(p.sitemaps.length, 1);
});

test("running the builder twice replaces the old block instead of stacking", () => {
  const once = buildPolicy({ existing: "User-agent: *\nDisallow: /x\n", training: false }, D).robots_txt;
  const twice = buildPolicy({ existing: once, training: true, answers: false }, D);
  assert.equal(twice.robots_txt.split(BEGIN).length - 1, 1);
  assert.equal(twice.self_check.all_ok, true);
  assert.equal(verdictFor(parseRobots(twice.robots_txt), "GPTBot").allowed, true);
  assert.equal(verdictFor(parseRobots(twice.robots_txt), "PerplexityBot").allowed, false);
});

test("an owner line that fights the choice is found and named, not rewritten", () => {
  const existing = "User-agent: GPTBot\nAllow: /\n\nUser-agent: *\nDisallow: /tmp\n";
  const r = buildPolicy({ existing, training: false }, D);
  assert.equal(r.self_check.all_ok, false);
  const row = r.self_check.crawlers.find((c) => c.token === "GPTBot");
  assert.equal(row.result, "allowed");
  assert.deepEqual(row.fix, [{ line: 2, text: "Allow: /" }]);
  assert.ok(r.warnings.some((w) => w.includes("GPTBot") && w.includes("line 2")));
  assert.ok(r.robots_txt.includes("User-agent: GPTBot\nAllow: /"), "owner text is kept as it was");
});

test("a site closed to everyone cannot be opened by the builder", () => {
  const r = buildPolicy({ existing: "User-agent: *\nDisallow: /\n", training: true, answers: true, user: true }, D);
  assert.equal(r.self_check.all_ok, false);
  assert.ok(r.warnings.some((w) => w.includes("line 2")));
  assert.equal(verdictFor(parseRobots(r.robots_txt), "Googlebot").allowed, false);
});

test("contradicting older preference lines are reported", () => {
  const r = buildPolicy({ existing: "User-agent: *\nContent-Signal: ai-train=yes\nAllow: /\n", training: false }, D);
  assert.ok(r.warnings.some((w) => w.includes("ai-train=yes")));
  const t = buildPolicy({ existing: "User-agent: __usage_ai-training\nAllow: /\n", training: false }, D);
  assert.equal(t.self_check.all_ok, false);
});

test("a group written after our block is not captured by our star group", () => {
  const block = policyBlock({ training: false }, "2026-12-05");
  const later = block + "\nUser-agent: SomeBot\nDisallow: /\n";
  // a parser that ignores Content-Signal and Content-Usage lines entirely:
  const stripped = later.split("\n").filter((l) => !/^content-(signal|usage)/i.test(l.trim())).join("\n");
  assert.equal(verdictFor(parseRobots(stripped), "Googlebot").allowed, true);
  assert.equal(verdictFor(parseRobots(stripped), "SomeBot").allowed, false);
});

test("hostile input is handled as text", () => {
  const r = buildPolicy({ existing: "<script>alert(1)</script>\nUser-agent: *\nDisallow: /a\n" + "x".repeat(300000), training: "maybe", answers: 0, user: "1" }, D);
  assert.equal(typeof r.robots_txt, "string");
  assert.equal(r.choices.ai_training, false);
  assert.equal(r.choices.ai_answers_and_search, false);
  assert.equal(r.choices.user_requested_fetch, true);
  assert.ok(r.robots_txt.length < 210000);
});

test("policy block never joins the owner's last open group", async () => {
  const r = buildPolicy({ training: "no", answers: "yes", user: "yes", existing: "User-agent: AhrefsBot\nCrawl-delay: 10\n" });
  assert.equal(verdictFor(parseRobots(r.robots_txt), "AhrefsBot", "/").allowed, true);
  assert.equal(r.self_check.all_ok, true);
  const star = buildPolicy({ training: "no", existing: "User-agent: *\nCrawl-delay: 10\n" });
  assert.equal(verdictFor(parseRobots(star.robots_txt), "Googlebot", "/").allowed, true);
  const c = buildPolicy({ training: "Yes", answers: " NO ", user: "on" }).choices;
  assert.deepEqual([c.ai_training, c.ai_answers_and_search, c.user_requested_fetch], [true, false, true]);
});
