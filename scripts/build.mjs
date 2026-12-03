// Concatenate core.js + SEED + worker.js into dist-free single module: out/worker.bundle.js (rebuildable)
import fs from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const core = fs.readFileSync(root + "src/core.js", "utf8");
const worker = fs.readFileSync(root + "src/worker.js", "utf8");
const seedPath = root + "data/seed.json";
const seed = fs.existsSync(seedPath) ? JSON.parse(fs.readFileSync(seedPath, "utf8")) : { collected: "pending", slug: "pending", categories: 0, rows: [] };
seed.indexnow_key = JSON.parse(fs.readFileSync(root + "data/config.json", "utf8")).indexnow_key;
const bundle = core + "\nconst SEED = " + JSON.stringify(seed) + ";\n" + worker;
fs.mkdirSync(root + "bundle", { recursive: true });
fs.writeFileSync(root + "bundle/worker.bundle.js", bundle);
const deploy = `async () => {
  const code = ${JSON.stringify(bundle)};
  const metadata = { main_module: "worker.js", compatibility_date: "2026-11-01", bindings: [{ type: "d1", name: "DB", id: process.env.D1_DATABASE_ID || "YOUR_D1_DATABASE_ID" }] };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("worker.js", new Blob([code], { type: "application/javascript+module" }), "worker.js");
  const put = await cloudflare.request({ method: "PUT", path: \`/accounts/\${accountId}/workers/scripts/ai-crawler-check\`, body: form });
  const sub = await cloudflare.request({ method: "POST", path: \`/accounts/\${accountId}/workers/scripts/ai-crawler-check/subdomain\`, body: { enabled: true, previews_enabled: false } });
  return { put_success: put.success, etag: put.result && put.result.etag, sub_success: sub.success, subdomain: sub.result };
}`;
fs.writeFileSync(root + "bundle/deploy.generated.js", deploy);
console.log("bundle bytes", bundle.length, "rows", seed.rows.length);
