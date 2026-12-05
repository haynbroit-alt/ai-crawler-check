// Turns a raw Atlas collection into: the public dataset files, lookup shards, the statistics the
// site shows, the game items, and the results of the pre-registered data hypotheses.
// Usage: node scripts/aggregate.mjs [data/raw/atlas-DATE.jsonl.gz]   (default: the latest one)
// Its output is committed, so a deployment needs no build step. A test checks that the committed
// files are exactly what this script produces from the raw collection.
import fs from "node:fs";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { BOTS } from "../src/bots.js";
import { verdictFromSummary, isDefinite } from "../src/robots.js";
import { SET_LABELS } from "../src/samples.js";

const root = new URL("..", import.meta.url).pathname;
let [, , input] = process.argv;
if (!input) {
  // no argument: take the most recent collection in data/raw
  const rawDir = `${root}data/raw`;
  const files = fs.existsSync(rawDir) ? fs.readdirSync(rawDir).filter((f) => /^atlas-\d{4}-\d{2}-\d{2}\.jsonl(\.gz)?$/.test(f)).sort() : [];
  if (!files.length) { console.error("no collection found in data/raw; usage: aggregate.mjs <atlas-DATE.jsonl[.gz]>"); process.exit(2); }
  input = `${rawDir}/${files[files.length - 1]}`;
}
const buf = fs.readFileSync(input);
const rows = (input.endsWith(".gz") ? zlib.gunzipSync(buf) : buf).toString("utf8").trim().split("\n").map((l) => JSON.parse(l));
const metaPath = input.replace(/\.jsonl(\.gz)?$/, ".meta.json");
const runMeta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, "utf8")) : {};
// Quality rule, written on 2026-12-05 before the collection it first applies to (see HYPOTHESES.md,
// "Collection quality rule"): a collection where more than 20% of origins gave a network error is
// not used, because the sites that failed are not a random sample. The rule looks at the network,
// never at the results.
const MAX_NETWORK_ERROR_SHARE = 0.2;
const networkErrors = rows.filter((r) => r.k === "network_error").length;
const quality = { origins: rows.length, network_errors: networkErrors, network_error_share: Math.round((networkErrors / rows.length) * 10000) / 10000, max_allowed: MAX_NETWORK_ERROR_SHARE, passed: networkErrors / rows.length <= MAX_NETWORK_ERROR_SHARE };
if (!quality.passed) { console.error("collection refused by the quality rule:", JSON.stringify(quality)); process.exit(3); }
const date = (input.match(/atlas-(\d{4}-\d{2}-\d{2})/) || [])[1] || runMeta.date;
const siteMeta = JSON.parse(fs.readFileSync(`${root}data/sites-${runMeta.yyyymm || "202610"}.meta.json`, "utf8"));

