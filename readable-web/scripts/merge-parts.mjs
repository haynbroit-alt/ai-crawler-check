// Merges the shard files of one collection (atlas-<date>.part<i>.jsonl + .meta.json) into
// atlas-<date>.jsonl + atlas-<date>.meta.json, in site-list order, then deletes the parts.
// Usage: node scripts/merge-parts.mjs
import fs from "node:fs";

const raw = new URL("../data/raw/", import.meta.url).pathname;
const parts = fs.readdirSync(raw).filter((f) => /^atlas-\d{4}-\d{2}-\d{2}\.part\d+\.jsonl$/.test(f)).sort();
if (!parts.length) { console.error("no part files in data/raw"); process.exit(2); }
const dates = [...new Set(parts.map((f) => f.slice(6, 16)))];
if (dates.length !== 1) { console.error("parts from more than one date:", dates); process.exit(2); }
const date = dates[0];
const rows = parts.flatMap((f) => fs.readFileSync(raw + f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
rows.sort((a, b) => a.r - b.r || a.o.localeCompare(b.o));
const metas = parts.map((f) => JSON.parse(fs.readFileSync(raw + f.replace(/\.jsonl$/, ".meta.json"), "utf8")));
const kinds = {};
for (const r of rows) kinds[r.k] = (kinds[r.k] || 0) + 1;
const meta = {
  ...metas[0], shard: null, shards: metas.length,
  started: metas.map((m) => m.started).sort()[0], finished: metas.map((m) => m.finished).sort().pop(),
  origins: rows.length, kinds, first_pass_network_errors: metas.reduce((s, m) => s + (m.first_pass_network_errors || 0), 0),
};
fs.writeFileSync(`${raw}atlas-${date}.jsonl`, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
fs.writeFileSync(`${raw}atlas-${date}.meta.json`, JSON.stringify(meta, null, 1) + "\n");
for (const f of parts) { fs.unlinkSync(raw + f); fs.unlinkSync(raw + f.replace(/\.jsonl$/, ".meta.json")); }
console.log("merged", parts.length, "parts,", rows.length, "origins", JSON.stringify(kinds));
