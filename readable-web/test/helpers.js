// Test doubles for the Worker bindings: static assets read from public/, an in-memory D1 with the
// two statements the Worker uses, and a scripted fetch for live checks. No network.
import fs from "node:fs";

const root = new URL("..", import.meta.url).pathname;

export function makeEnv({ sites = {}, offer = "https://offer.example/audit", db = true } = {}) {
  const rows = new Map();
  const DB = {
    prepare(sql) {
      const st = {
        args: [],
        bind(...a) { st.args = a; return st; },
        async run() {
          if (!sql.startsWith("INSERT INTO counts")) throw new Error("unexpected SQL: " + sql);
          const key = st.args.join("|");
          rows.set(key, (rows.get(key) || 0) + 1);
          return { success: true };
        },
        async all() {
          if (!sql.startsWith("SELECT label, cls, SUM(n)")) throw new Error("unexpected SQL: " + sql);
          const agg = new Map();
          for (const [k, n] of rows) { const [, label, , cls] = k.split("|"); const kk = label + "|" + cls; agg.set(kk, (agg.get(kk) || 0) + n); }
          return { results: [...agg].map(([k, n]) => ({ label: k.split("|")[0], cls: k.split("|")[1], n })).sort((a, b) => (a.label + a.cls).localeCompare(b.label + b.cls)) };
        },
      };
      return st;
    },
  };
  const ASSETS = {
    async fetch(req) {
      const p = new URL(req.url).pathname;
      const file = root + "public" + p;
      if (p.includes("..") || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response("not found", { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200, headers: { "content-type": p.endsWith(".json") ? "application/json" : "text/csv" } });
    },
  };
  const calls = [];
  const __fetch = async (url, init) => {
    calls.push({ url: String(url), ua: init?.headers?.["user-agent"] });
    const u = new URL(url);
    const site = sites[u.host];
    if (!site) throw Object.assign(new Error("no such host"), { name: "TypeError" });
    const hit = site[u.pathname];
    if (!hit) return new Response("nope", { status: 404, headers: { "content-type": "text/plain" } });
    if (hit.throw) throw Object.assign(new Error(hit.throw), { name: hit.throw });
    const res = new Response(hit.body ?? "", { status: hit.status ?? 200, headers: { "content-type": hit.type ?? "text/plain", ...(hit.location ? { location: hit.location } : {}) } });
    Object.defineProperty(res, "url", { value: hit.finalUrl ?? String(url) });
    return res;
  };
  const env = { ASSETS, __fetch, OFFER_URL: offer };
  if (db) env.DB = DB;
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };
  return { env, ctx, rows, calls, settle: () => Promise.all(pending) };
}

export const BROWSER = { "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", "accept-language": "fr-FR,fr;q=0.9" };
export const get = (path, headers = {}) => new Request("https://rw.test" + path, { headers });
export const post = (path, body, headers = {}) => new Request("https://rw.test" + path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });
export const form = (path, fields, headers = {}) => new Request("https://rw.test" + path, { method: "POST", body: new URLSearchParams(fields), headers: { "content-type": "application/x-www-form-urlencoded", ...headers } });