const host = (o) => o.replace(/^https?:\/\//, "");
const sumOf = (r) => (r.k === "parsed" ? r : { named: {}, star_group: false, star_blocks_home: false });
const state = (r, token) => verdictFromSummary(sumOf(r), token).state;
const TRAINING = BOTS.filter((b) => b.role === "training").map((b) => b.token);

function statsFor(list) {
  const kinds = {};
  for (const r of list) kinds[r.k] = (kinds[r.k] || 0) + 1;
  const def = list.filter((r) => isDefinite(r.k));
  const bots = {};
  for (const b of BOTS) {
    let blocked = 0, named = 0, partial = 0;
    for (const r of def) {
      const s = sumOf(r);
      const v = verdictFromSummary(s, b.token);
      if (v.state === "blocked") { blocked++; if (v.by === "named") named++; }
      else if (v.state === "partial") partial++;
    }
    bots[b.token] = { blocked, blocked_by_name: named, partial };
  }
  const count = (f) => def.filter(f).length;
  const llDen = list.filter((r) => r.ll === 0 || r.ll === 1).length;
  return {
    origins: list.length,
    readings: kinds,
    definite: def.length,
    bots,
    closed_to_all: count((r) => r.star_blocks_home === true),
    blocks_any_training_token_by_name: count((r) => TRAINING.some((t) => (r.named || {})[t.toLowerCase()] === 1)),
    usage_token: { declared: count((r) => r.usage_ai_training != null), no_training: count((r) => r.usage_ai_training === "n"), training_ok: count((r) => r.usage_ai_training === "y") },
    content_signal: {
      declared: count((r) => r.content_signal != null),
      ai_train_no: count((r) => r.content_signal?.["ai-train"] === "no"), ai_train_yes: count((r) => r.content_signal?.["ai-train"] === "yes"),
      ai_input_no: count((r) => r.content_signal?.["ai-input"] === "no"), ai_input_yes: count((r) => r.content_signal?.["ai-input"] === "yes"),
      search_no: count((r) => r.content_signal?.search === "no"), search_yes: count((r) => r.content_signal?.search === "yes"),
    },
    content_usage: { declared: count((r) => r.content_usage != null), train_ai_n: count((r) => r.content_usage?.["train-ai"] === "n"), train_ai_y: count((r) => r.content_usage?.["train-ai"] === "y") },
    llms_txt: { valid: list.filter((r) => r.ll === 1).length, checked: llDen },
  };
}

const sets = {};
for (const key of Object.keys(SET_LABELS)) {
  const list = rows.filter((r) => r.sets.includes(key));
  if (list.length) sets[key] = { label: SET_LABELS[key], ...statsFor(list) };
}

// Most often blocked product tokens, counted in the world top 10,000 (named group, "/" disallowed)
const top10k = rows.filter((r) => r.sets.includes("top10k") && isDefinite(r.k));
const tokenCounts = {};
for (const r of top10k) for (const [t, v] of Object.entries(r.named || {})) if (v === 1) tokenCounts[t] = (tokenCounts[t] || 0) + 1;
const top_blocked_tokens = Object.entries(tokenCounts).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([token, origins]) => ({ token, origins }));

// ---- Pre-registered data hypotheses (HYPOTHESES.md, block A) ----
const T = sets.top10k;
const pct = (a, b) => (b ? Math.round((a / b) * 10000) / 100 : null);
const frac = (a, b) => (b ? a / b : NaN); // verdicts compare exact fractions, never rounded ones
const gptNamed = top10k.filter((r) => (r.named || {}).gptbot === 1);
const gptNamedAlsoSearch = gptNamed.filter((r) => state(r, "OAI-SearchBot") === "blocked").length;
const ccShares = Object.entries(sets).filter(([k]) => k.startsWith("cc-")).map(([k, s]) => ({ set: k, label: s.label, definite: s.definite, blocked: s.bots.GPTBot.blocked, share: pct(s.bots.GPTBot.blocked, s.definite) })).sort((a, b) => b.share - a.share);
const hi = ccShares[0], lo = ccShares[ccShares.length - 1];
const hyp = {
  A1: { measure: "share of top-10,000 origins with a definite reading that declare __usage_ai-training", value_pct: pct(T.usage_token.declared, T.definite), count: T.usage_token.declared, of: T.definite, verdict: frac(T.usage_token.declared, T.definite) < 0.01 ? "CONFIRMED" : "REFUTED" },
  A2: { measure: "share of top-10,000 origins with a definite reading that block GPTBot from the home page", value_pct: pct(T.bots.GPTBot.blocked, T.definite), count: T.bots.GPTBot.blocked, of: T.definite, verdict: frac(T.bots.GPTBot.blocked, T.definite) > 0.15 ? "CONFIRMED" : "REFUTED" },
  A3: { measure: "top-10,000 origins declaring Content-Signal vs declaring __usage_ai-training", content_signal: T.content_signal.declared, usage_token: T.usage_token.declared, verdict: T.content_signal.declared > T.usage_token.declared ? "CONFIRMED" : "REFUTED" },
  A4: { measure: "highest and lowest share of origins blocking GPTBot among the 32 country samples", highest: hi, lowest: lo, ratio: lo && lo.share > 0 ? Math.round((hi.share / lo.share) * 100) / 100 : null, verdict: lo && (lo.share === 0 ? hi.share > 0 : hi.blocked * lo.definite >= 3 * lo.blocked * hi.definite) ? "CONFIRMED" : "REFUTED" },
  A5: { measure: "among top-10,000 origins blocking GPTBot by name, share that also block OAI-SearchBot", value_pct: pct(gptNamedAlsoSearch, gptNamed.length), count: gptNamedAlsoSearch, of: gptNamed.length, verdict: frac(gptNamedAlsoSearch, gptNamed.length) < 0.5 ? "CONFIRMED" : "REFUTED" },
  A6: { measure: "share of top-10,000 origins (answering /llms.txt with a definite status) that serve a valid llms.txt", value_pct: pct(T.llms_txt.valid, T.llms_txt.checked), count: T.llms_txt.valid, of: T.llms_txt.checked, verdict: frac(T.llms_txt.valid, T.llms_txt.checked) < 0.1 ? "CONFIRMED" : "REFUTED" },
};

