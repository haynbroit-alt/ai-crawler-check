// Builds data/sites-<yyyymm>.csv: the fixed list of origins the Atlas reads.
// Input: a CrUX top-list CSV (origin,rank) as cached by https://github.com/zakird/crux-top-lists
// (queried from the public Chrome UX Report). Usage:
//   node scripts/sitelist.mjs /path/to/202610.csv.gz 202610
// The selection is deterministic: same input file, same output file.
import fs from "node:fs";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { COUNTRY_TLDS, SECTOR_TLDS, KNOWN_SITES } from "../src/samples.js";

const [, , input, yyyymm] = process.argv;
if (!input || !/^\d{6}$/.test(yyyymm || "")) { console.error("usage: sitelist.mjs <crux.csv.gz> <yyyymm>"); process.exit(2); }
const root = new URL("..", import.meta.url).pathname;
const buf = fs.readFileSync(input);
const csv = (input.endsWith(".gz") ? zlib.gunzipSync(buf) : buf).toString("utf8");
const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

const PER_GROUP = 300;
const rows = [];
for (const line of csv.split("\n").slice(1)) {
  const i = line.lastIndexOf(",");
  if (i < 0) continue;
  const origin = line.slice(0, i).trim();
  const rank = Number(line.slice(i + 1));
  if (!origin.startsWith("https://") || !rank || rank > 100000) continue; // http-only origins are left out
  rows.push({ origin, rank, host: origin.slice(8) });
}
const h = (s) => crypto.createHash("sha256").update(s).digest("hex");
const picked = new Map(); // origin -> { rank, sets:Set }
const add = (r, set) => { if (!picked.has(r.origin)) picked.set(r.origin, { rank: r.rank, sets: new Set() }); picked.get(r.origin).sets.add(set); };

for (const r of rows) if (r.rank <= 10000) add(r, "top10k");
for (const r of rows) if (r.rank <= 1000) add(r, "top1k");

const groups = { ...Object.fromEntries(Object.keys(COUNTRY_TLDS).map((t) => [t, "cc-" + t])), ...Object.fromEntries(Object.keys(SECTOR_TLDS).map((t) => [t, "tld-" + t])) };
const counts = {};
for (const [tld, set] of Object.entries(groups)) {
  const cand = rows.filter((r) => r.host.endsWith("." + tld)).sort((a, b) => a.rank - b.rank || (h(a.origin) < h(b.origin) ? -1 : 1));
  counts[set] = { available_in_top100k: cand.length, taken: Math.min(cand.length, PER_GROUP) };
  for (const r of cand.slice(0, PER_GROUP)) add(r, set);
}

const byHost = new Map(rows.map((r) => [r.host, r]));
let known = 0;
for (const d of KNOWN_SITES) {
  const r = byHost.get("www." + d) || byHost.get(d);
  if (r) { add(r, "known"); known++; }
}

const out = [...picked.entries()].sort((a, b) => a[1].rank - b[1].rank || (a[0] < b[0] ? -1 : 1));
const file = `${root}data/sites-${yyyymm}.csv`;
fs.writeFileSync(file, "origin,rank,sets\n" + out.map(([o, v]) => `${o},${v.rank},${[...v.sets].sort().join("|")}`).join("\n") + "\n");
const meta = {
  source: "Chrome UX Report (CrUX) popularity rank, as cached by https://github.com/zakird/crux-top-lists",
  source_file: `data/global/${yyyymm}.csv.gz`, source_sha256: sha256, yyyymm,
  rule: `All https origins with rank <= 10000 (top10k; rank <= 1000 also tagged top1k). For each country or sector suffix, the https origins with rank <= 100000 ending in that suffix, ordered by rank bucket then by SHA-256 of the origin, first ${PER_GROUP}. Known sites: fixed list in src/samples.js, when present in the top 100000.`,
  per_group: PER_GROUP, origins: out.length, known_sites_found: known, known_sites_listed: KNOWN_SITES.length, groups: counts,
};
fs.writeFileSync(`${root}data/sites-${yyyymm}.meta.json`, JSON.stringify(meta, null, 1) + "\n");
console.log("origins", out.length, "known", known, "/", KNOWN_SITES.length);
console.log(JSON.stringify(counts));
