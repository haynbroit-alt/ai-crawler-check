import fs from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const lines = fs.readFileSync(root + "data/brands.tsv", "utf8").trim().split("\n").map(l => l.split("\t"));
const uniq = [...new Set(lines.map(l => l[2]))];
const res = {};
for (const d of uniq) {
  let j = null;
  for (let a = 0; a < 2 && !j; a++) {
    try { const r = await fetch(`https://ai-crawler-check.lasto.workers.dev/api/check?domain=${d}`); j = await r.json(); } catch (e) { await new Promise(r => setTimeout(r, 2000)); }
  }
  res[d] = j; process.stdout.write(".");
  await new Promise(r => setTimeout(r, 1100));
}
fs.writeFileSync(root + "data/raw-checks.json", JSON.stringify(res, null, 1));
const today = new Date().toISOString().slice(0, 10);
const rows = lines.map(([category, brand, domain]) => {
  const j = res[domain];
  const failed = !j || !j.ok || (j.robots_txt?.interpretation || "").endsWith("all_disallowed") || !j.homepage?.status;
  if (failed) return { ok: false, category, brand, domain, robots_status: j?.robots_txt?.status ?? null, robots_interpretation: j?.robots_txt?.interpretation ?? "no_result", homepage_status: j?.homepage?.status ?? null, checked_at: j?.checked_at ?? null };
  return { ok: true, category, brand, domain, robots_status: j.robots_txt.status, robots_interpretation: j.robots_txt.interpretation,
    answers_and_search_allowed: j.summary.answers_and_search.allowed, answers_and_search_total: j.summary.answers_and_search.total,
    user_triggered_allowed: j.summary.user_triggered.allowed, training_allowed: j.summary.training.allowed, training_total: j.summary.training.total,
    blocked_tokens: j.summary.blocked_tokens, homepage_status: j.homepage.status, homepage_words: j.homepage.visible_words ?? null,
    jsonld_blocks: j.homepage.jsonld_blocks ?? null, llms_txt_present: !!j.llms_txt?.present, checked_at: j.checked_at };
});
const seed = { collected: today, slug: today.slice(0, 7), categories: new Set(lines.map(l => l[0])).size, rows };
fs.writeFileSync(root + "data/seed.json", JSON.stringify(seed, null, 1));
console.log("\nrows", rows.length, "ok", rows.filter(r => r.ok).length);
for (const r of rows.filter(r => !r.ok)) console.log("FAIL", r.domain, r.robots_status, r.robots_interpretation, r.homepage_status);
