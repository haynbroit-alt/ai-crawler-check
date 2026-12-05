// Live check of one site (one read of /robots.txt and /llms.txt, on request of a visitor or an
// agent) and lookup of a site in the dated Atlas snapshot.
import { classifyFetch, isDefinite, normalizeHost } from "./robots.js";
import { explainRobots } from "./explain.js";

// A generic client name: it says what the request is, and carries no personal contact detail.
export const LIVE_UA = "ReadableWeb/1.0 (live robots.txt check asked by a visitor)";

async function readCapped(res, cap) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < cap) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  try { await reader.cancel(); } catch {}
  const buf = new Uint8Array(Math.min(size, cap));
  let off = 0;
  for (const c of chunks) { const part = c.subarray(0, Math.min(c.byteLength, buf.length - off)); buf.set(part, off); off += part.byteLength; if (off >= buf.length) break; }
  return new TextDecoder("utf-8").decode(buf);
}

async function get(fetchImpl, url, cap, timeoutMs) {
  try {
    const res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": LIVE_UA, accept: "text/plain,*/*;q=0.5" } });
    const text = await readCapped(res, cap);
    return { status: res.status, url: res.url || url, contentType: res.headers.get("content-type") || "", text };
  } catch (e) {
    return { status: null, error: e && e.name === "TimeoutError" ? "timeout" : "network error" };
  }
}

const READING = {
  parsed: "robots.txt was read.",
  no_file: "There is no robots.txt (the site answered that the file does not exist). Crawlers treat that as: everything is allowed.",
  html_not_robots: "The address /robots.txt returns a web page, not a robots.txt file. Crawlers find no rules in it, so everything is allowed.",
  access_denied: "The site refused to give us its robots.txt (access denied or rate limited). We cannot tell what crawlers are told.",
  other_4xx: "The site answered with an error for /robots.txt. We cannot tell what crawlers are told.",
  server_error: "The site answered with a server error for /robots.txt. Crawlers usually treat that as: do not crawl for now.",
  network_error: "We could not reach the site (no answer in time, or the connection failed).",
};

export async function liveCheck(input, { fetchImpl = fetch, path = "/", now = () => new Date() } = {}) {
  const host = normalizeHost(input);
  if (!host) return { error: "invalid_site", message: "Give a public domain name, for example: wikipedia.org" };
  const origin = `https://${host}`;
  const [rb, lb] = await Promise.all([get(fetchImpl, `${origin}/robots.txt`, 512 * 1024, 8000), get(fetchImpl, `${origin}/llms.txt`, 64 * 1024, 6000)]);
  const reading = classifyFetch(rb.status, rb.contentType, rb.text);
  let finalHost = null;
  try { const h = new URL(rb.url).host; if (h && h !== host) finalHost = h; } catch {}
  let llms = "unknown";
  if (lb.status !== null && ![401, 403, 429].includes(lb.status) && lb.status < 500) {
    if (lb.status >= 200 && lb.status < 300) {
      const isHtml = lb.contentType.toLowerCase().includes("html") || /^\s*<(!doctype|html|head|body)/i.test(lb.text.slice(0, 400));
      const first = lb.text.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim()) || "";
      llms = !isHtml && first.trim().startsWith("#") ? "present" : "absent";
    } else llms = "absent";
  }
  const out = {
    site: host, checked_at: now().toISOString(), source: `${origin}/robots.txt`,
    http_status: rb.status, reading, reading_text: READING[reading], definite: isDefinite(reading),
    ...(finalHost ? { redirected_to_host: finalHost } : {}),
    llms_txt: llms,
  };
  if (isDefinite(reading)) Object.assign(out, explainRobots(reading === "parsed" ? rb.text : "", { path }));
  return out;
}

// SHA-1 of the host, first two hex characters: the name of the shard file that holds it.
export async function shardKey(host) {
  const d = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(host));
  return [...new Uint8Array(d)].slice(0, 1).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// loadShard(key) -> object { host: [values in the order of columns] } or null.
// Tries the host as typed, then with/without www.
export async function atlasLookup(input, loadShard, columns) {
  const host = normalizeHost(input);
  if (!host) return { error: "invalid_site", message: "Give a public domain name, for example: wikipedia.org" };
  const tries = [host, host.startsWith("www.") ? host.slice(4) : "www." + host];
  for (const h of tries) {
    const shard = await loadShard(await shardKey(h));
    if (shard && Object.prototype.hasOwnProperty.call(shard, h)) {
      const v = shard[h];
      return { found: true, host: h, row: Array.isArray(v) ? Object.fromEntries(columns.map((c, i) => [c, v[i]])) : v };
    }
  }
  return { found: false, host };
}
