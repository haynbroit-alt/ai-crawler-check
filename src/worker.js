// ---- Worker (HTTP, MCP, pages). SEED is injected by scripts/build.mjs ----
const HOST = "ai-crawler-check.lasto.workers.dev";
const ORIGIN = "https://" + HOST;
const AUDIT_URL = "https://answerrank.lasto.workers.dev/get-your-audit";
const ANSWERRANK_URL = "https://answerrank.lasto.workers.dev/";
const CONTACT = "haynbroit@hotmail.com";
const LICENSE = "https://creativecommons.org/licenses/by/4.0/";

let _env = null, _ctx = null;
// Anonymous counting in D1: day + route label + coarse visitor class. No IP, no domain checked, no cookie, no user agent string.
function count(label, extra = "", request = null) {
  try {
    if (!_env || !_env.DB || !_ctx) return;
    const ua = request ? (request.headers.get("user-agent") || "") : "";
    const cls = /bot|crawl|spider|slurp|GPT|Claude|Perplexity|Bytespider|facebookexternalhit|python-requests|curl|node|axios|Go-http/i.test(ua) ? "bot_or_script" : "browser_or_other";
    const day = new Date().toISOString().slice(0, 10);
    _ctx.waitUntil(_env.DB.prepare("INSERT INTO counts (day,label,extra,cls,n) VALUES (?,?,?,?,1) ON CONFLICT(day,label,extra,cls) DO UPDATE SET n=n+1").bind(day, label, extra, cls).run().catch(() => {}));
  } catch {}
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ROLE_LABEL = { answers: "AI answers / AI search", search: "Web search (also feeds AI features)", user: "User-triggered fetch", training: "Model training / opt-out token" };

const CSS = `body{font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:0 auto;padding:0 18px 48px;color:#1b1b1b}
a{color:#0b57d0}header{display:flex;gap:16px;align-items:center;justify-content:space-between;margin:16px 0;font-size:14px}header nav a{margin-left:14px}
h1{font-size:1.8rem;line-height:1.2;margin:.6em 0 .3em}h2{font-size:1.25rem;margin-top:1.8em}.lead{font-size:1.1rem;color:#333}
form.check{display:flex;gap:8px;margin:18px 0}form.check input{flex:1;font-size:1.05rem;padding:10px 12px;border:1px solid #999;border-radius:6px}
form.check button{font-size:1.05rem;padding:10px 18px;border:0;border-radius:6px;background:#0b57d0;color:#fff;cursor:pointer}
table{border-collapse:collapse;width:100%;margin:10px 0;font-size:14.5px}th,td{border-bottom:1px solid #e2e2e2;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f6f7f9}
.ok{color:#0a7d32;font-weight:600}.no{color:#b3261e;font-weight:600}.muted{color:#666;font-size:14px}.box{background:#f3f6fb;border-left:4px solid #0b57d0;padding:12px 14px;margin:14px 0}
.cta{background:#fff8e6;border:1px solid #f0d48a;padding:14px;border-radius:8px;margin:22px 0}code,pre{background:#f4f4f4;border-radius:4px;padding:2px 5px;font-size:13.5px}pre{padding:10px;overflow:auto}
footer{margin-top:40px;font-size:13px;color:#666;border-top:1px solid #e2e2e2;padding-top:12px}`;

function page({ title, description, path, body, noindex = false, jsonld = null }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${ORIGIN}${path}"><meta name="robots" content="${noindex ? "noindex,follow" : "index,follow,max-snippet:-1"}">
<link rel="alternate" type="application/json" href="${ORIGIN}/openapi.json" title="OpenAPI">
<style>${CSS}</style>${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}</head><body>
<header><a href="/"><strong>AI Crawler Access Check</strong></a><nav><a href="/play">Game</a><a href="/data">Open dataset</a><a href="/api">API &amp; MCP</a><a href="/about">Method</a><a href="${ANSWERRANK_URL}">AnswerRank</a></nav></header>
<main>${body}</main>
<footer>Free tool by the AnswerRank team. Measurement, not endorsement. Data under <a href="${LICENSE}">CC BY 4.0</a>. Contact: ${esc(CONTACT)}. Tool version ${TOOL_VERSION}.</footer></body></html>`;
}

const FORM = (v = "") => `<form class="check" action="/check" method="get"><input name="domain" value="${esc(v)}" placeholder="yourcompany.com" aria-label="Domain" required><button type="submit">Check</button></form>`;

function resultHtml(r) {
  if (!r.ok) return `<div class="box">${esc(r.message)}</div>`;
  const s = r.summary;
  const rows = r.bots.map(b => `<tr><td><code>${esc(b.token)}</code><br><span class="muted">${esc(b.operator)}, ${esc(b.product)}</span></td><td>${esc(ROLE_LABEL[b.role])}</td><td class="${b.allowed_home ? "ok" : "no"}">${b.allowed_home ? "Allowed" : "Blocked"}</td><td class="muted">${b.matched_group ? `group <code>${esc(b.matched_group)}</code>` : "no group"}${b.rule ? `<br><code>${esc(b.rule)}</code>` : ""}</td></tr>`).join("");
  const h = r.homepage;
  return `<div class="box"><strong>${esc(r.domain)}</strong>, checked ${esc(r.checked_at.replace("T", " ").slice(0, 16))} UTC.<br>
AI answer and search crawlers allowed on the homepage: <strong>${s.answers_and_search.allowed}/${s.answers_and_search.total}</strong> · user-triggered fetchers: <strong>${s.user_triggered.allowed}/${s.user_triggered.total}</strong> · training crawlers and opt-out tokens: <strong>${s.training.allowed}/${s.training.total}</strong></div>
<h2>What this means</h2><ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
<h2>Crawler by crawler (robots.txt rules for <code>/</code>)</h2>
<p class="muted">robots.txt: HTTP ${esc(r.robots_txt.status ?? "no answer")} · ${esc(r.robots_txt.interpretation)}${r.robots_txt.sitemaps?.length ? ` · ${r.robots_txt.sitemaps.length} sitemap line(s)` : ""}</p>
<table><thead><tr><th>Crawler</th><th>Role</th><th>Homepage</th><th>Matching rule</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Homepage as our tool saw it</h2><table><tbody>
<tr><th>HTTP status</th><td>${esc(h.status ?? h.error ?? "no answer")}</td></tr>
<tr><th>Words of text in raw HTML</th><td>${esc(h.visible_words ?? "n/a")}</td></tr>
<tr><th>Meta robots / X-Robots-Tag</th><td>${esc(h.meta_robots || "none")} / ${esc(h.x_robots_tag || "none")}</td></tr>
<tr><th>Canonical</th><td>${esc(h.canonical || "none")}</td></tr>
<tr><th>JSON-LD types</th><td>${esc((h.jsonld_types || []).join(", ") || "none")}</td></tr>
<tr><th>/llms.txt</th><td>${r.llms_txt?.present ? "present" : "absent"} <span class="muted">(informational: Google says its Search ignores it)</span></td></tr>
</tbody></table>
<p class="muted">Raw JSON: <a href="/api/check?domain=${encodeURIComponent(r.domain)}">/api/check?domain=${esc(r.domain)}</a> · Badge: <code>&lt;img src="${ORIGIN}/badge/${esc(r.domain)}.svg" alt="AI crawler access"&gt;</code></p>
<div class="cta"><strong>Access is step one. Are you actually named?</strong> A crawler that can read your site still may not recommend you. The Answer Desk audit asks real buyer questions to the AI surfaces we can measure, 5 runs each, and shows who gets named, which pages get cited and what to fix. <a href="${AUDIT_URL}">See the audit</a>.</div>`;
}

function seedStats() {
  const rows = [...new Map(SEED.rows.filter(r => r.ok).map(r => [r.domain, r])).values()];
  const n = rows.length;
  const blockedBy = {};
  for (const b of BOTS) blockedBy[b.token] = rows.filter(r => r.blocked_tokens.includes(b.token)).length;
  const anyAnswerBlocked = rows.filter(r => r.answers_and_search_allowed < r.answers_and_search_total).length;
  const anyTrainingBlocked = rows.filter(r => r.training_allowed < r.training_total).length;
  return { n, blockedBy, anyAnswerBlocked, anyTrainingBlocked };
}

function homePage() {
  const st = seedStats();
  const top = Object.entries(st.blockedBy).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const body = `<h1>Can ChatGPT, Claude, Perplexity and Google's AI read your website?</h1>
<p class="lead">Free check of your robots.txt and homepage against ${BOTS.length} documented AI and search crawlers. No sign-up, no email. Results in a few seconds, with the exact rule that allows or blocks each one.</p>
${FORM()}
${st.n ? `<h2>What we found on ${st.n} software brands</h2>
<p>We ran this same check on the websites of ${st.n} software brands that buyers discuss across ${SEED.categories} software categories (date: ${esc(SEED.collected)}). ${st.anyAnswerBlocked} of ${st.n} sites block at least one AI answer or search crawler from their homepage; ${st.anyTrainingBlocked} of ${st.n} block at least one training crawler or opt-out token. Most blocked: ${top.filter(t => t[1] > 0).map(([t, c]) => `<code>${esc(t)}</code> (${c}/${st.n})`).join(", ") || "none"}.</p>
<p><a href="/data">Open the full dataset (CC BY 4.0, JSON and CSV)</a></p>` : ""}
<h2>For agents and developers</h2>
<p>Daily game on the same data: <a href="/play">/play</a>. Same check as JSON: <code>GET ${ORIGIN}/api/check?domain=example.com</code>. MCP server (Streamable HTTP, no key): <code>${ORIGIN}/mcp</code>. <a href="/api">Docs</a>.</p>
<h2>Frequently asked</h2>
<h3>Does blocking GPTBot remove me from ChatGPT answers?</h3><p>OpenAI documents separate crawlers: GPTBot for training, OAI-SearchBot for ChatGPT search, and ChatGPT-User for fetches a user triggers. Blocking GPTBot alone is a training choice; the search crawler is governed by its own rules. The check shows each one separately.</p>
<h3>Is Google-Extended a crawler?</h3><p>No. Google documents it as a control token: Googlebot does the crawling, and Google-Extended rules tell Google whether the content may be used for Gemini model training and grounding. Blocking Google-Extended does not remove you from Google Search.</p>
<h3>What does this check not see?</h3><p>Firewall or bot-management rules that block crawlers by IP or signature, and anything behind a login. We only read public robots.txt rules and the homepage as our own declared tool. See <a href="/about">method and limits</a>.</p>
${`<div class="cta"><strong>Want to know if AI assistants actually recommend you?</strong> <a href="${AUDIT_URL}">Answer Desk audit</a> · Public rankings: <a href="${ANSWERRANK_URL}">AnswerRank</a></div>`}`;
  const jsonld = [{ "@context": "https://schema.org", "@type": "WebApplication", name: "AI Crawler Access Check", url: ORIGIN + "/", applicationCategory: "DeveloperApplication", operatingSystem: "Any", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, publisher: { "@type": "Organization", name: "AnswerRank team", url: ANSWERRANK_URL }, softwareVersion: TOOL_VERSION },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [
      { "@type": "Question", name: "Does blocking GPTBot remove me from ChatGPT answers?", acceptedAnswer: { "@type": "Answer", text: "OpenAI documents separate crawlers: GPTBot for training, OAI-SearchBot for ChatGPT search, and ChatGPT-User for user-triggered fetches. Blocking GPTBot alone is a training choice." } },
      { "@type": "Question", name: "Is Google-Extended a crawler?", acceptedAnswer: { "@type": "Answer", text: "No. Google documents it as a control token; Googlebot does the crawling. Blocking Google-Extended does not remove a site from Google Search." } }] }];
  return page({ title: "AI Crawler Access Check: can ChatGPT, Claude and Perplexity read your site? (free)", description: `Free tool: check your robots.txt against ${BOTS.length} AI and search crawlers (OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended...). Exact rule per crawler, JSON API and MCP server.`, path: "/", body, jsonld });
}


function playPage() {
  const uniq = [...new Map(SEED.rows.filter(r => r.ok).map(r => [r.domain, r])).values()];
  const items = uniq.map(r => ({ b: r.brand, d: r.domain, x: r.blocked_tokens, w: r.answers_and_search_allowed < r.answers_and_search_total }));
  const body = `<h1>Does this site let AI crawlers in?</h1>
<p class="lead">A one-minute daily game built on real robots.txt files of ${items.length} software brands (collected ${esc(SEED.collected)}). Guess, then see the exact rule. Same 5 questions for everybody today, no account, no cookie.</p>
<div class="box"><strong>Why this game exists.</strong> AI is here to help people find the things that help them. That only works when the websites worth finding can be read by AI search, and when their owners can see it. Most sites we tested are open; a few are shut by a single line. Checking takes ten seconds, for free.</div>
<div id="game" aria-live="polite"><p><button id="start" style="font-size:1.05rem;padding:10px 18px;border:0;border-radius:6px;background:#0b57d0;color:#fff;cursor:pointer">Start today's 5 questions</button></p></div>
<p class="muted">Data: <a href="/data">open dataset</a> (CC BY 4.0). Each answer links to a live re-check; robots.txt files change, so a live result can differ from our dated snapshot.</p>
<div class="cta"><strong>Your own site?</strong> <a href="/">Run the free check</a>. Want to know whether AI assistants actually <em>name</em> you? <a href="${AUDIT_URL}?utm_source=crawlercheck&amp;utm_medium=game&amp;utm_campaign=play" id="audit">See the Answer Desk audit</a>.</div>
<script>
const ITEMS=${JSON.stringify(items).replace(/</g, "\\u003c")};
const DATE=new Date().toISOString().slice(0,10);
function rng(seed){let h=2166136261;for(const c of seed){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function pick(){const r=rng("acc-"+DATE);const sh=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const yes=sh(ITEMS.filter(i=>i.x.length>0)).slice(0,2), no=sh(ITEMS.filter(i=>i.x.length===0)).slice(0,3);return sh([...yes,...no]);}
const ping=e=>{try{navigator.sendBeacon("/ping",JSON.stringify({e}))}catch(_){}};
const el=document.getElementById("game");let qs,i,score,marks;
const H=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
document.getElementById("start").onclick=()=>{qs=pick();i=0;score=0;marks=[];ping("game_start");show()};
document.getElementById("audit").onclick=()=>ping("cta_audit");
function show(){const q=qs[i];el.innerHTML='<h2>Question '+(i+1)+' of 5</h2><p style="font-size:1.15rem">Does the robots.txt of <strong>'+H(q.b)+'</strong> (<code>'+H(q.d)+'</code>) block <em>at least one</em> of the 17 AI and search crawlers we check, including training crawlers?</p><p><button data-a="1">Yes, it blocks at least one</button> <button data-a="0">No, all 17 are allowed</button></p>';
 el.querySelectorAll("button").forEach(b=>{b.style.cssText="font-size:1rem;padding:9px 14px;margin-right:8px;border-radius:6px;border:1px solid #0b57d0;background:#fff;color:#0b57d0;cursor:pointer";b.onclick=()=>answer(b.dataset.a==="1")})}
function answer(g){const q=qs[i];const t=q.x.length>0;const ok=g===t;if(ok)score++;marks.push(ok?"🟩":"🟥");
 const detail=t?('It blocks: <code>'+q.x.map(H).join("</code>, <code>")+'</code>'+(q.w?' (including AI answer/search crawlers: its homepage is closed to them).':' (training crawlers or opt-out tokens only; AI answer and search crawlers are still allowed).')):'All 17 crawlers are allowed on the homepage.';
 el.innerHTML='<h2>'+(ok?"Correct":"Not quite")+'</h2><p>'+H(q.b)+': '+detail+' <span class="muted">Snapshot '+H("${SEED.collected}")+'. <a href="/check/'+encodeURIComponent(q.d)+'">Re-check live</a></span></p><p><button id="next">'+(i<4?"Next question":"See my score")+'</button></p>';
 const n=document.getElementById("next");n.style.cssText="font-size:1rem;padding:9px 14px;border-radius:6px;border:0;background:#0b57d0;color:#fff;cursor:pointer";n.onclick=()=>{i++;i<5?show():finish()}}
function finish(){ping("game_finish");const txt="AI Crawler Game "+DATE+" "+score+"/5 "+marks.join("")+" https://ai-crawler-check.lasto.workers.dev/play";
 el.innerHTML='<h2>Your score: '+score+' / 5 '+marks.join("")+'</h2><p>Most sites let AI crawlers in. Knowing for sure about <em>your</em> site takes ten seconds: <a href="/">run the free check</a>.</p><p><button id="share">Copy my score</button> <span id="copied" class="muted"></span></p>';
 const b=document.getElementById("share");b.style.cssText="font-size:1rem;padding:9px 14px;border-radius:6px;border:1px solid #0b57d0;background:#fff;color:#0b57d0;cursor:pointer";
 b.onclick=async()=>{ping("game_share");try{await navigator.clipboard.writeText(txt);document.getElementById("copied").textContent="Copied."}catch(_){document.getElementById("copied").textContent=txt}}}
</script>`;
  const jsonld = { "@context": "https://schema.org", "@type": "WebApplication", name: "AI Crawler Game", url: ORIGIN + "/play", applicationCategory: "GameApplication", operatingSystem: "Any", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, publisher: { "@type": "Organization", name: "AnswerRank team", url: ANSWERRANK_URL } };
  return page({ title: "AI Crawler Game: does this site let AI crawlers in? | AI Crawler Access Check", description: `Daily 5-question game on the real robots.txt files of ${items.length} software brands. Guess which sites block AI crawlers, then check your own site for free.`, path: "/play", body, jsonld });
}

function csvOf(rows) {
  const cols = ["domain", "brand", "category", "robots_status", "robots_interpretation", "answers_and_search_allowed", "answers_and_search_total", "user_triggered_allowed", "training_allowed", "training_total", ...BOTS.map(b => "blocks_" + b.token), "homepage_status", "homepage_words", "jsonld_blocks", "llms_txt_present", "checked_at"];
  const q = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map(r => cols.map(c => c.startsWith("blocks_") ? (r.ok ? (r.blocked_tokens.includes(c.slice(7)) ? 1 : 0) : "") : q(r[c])).join(","))].join("\n") + "\n";
}

function dataPage() {
  const st = seedStats();
  const rows = [...SEED.rows].sort((a, b) => a.category.localeCompare(b.category) || a.brand.localeCompare(b.brand));
  const perBot = BOTS.map(b => `<tr><td><code>${esc(b.token)}</code></td><td>${esc(b.operator)}</td><td>${esc(ROLE_LABEL[b.role])}</td><td>${st.blockedBy[b.token]}/${st.n}</td></tr>`).join("");
  const table = rows.map(r => `<tr><td>${esc(r.category)}</td><td>${esc(r.brand)}<br><span class="muted">${esc(r.domain)}</span></td><td>${r.ok ? `${r.answers_and_search_allowed}/${r.answers_and_search_total}` : "n/a"}</td><td>${r.ok ? `${r.training_allowed}/${r.training_total}` : "n/a"}</td><td class="muted">${r.ok ? esc(r.blocked_tokens.join(", ") || "none") : esc(r.robots_interpretation || "error")}</td></tr>`).join("");
  const body = `<h1>AI crawler access of ${st.n} software brand websites (${esc(SEED.collected)})</h1>
<p class="lead">Which AI answer, search and training crawlers can read the homepage of ${st.n} software brands across ${SEED.categories} buyer categories, according to each brand's own public robots.txt. Open data under CC BY 4.0.</p>
<p>Download: <a href="/data/ai-crawler-access-${esc(SEED.slug)}.json">JSON</a> · <a href="/data/ai-crawler-access-${esc(SEED.slug)}.csv">CSV</a>. Cite as: AnswerRank team, “AI crawler access of software brands”, ${esc(SEED.collected)}, ${ORIGIN}/data.</p>
<div class="box">Counted once per website (some brands appear in two categories): ${st.anyAnswerBlocked}/${st.n} websites block at least one AI answer or search crawler from their homepage [measured]. ${st.anyTrainingBlocked}/${st.n} block at least one training crawler or opt-out token [measured]. Websites that could not be checked are listed as n/a and not counted.</div>
<h2>Blocks per crawler</h2><table><thead><tr><th>Crawler</th><th>Operator</th><th>Role</th><th>Websites blocking it</th></tr></thead><tbody>${perBot}</tbody></table>
<h2>All brands</h2><table><thead><tr><th>Category</th><th>Brand</th><th>Answer + search crawlers allowed</th><th>Training allowed</th><th>Blocked tokens</th></tr></thead><tbody>${table}</tbody></table>
<h2>How it was collected</h2><p>One automated run of this tool (version ${TOOL_VERSION}) per domain, from Cloudflare's network, on ${esc(SEED.collected)}. Brands are the ones named in public buyer discussions for each AnswerRank category; domains are each brand's main site. robots.txt is read under RFC 9309 for the path <code>/</code> only: a brand that blocks one section but not its homepage shows as allowed. This is a snapshot; brands change these files. Corrections: ${esc(CONTACT)}.</p>`;
  const jsonld = { "@context": "https://schema.org", "@type": "Dataset", name: `AI crawler access of software brands (${SEED.collected})`, description: `robots.txt access of ${BOTS.length} AI and search crawlers to the homepages of ${st.n} software brands in ${SEED.categories} categories.`, url: ORIGIN + "/data", license: LICENSE, isAccessibleForFree: true, creator: { "@type": "Organization", name: "AnswerRank team", url: ANSWERRANK_URL }, datePublished: SEED.collected, temporalCoverage: SEED.collected, variableMeasured: BOTS.map(b => "blocks_" + b.token),
    distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${ORIGIN}/data/ai-crawler-access-${SEED.slug}.json` }, { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${ORIGIN}/data/ai-crawler-access-${SEED.slug}.csv` }] };
  return page({ title: `AI crawler access of ${st.n} software brand websites (${SEED.collected}) | open dataset`, description: `${st.anyAnswerBlocked} of ${st.n} software brand websites block at least one AI answer or search crawler. Per-brand robots.txt data for ${BOTS.length} crawlers, CC BY 4.0.`, path: "/data", body, jsonld });
}

function aboutPage() {
  const list = BOTS.map(b => `<tr><td><code>${esc(b.token)}</code></td><td>${esc(b.operator)}</td><td>${esc(ROLE_LABEL[b.role])}</td><td><a href="${esc(b.doc)}">operator docs</a></td></tr>`).join("");
  const body = `<h1>Method and limits</h1>
<p>The tool fetches <code>https://DOMAIN/robots.txt</code>, <code>https://DOMAIN/</code> and <code>https://DOMAIN/llms.txt</code> once each, from Cloudflare's network, with the user agent <code>${esc(CHECKER_UA)}</code>, an 8-second timeout and size caps.</p>
<ul><li><strong>robots.txt</strong> is parsed per RFC 9309: a crawler follows the group naming its product token, otherwise the <code>*</code> group; the longest matching rule wins and Allow wins ties. A 4xx answer means no rules (all allowed); a 5xx or network failure means all disallowed. Only the homepage path <code>/</code> is evaluated.</li>
<li><strong>Homepage</strong>: HTTP status, meta robots and X-Robots-Tag, canonical, JSON-LD types, and a count of words left in the raw HTML after removing scripts and styles (a rough sign of whether the content needs JavaScript).</li>
<li><strong>llms.txt</strong> is reported for information only. Google states its Search ignores it.</li></ul>
<h2>What it cannot see</h2><p>Firewalls and bot management that block crawlers by IP address or signature, rules served differently to real crawlers, login walls, and whether any assistant actually cites or recommends you. Our own requests can be blocked where real crawlers are not, and the other way round.</p>
<h2>Crawlers checked (${BOTS.length})</h2><table><thead><tr><th>Token</th><th>Operator</th><th>Role</th><th>Source</th></tr></thead><tbody>${list}</tbody></table>
<h2>Privacy</h2><p>We do not store the domains you check. Results are cached for one hour to limit load on the sites checked. We count requests anonymously (which page or API route was called, and whether the caller looks like a browser or a script): no IP address, no user agent string, no cookie, no tracking script, no domain.</p>
<h2>Who we are</h2><p>The AnswerRank team publishes measured rankings of which brands AI assistants recommend (<a href="${ANSWERRANK_URL}">AnswerRank</a>) and sells the Answer Desk audit. Corrections and questions: ${esc(CONTACT)}.</p>`;
  return page({ title: "Method and limits | AI Crawler Access Check", description: "How the AI Crawler Access Check reads robots.txt (RFC 9309), what it checks on the homepage, and what it cannot see.", path: "/about", body });
}

function apiPage() {
  const body = `<h1>API and MCP server</h1><p>Free, no key, CORS open. Please keep it under one request per second. Results are cached for one hour.</p>
<h2>REST</h2><pre>GET ${ORIGIN}/api/check?domain=example.com
GET ${ORIGIN}/api/crawlers
GET ${ORIGIN}/data/ai-crawler-access-${esc(SEED.slug)}.json</pre><p>OpenAPI: <a href="/openapi.json">/openapi.json</a></p>
<h2>MCP (Streamable HTTP, JSON responses)</h2><pre>URL: ${ORIGIN}/mcp
Tools: check_ai_crawler_access(domain), list_ai_crawlers(), get_brand_dataset(category?)</pre>
<p>Example client config:</p><pre>{ "mcpServers": { "ai-crawler-check": { "url": "${ORIGIN}/mcp" } } }</pre>
<h2>Badge</h2><pre>&lt;img src="${ORIGIN}/badge/example.com.svg" alt="AI crawler access"&gt;</pre>`;
  return page({ title: "API and MCP server | AI Crawler Access Check", description: "Free JSON API and MCP server to check which AI crawlers a website's robots.txt allows.", path: "/api", body });
}

const OPENAPI = () => ({ openapi: "3.1.0", info: { title: "AI Crawler Access Check API", version: TOOL_VERSION, description: "Check which AI answer, search and training crawlers a domain's robots.txt allows on its homepage. Free, no key.", contact: { email: CONTACT }, license: { name: "CC BY 4.0 (data)", url: LICENSE } },
  servers: [{ url: ORIGIN }],
  paths: { "/api/check": { get: { operationId: "checkAiCrawlerAccess", summary: "Check a domain", parameters: [{ name: "domain", in: "query", required: true, schema: { type: "string" }, example: "example.com" }], responses: { "200": { description: "Result" }, "400": { description: "Invalid domain" } } } },
    "/api/crawlers": { get: { operationId: "listAiCrawlers", summary: "Crawlers checked, with operator docs", responses: { "200": { description: "List" } } } } } });

const MCP_TOOLS = [
  { name: "check_ai_crawler_access", description: "Check which AI answer, search and training crawlers (OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended, Bingbot...) a website's robots.txt allows on its homepage, plus homepage indexability signals. Live fetch, cached 1 hour.", inputSchema: { type: "object", properties: { domain: { type: "string", description: "Public domain, e.g. example.com" } }, required: ["domain"] } },
  { name: "list_ai_crawlers", description: "List the AI and search crawler tokens this tool checks, with operator, role and official documentation URL.", inputSchema: { type: "object", properties: {} } },
  { name: "get_brand_dataset", description: "Return the open dataset (CC BY 4.0) of AI crawler access for software brands by category, optionally filtered by a category substring.", inputSchema: { type: "object", properties: { category: { type: "string" } } } },
];

async function cachedCheck(domain, ctx) {
  const key = new Request(`${ORIGIN}/__cache/check/${domain}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return await hit.json();
  const r = await checkDomain(domain);
  if (r.ok) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(r), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } })));
  return r;
}