// ---- Public dataset files ----
const cols = ["origin", "rank_bucket", "sets", "fetched_at", "robots_status", "reading", "redirected_to_host", "bytes", "groups", "closed_to_all",
  ...BOTS.map((b) => b.token), "usage_ai_training", "content_signal_search", "content_signal_ai_input", "content_signal_ai_train",
  "content_usage_train_ai", "content_usage_ai_use", "content_usage_search", "sitemap_lines", "llms_txt_valid", "named_tokens", "tokens_blocked_by_name"];
const q = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const flat = rows.map((r) => {
  const d = isDefinite(r.k);
  const o = {
    origin: r.o, rank_bucket: r.r, sets: r.sets.join("|"), fetched_at: r.t, robots_status: r.st, reading: r.k, redirected_to_host: r.fh || "", bytes: r.by ?? "",
    groups: r.groups ?? "", closed_to_all: d ? (r.star_blocks_home ? 1 : 0) : "",
  };
  for (const b of BOTS) o[b.token] = d ? state(r, b.token) : "";
  o.usage_ai_training = d ? r.usage_ai_training || "" : "";
  o.content_signal_search = r.content_signal?.search || ""; o.content_signal_ai_input = r.content_signal?.["ai-input"] || ""; o.content_signal_ai_train = r.content_signal?.["ai-train"] || "";
  o.content_usage_train_ai = r.content_usage?.["train-ai"] || ""; o.content_usage_ai_use = r.content_usage?.["ai-use"] || ""; o.content_usage_search = r.content_usage?.search || "";
  o.sitemap_lines = r.sitemaps ?? ""; o.llms_txt_valid = r.ll === null || r.ll === undefined ? "" : r.ll;
  o.named_tokens = r.named_tokens ?? "";
  o.tokens_blocked_by_name = Object.entries(r.named || {}).filter(([, v]) => v === 1).map(([t]) => t).slice(0, 80).join(";");
  return o;
});
const slug = `readable-web-atlas-${date}`;
fs.rmSync(`${root}public/data`, { recursive: true, force: true });
fs.rmSync(`${root}public/_atlas`, { recursive: true, force: true });
fs.rmSync(`${root}public/_sets`, { recursive: true, force: true });
fs.mkdirSync(`${root}public/_sets`, { recursive: true });
fs.mkdirSync(`${root}public/data`, { recursive: true });
fs.mkdirSync(`${root}public/_atlas`, { recursive: true });
const csv = cols.join(",") + "\n" + flat.map((o) => cols.map((c) => q(o[c])).join(",")).join("\n") + "\n";
fs.writeFileSync(`${root}public/data/${slug}.csv`, csv);
const license = "CC BY-SA 4.0";
const about = {
  name: "Readable Web Atlas", collected: date, license, license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
  cite_as: `Readable Web Atlas, collection of ${date}, https://github.com/haynbroit-alt/ai-crawler-check`,
  site_list: siteMeta, run: runMeta, columns: cols,
  states: { blocked: "the home page path / is disallowed for this token (by a group naming it, or by the * group)", partial: "a group names this token and disallows some paths, but not /", allowed: "the home page path / is allowed", "": "no definite reading of robots.txt for this origin" },
};
// The CSV is the data. This small JSON file describes it (columns, license, method, counts).
fs.writeFileSync(`${root}public/data/${slug}.about.json`, JSON.stringify({ ...about, rows: flat.length, csv: `${slug}.csv` }, null, 1) + "\n");
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
fs.writeFileSync(`${root}public/data/SHA256SUMS`, [`${slug}.csv`, `${slug}.about.json`].map((f) => `${sha(`${root}public/data/${f}`)}  ${f}`).join("\n") + "\n");

