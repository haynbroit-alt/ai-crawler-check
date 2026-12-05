// Atlas collector: reads /robots.txt and /llms.txt once for each origin of data/sites-<yyyymm>.csv.
// Usage: node scripts/collect.mjs 202610 [limit]
// Output: data/raw/atlas-<date>.jsonl (one JSON object per origin) and data/raw/atlas-<date>.meta.json
// Politeness: two small GET requests per origin, one retry on network failure, a declared user agent.
import fs from "node:fs";
import { summarize, classifyFetch } from "../src/robots.js";

const [, , yyyymm = "202610", limitArg] = process.argv;
const root = new URL("..", import.meta.url).pathname;
// A generic client name: it says what the request is, and carries no personal contact detail.
const UA = "ReadableWebAtlas/1.0 (open research on robots.txt)";
const CONCURRENCY = Number(process.env.ATLAS_CONCURRENCY || 48);
const TIMEOUT_MS = 12000;

const sites = fs.readFileSync(`${root}data/sites-${yyyymm}.csv`, "utf8").trim().split("\n").slice(1).map((l) => {
  const [origin, rank, sets] = l.split(",");
  return { origin, rank: Number(rank), sets: sets.split("|") };
});
const todo = limitArg ? sites.slice(0, Number(limitArg)) : sites;

async function get(url, capBytes, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "user-agent": UA, accept: "text/plain,*/*;q=0.5" } });
    const chunks = [];
    let size = 0;
    if (res.body) {
      const reader = res.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.byteLength;
        if (size >= capBytes) { try { await reader.cancel(); } catch {} break; }
      }
    }
    const buf = Buffer.concat(chunks).subarray(0, capBytes);
    return { status: res.status, url: res.url, contentType: res.headers.get("content-type") || "", text: buf.toString("utf8"), bytes: size };
  } finally {
    clearTimeout(timer);
  }
}

async function getWithRetry(url, cap, timeoutMs) {
  try { return await get(url, cap, timeoutMs); } catch (e1) {
    await new Promise((r) => setTimeout(r, 1500));
    try { return await get(url, cap, timeoutMs); } catch (e2) { return { status: null, error: String((e2 && (e2.cause?.code || e2.name)) || e2).slice(0, 60) }; }
  }
}

function hostOf(u) { try { return new URL(u).host; } catch { return null; } }

async function readOne(site) {
  const row = { o: site.origin, r: site.rank, sets: site.sets, t: new Date().toISOString() };
  const rb = await getWithRetry(site.origin + "/robots.txt", 512 * 1024, TIMEOUT_MS);
  row.st = rb.status;
  row.k = classifyFetch(rb.status, rb.contentType, rb.text);
  if (rb.error) row.err = rb.error;
  if (rb.url) { const fh = hostOf(rb.url); if (fh && fh !== hostOf(site.origin)) row.fh = fh; }
  if (row.k === "parsed") {
    row.by = rb.bytes;
    Object.assign(row, summarize(rb.text));
  }
  // llms.txt: only when the origin answered at all
  if (rb.status !== null) {
    const lb = await getWithRetry(site.origin + "/llms.txt", 64 * 1024, 8000);
    if (lb.status === null || lb.status === 401 || lb.status === 403 || lb.status === 429 || lb.status >= 500) row.ll = null;
    else if (lb.status >= 200 && lb.status < 300) {
      const isHtml = lb.contentType.toLowerCase().includes("html") || /^\s*<(!doctype|html|head|body)/i.test(lb.text.slice(0, 400));
      const first = lb.text.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim()) || "";
      row.ll = !isHtml && first.trim().startsWith("#") ? 1 : 0;
    } else row.ll = 0;
  } else row.ll = null;
  return row;
}

const started = new Date();
const date = started.toISOString().slice(0, 10);
fs.mkdirSync(`${root}data/raw`, { recursive: true });
const outPath = `${root}data/raw/atlas-${date}.jsonl`;
const out = fs.createWriteStream(outPath);
let next = 0, done = 0;
const kinds = {};
async function worker() {
  while (next < todo.length) {
    const site = todo[next++];
    let row;
    try { row = await readOne(site); } catch (e) { row = { o: site.origin, r: site.rank, sets: site.sets, t: new Date().toISOString(), st: null, k: "network_error", err: String(e).slice(0, 60), ll: null }; }
    kinds[row.k] = (kinds[row.k] || 0) + 1;
    out.write(JSON.stringify(row) + "\n");
    if (++done % 500 === 0) console.log(new Date().toISOString(), done, "/", todo.length, JSON.stringify(kinds));
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await new Promise((r) => out.end(r));
const finished = new Date();
const meta = { date, yyyymm, started: started.toISOString(), finished: finished.toISOString(), origins: todo.length, kinds, user_agent: UA, concurrency: CONCURRENCY, timeout_ms: TIMEOUT_MS, runner: process.env.GITHUB_ACTIONS ? "GitHub Actions hosted runner" : "local", run_id: process.env.GITHUB_RUN_ID || null, node: process.version };
fs.writeFileSync(`${root}data/raw/atlas-${date}.meta.json`, JSON.stringify(meta, null, 1) + "\n");
console.log("done", JSON.stringify(meta));
