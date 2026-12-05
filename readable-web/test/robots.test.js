import test from "node:test";
import assert from "node:assert/strict";
import { matchPattern, parseRobots, evaluate, groupFor, verdictFor, summarize, verdictFromSummary, parseContentSignal, parseContentUsage, classifyFetch, normalizeHost } from "../src/robots.js";

test("RFC 9309: named group beats star, longest match, allow wins ties", () => {
  const p = parseRobots("User-agent: *\nDisallow: /private/\n\nUser-agent: GPTBot\nDisallow: /\nAllow: /press/\n");
  assert.equal(verdictFor(p, "GPTBot", "/").allowed, false);
  assert.equal(verdictFor(p, "gptbot", "/press/kit").allowed, true);
  assert.equal(verdictFor(p, "ClaudeBot", "/").allowed, true);
  assert.equal(verdictFor(p, "ClaudeBot", "/private/x").allowed, false);
  assert.equal(evaluate([{ type: "disallow", path: "/a" }, { type: "allow", path: "/a" }], "/a").allowed, true);
});

test("empty Disallow means allow everything; wildcards and $ work", () => {
  const p = parseRobots("User-agent: *\nDisallow:\n");
  assert.equal(verdictFor(p, "GPTBot", "/").allowed, true);
  assert.equal(evaluate([{ type: "disallow", path: "/*.pdf$" }], "/a/b.pdf").allowed, false);
  assert.equal(evaluate([{ type: "disallow", path: "/*.pdf$" }], "/a/b.pdf?x").allowed, true);
  assert.equal(evaluate([{ type: "disallow", path: "/$" }], "/").allowed, false);
  assert.equal(evaluate([{ type: "disallow", path: "/$" }], "/page").allowed, true);
});

test("several user-agent lines share one group; crawl-delay and sitemap do not split it", () => {
  const p = parseRobots("User-agent: GPTBot\nCrawl-delay: 5\nSitemap: https://e.com/s.xml\nUser-agent: CCBot\nDisallow: /\n");
  assert.equal(p.groups.length, 1);
  assert.equal(verdictFor(p, "GPTBot").allowed, false);
  assert.equal(verdictFor(p, "CCBot").allowed, false);
  assert.equal(p.sitemaps.length, 1);
});

test("a rule line ends the user-agent run", () => {
  const p = parseRobots("User-agent: a\nDisallow: /x\nUser-agent: b\nDisallow: /\n");
  assert.equal(p.groups.length, 2);
  assert.equal(verdictFor(p, "a").allowed, true);
  assert.equal(verdictFor(p, "b").allowed, false);
});

test("policy token: star never applies; named group decides", () => {
  const star = parseRobots("User-agent: *\nDisallow: /\n");
  assert.equal(groupFor(star, "__usage_ai-training").matched, null);
  assert.equal(summarize("User-agent: *\nDisallow: /\n").usage_ai_training, null);
  const draft = "User-Agent: __usage_ai-training\nDisallow: /\nAllow: /press-kit/\n";
  assert.equal(summarize(draft).usage_ai_training, "n");
  assert.equal(verdictFor(parseRobots(draft), "__usage_ai-training", "/press-kit/a").allowed, true);
  assert.equal(summarize("User-agent: __USAGE_AI-TRAINING\nAllow: /\n").usage_ai_training, "y");
  assert.equal(verdictFromSummary(summarize("User-agent: *\nDisallow: /\n"), "__usage_ai-training").state, "unstated");
});

test("Content-Signal (Cloudflare example) is read from the star group", () => {
  const s = summarize("User-Agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\n");
  assert.deepEqual(s.content_signal, { search: "yes", "ai-train": "no" });
  assert.equal(s.star_blocks_home, false);
  assert.deepEqual(parseContentSignal("ai-input=NO , search=maybe"), { "ai-input": "no" });
  assert.equal(summarize("User-agent: *\nAllow: /\n").content_signal, null);
});

test("Content-Usage (AIPREF attach draft) with and without a path", () => {
  assert.deepEqual(parseContentUsage("train-ai=n"), { path: "/", prefs: { "train-ai": "n" } });
  assert.deepEqual(parseContentUsage("/ai-ok/ train-ai=y"), { path: "/ai-ok/", prefs: { "train-ai": "y" } });
  assert.deepEqual(parseContentUsage("train-ai=y, search=n").prefs, { "train-ai": "y", search: "n" });
  assert.deepEqual(parseContentUsage('train-ai=y, train-ai, search=n, search="n"').prefs, {});
  assert.deepEqual(parseContentUsage("train-ai;allow=n, train-ai=y").prefs, { "train-ai": "y" });
  const s = summarize("User-agent: *\nContent-Usage: train-ai=n\nContent-Usage: /ai-ok/ train-ai=y\nAllow: /\n");
  assert.deepEqual(s.content_usage, { "train-ai": "n" });
});