// ---- Lookup shards: public/_atlas/<2 hex of sha1(host)>.json ----
const shards = {};
for (let i = 0; i < rows.length; i++) {
  const h = host(rows[i].o);
  const key = crypto.createHash("sha1").update(h).digest("hex").slice(0, 2);
  (shards[key] ||= {})[h] = cols.map((c) => flat[i][c]); // values in the order of "columns"
}
for (const [k, v] of Object.entries(shards)) fs.writeFileSync(`${root}public/_atlas/${k}.json`, JSON.stringify(v));

// ---- Per-sample listings (not for the 10,000 list: its page shows totals and the download) ----
const LIST_TOKENS = ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "OAI-SearchBot", "PerplexityBot"];
for (const key of Object.keys(sets)) {
  if (key === "top10k") continue;
  const list = rows.map((r, i) => [r, flat[i]]).filter(([r]) => r.sets.includes(key)).sort((a, b) => a[0].r - b[0].r || a[0].o.localeCompare(b[0].o));
  fs.writeFileSync(`${root}public/_sets/${key}.json`, JSON.stringify({ tokens: LIST_TOKENS, rows: list.map(([r, f]) => ({ h: host(r.o), r: r.r, k: r.k, s: LIST_TOKENS.map((t) => (f[t] || "?")[0]).join(""), ut: f.usage_ai_training || "", cs: f.content_signal_ai_train || "" })) }));
}

// ---- Game items: well-known sites with a definite reading ----
const game = rows.filter((r) => r.sets.includes("known") && isDefinite(r.k)).map((r) => ({
  h: host(r.o).replace(/^www\./, ""), o: host(r.o),
  b: Object.fromEntries(BOTS.filter((b) => b.role !== "search").map((b) => [b.token, state(r, b.token)])),
  all: r.star_blocks_home ? 1 : 0, ut: r.usage_ai_training || null, cs: r.content_signal || null, ll: r.ll ?? null,
  n: Object.values(r.named || {}).filter((v) => v === 1).length,
}));

const paris = (iso) => (iso ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" }).format(new Date(iso)) : null);
const stats = {
  collected: date, collected_paris: runMeta.started ? `${paris(runMeta.started)} to ${paris(runMeta.finished)} (Europe/Paris)` : date, slug, license, site_list_month: siteMeta.yyyymm, origins: rows.length,
  run: { started: runMeta.started, finished: runMeta.finished, runner: runMeta.runner, run_id: runMeta.run_id, user_agent: runMeta.user_agent, shards: runMeta.shards || 1 }, quality,
  sets, top_blocked_tokens, country_gptbot: ccShares, hypotheses: hyp,
  files: { csv: `/data/${slug}.csv`, about: `/data/${slug}.about.json`, csv_bytes: Buffer.byteLength(csv) },
  columns: cols,
};
fs.writeFileSync(`${root}data/atlas-stats.json`, JSON.stringify(stats, null, 1) + "\n");
fs.writeFileSync(`${root}data/game.json`, JSON.stringify(game) + "\n");
// The verdicts of the pre-registered data hypotheses are those of the FIRST collection. They are
// written once, committed, and never recomputed from later collections.
const frozen = `${root}data/results-first-collection.json`;
if (!fs.existsSync(frozen)) fs.writeFileSync(frozen, JSON.stringify({ collected: date, collected_paris: stats.collected_paris, run: stats.run, quality, source_file: input.split("/").pop(), hypotheses: hyp }, null, 1) + "\n");
console.log("rows", rows.length, "definite top10k", T.definite, "game items", game.length, "shards", Object.keys(shards).length);
console.log(JSON.stringify(hyp, null, 1));