async function handleMcp(request, ctx) {
  if (request.method === "GET") return new Response("MCP endpoint: send JSON-RPC 2.0 with POST.", { status: 405, headers: { allow: "POST", "access-control-allow-origin": "*" } });
  let msg; try { msg = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const one = async (m) => {
    if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") return { jsonrpc: "2.0", id: m?.id ?? null, error: { code: -32600, message: "Invalid Request" } };
    if (m.id === undefined) return null; // notification
    const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result });
    switch (m.method) {
      case "initialize": count("mcp_initialize", "", request); return ok({ protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "ai-crawler-check", title: "AI Crawler Access Check (AnswerRank team)", version: TOOL_VERSION }, instructions: "Use check_ai_crawler_access to see which AI crawlers a domain's robots.txt allows. Results are measurements of public files, not a guarantee of being cited." });
      case "ping": return ok({});
      case "tools/list": return ok({ tools: MCP_TOOLS });
      case "tools/call": {
        const name = m.params?.name; count("mcp_tool", String(name).slice(0, 40), request); const args = m.params?.arguments || {};
        let data;
        if (name === "check_ai_crawler_access") {
          const d = normalizeDomain(args.domain);
          if (!d) return ok({ content: [{ type: "text", text: "Invalid domain. Give a public domain such as example.com." }], isError: true });
          data = await cachedCheck(d, ctx);
          data.report_url = `${ORIGIN}/check/${d}`;
        } else if (name === "list_ai_crawlers") data = { crawlers: BOTS };
        else if (name === "get_brand_dataset") { const c = (args.category || "").toLowerCase(); data = { collected: SEED.collected, license: LICENSE, source: ORIGIN + "/data", rows: SEED.rows.filter(r => !c || r.category.toLowerCase().includes(c)) }; }
        else return { jsonrpc: "2.0", id: m.id, error: { code: -32602, message: "Unknown tool: " + name } };
        return ok({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data });
      }
      default: return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
    }
  };
  if (Array.isArray(msg)) { const res = (await Promise.all(msg.map(one))).filter(Boolean); return res.length ? json(res) : new Response(null, { status: 202 }); }
  const res = await one(msg);
  return res ? json(res) : new Response(null, { status: 202, headers: { "access-control-allow-origin": "*" } });
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj, null, 1), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-store", ...extra } });
}
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "cache-control": "public, max-age=300", ...extra } });
const text = (body, type = "text/plain; charset=utf-8") => new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" } });