test("summary: named states 1 blocked, 2 partial, 0 named without block", () => {
  const s = summarize("User-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /articles/\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: *\nDisallow: /admin/\n");
  assert.deepEqual(s.named, { gptbot: 1, claudebot: 2, perplexitybot: 0 });
  assert.equal(verdictFromSummary(s, "GPTBot").state, "blocked");
  assert.equal(verdictFromSummary(s, "ClaudeBot").state, "partial");
  assert.equal(verdictFromSummary(s, "CCBot").state, "allowed");
  assert.equal(s.star_blocks_home, false);
  const all = summarize("User-agent: *\nDisallow: /\n");
  assert.equal(verdictFromSummary(all, "CCBot").state, "blocked");
  assert.equal(verdictFromSummary(all, "CCBot").by, "*");
});

test("BOM, CRLF, comments, junk and huge input do not break the parser", () => {
  const s = summarize("﻿User-agent: GPTBot # the bot\r\nDisallow: / # all\r\n<html>junk\r\n: nothing\r\n");
  assert.equal(s.named.gptbot, 1);
  assert.equal(summarize("").groups, 0);
  assert.equal(summarize(null).groups, 0);
  const big = "User-agent: *\n" + "Disallow: /x\n".repeat(60000);
  assert.equal(summarize(big).star_group, true);
  const many = Array.from({ length: 900 }, (_, i) => `User-agent: bot${i}\nDisallow: /\n`).join("\n");
  assert.equal(Object.keys(summarize(many).named).length, 600);
  assert.doesNotThrow(() => evaluate([{ type: "disallow", path: "/(((" }], "/((("));
});

test("fetch classes and host normalization", () => {
  assert.equal(classifyFetch(200, "text/plain", "User-agent: *"), "parsed");
  assert.equal(classifyFetch(200, "text/html", "<!doctype html>"), "html_not_robots");
  assert.equal(classifyFetch(200, "", "  <html>"), "html_not_robots");
  assert.equal(classifyFetch(404), "no_file");
  assert.equal(classifyFetch(403), "access_denied");
  assert.equal(classifyFetch(503), "server_error");
  assert.equal(classifyFetch(null), "network_error");
  assert.equal(normalizeHost("https://WWW.Example.org/path?x#y"), "www.example.org");
  assert.equal(normalizeHost("user:pw@evil.com"), "evil.com");
  assert.equal(normalizeHost("localhost"), null);
  assert.equal(normalizeHost("127.0.0.1"), null);
  assert.equal(normalizeHost("a.internal"), null);
  assert.equal(normalizeHost("<script>"), null);
});

test("path patterns: same answers as RFC 9309 examples, and hostile patterns finish fast", () => {
  const yes = [["/", "/"], ["/", "/a/b"], ["/fish", "/fish.html"], ["/fish", "/fishheads/yummy.html"], ["/fish*", "/fish"], ["/fish/", "/fish/salmon.htm"], ["/*.php", "/index.php"], ["/*.php", "/folder/filename.php?parameters"], ["/*.php$", "/filename.php"], ["/fish*.php", "/fishheads/catfish.php?parameters"], ["*", "/anything"], ["/$", "/"], ["/a*b*c$", "/a-x-b-y-c"]];
  const no = [["/fish", "/Fish.asp"], ["/fish", "/catfish"], ["/fish/", "/fish"], ["/fish/", "/fish.html"], ["/*.php", "/windows.PHP"], ["/*.php$", "/filename.php?parameters"], ["/*.php$", "/filename.php/"], ["/$", "/a"], ["/a*b*c$", "/a-x-b-y-c-d"]];
  for (const [p, s] of yes) assert.equal(matchPattern(p, s), true, `${p} should match ${s}`);
  for (const [p, s] of no) assert.equal(matchPattern(p, s), false, `${p} should not match ${s}`);
  const evil = "/" + "*a".repeat(40) + "*b";
  const t0 = performance.now();
  assert.equal(matchPattern(evil, "/" + "a".repeat(5000)), false);
  assert.equal(evaluate([{ type: "disallow", path: evil + "$" }], "/" + "a".repeat(5000)).allowed, true);
  assert.ok(performance.now() - t0 < 200, "a pattern built to stall a regular expression is answered in milliseconds");
});