function badge(r) {
  const label = "AI crawlers";
  const val = r.ok ? `${r.summary.answers_and_search.allowed}/${r.summary.answers_and_search.total} answer bots allowed` : "check failed";
  const color = !r.ok ? "#9e9e9e" : r.summary.answers_and_search.allowed === r.summary.answers_and_search.total ? "#2e7d32" : r.summary.answers_and_search.allowed >= r.summary.answers_and_search.total / 2 ? "#ef6c00" : "#c62828";
  const lw = 8 + label.length * 6.6, vw = 10 + val.length * 6.4, w = Math.round(lw + vw);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(label)}: ${esc(val)}"><title>${esc(label)}: ${esc(val)} (${esc(r.domain || "")}, ${esc((r.checked_at || "").slice(0, 10))})</title><rect width="${Math.round(lw)}" height="20" fill="#444"/><rect x="${Math.round(lw)}" width="${Math.round(vw)}" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="6" y="14">${esc(label)}</text><text x="${Math.round(lw) + 5}" y="14">${esc(val)}</text></g></svg>`;
}

const STATIC_PATHS = ["/", "/play", "/data", "/about", "/api"];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,accept,mcp-session-id,mcp-protocol-version" } });
    _env = env; _ctx = ctx;
    if (request.method === "GET" && !/^\/(__|favicon)/.test(p)) {
      const label = p === "/" ? "page_home" : p === "/play" ? "page_play" : p === "/data" ? "page_data" : p === "/about" ? "page_about" : p === "/api" ? "page_api" : p === "/api/check" ? "api_check" : p === "/api/crawlers" ? "api_crawlers" : p.startsWith("/check/") ? "page_report" : p.startsWith("/badge/") ? "badge" : p.startsWith("/data/") ? "data_download" : p === "/openapi.json" ? "openapi" : (p === "/robots.txt" || p === "/sitemap.xml" || p === "/llms.txt") ? "meta_file" : null;
      if (label) count(label, "", request);
    }
    if (request.method === "POST" && p === "/ping") {
      let e = ""; try { e = String((await request.json()).e || ""); } catch {}
      if (["game_start", "game_finish", "game_share", "cta_audit"].includes(e)) count("event", e, request);
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
    }
    if (p === "/mcp") return handleMcp(request, ctx);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    if (p === "/") return html(homePage());
    if (p === "/play") return html(playPage());
    if (p === "/data") return html(dataPage());
    if (p === "/about") return html(aboutPage());
    if (p === "/api") return html(apiPage());
    if (p === `/data/ai-crawler-access-${SEED.slug}.json`) return new Response(JSON.stringify({ name: "AI crawler access of software brands", collected: SEED.collected, license: LICENSE, creator: "AnswerRank team", tool_version: TOOL_VERSION, crawlers: BOTS, rows: SEED.rows }, null, 1), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" } });
    if (p === `/data/ai-crawler-access-${SEED.slug}.csv`) return text(csvOf(SEED.rows), "text/csv; charset=utf-8");
    if (p === "/openapi.json") return json(OPENAPI(), 200, { "cache-control": "public, max-age=3600" });
    if (p === "/api/crawlers") return json({ crawlers: BOTS, tool_version: TOOL_VERSION });
    if (p === "/api/check") {
      const d = normalizeDomain(url.searchParams.get("domain") || url.searchParams.get("url") || "");
      if (!d) return json({ ok: false, error: "invalid_domain", message: "Give a public domain such as example.com." }, 400);
      return json(await cachedCheck(d, ctx));
    }
    if (p === "/check") {
      const d = normalizeDomain(url.searchParams.get("domain") || "");
      if (!d) return html(page({ title: "Invalid domain | AI Crawler Access Check", description: "Invalid domain", path: "/check", noindex: true, body: `<h1>Check a domain</h1><p>That does not look like a public domain name.</p>${FORM(url.searchParams.get("domain") || "")}` }), 400);
      return Response.redirect(`${ORIGIN}/check/${d}`, 302);
    }
    let m = p.match(/^\/check\/([^/]+)$/);
    if (m) {
      const d = normalizeDomain(decodeURIComponent(m[1]));
      if (!d) return html(page({ title: "Invalid domain", description: "Invalid domain", path: p, noindex: true, body: `<h1>Invalid domain</h1>${FORM()}` }), 400);
      const r = await cachedCheck(d, ctx);
      return html(page({ title: `${d}: which AI crawlers can read it? | AI Crawler Access Check`, description: `robots.txt access of ${BOTS.length} AI and search crawlers for ${d}.`, path: `/check/${d}`, noindex: true, body: `<h1>Which AI crawlers can read ${esc(d)}?</h1>${FORM(d)}${resultHtml(r)}` }), 200, { "cache-control": "public, max-age=600" });
    }
    m = p.match(/^\/badge\/([^/]+)\.svg$/);
    if (m) {
      const d = normalizeDomain(decodeURIComponent(m[1]));
      const r = d ? await cachedCheck(d, ctx) : { ok: false };
      return new Response(badge(r), { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" } });
    }
    if (p === "/robots.txt") return text(`# AI Crawler Access Check: all crawlers welcome, including AI search and training.\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /badge/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
    if (p === "/sitemap.xml") return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${STATIC_PATHS.map(s => `<url><loc>${ORIGIN}${s}</loc><lastmod>${SEED.collected}</lastmod></url>`).join("")}</urlset>\n`, "application/xml; charset=utf-8");
    if (p === "/llms.txt") return text(`# AI Crawler Access Check\n\n> Free tool by the AnswerRank team: checks which AI answer, search and training crawlers a website's robots.txt allows, with a JSON API, an MCP server and an open CC BY 4.0 dataset of ${SEED.rows.length} software brands.\n\n- [Tool](${ORIGIN}/)\n- [Game: does this site let AI crawlers in?](${ORIGIN}/play)\n- [Open dataset](${ORIGIN}/data)\n- [API and MCP](${ORIGIN}/api)\n- [Method and limits](${ORIGIN}/about)\n- [OpenAPI](${ORIGIN}/openapi.json)\n`);
    if (p === `/${SEED.indexnow_key}.txt`) return text(SEED.indexnow_key);
    return html(page({ title: "Not found | AI Crawler Access Check", description: "Not found", path: p, noindex: true, body: `<h1>Page not found</h1>${FORM()}` }), 404);
  }
};
