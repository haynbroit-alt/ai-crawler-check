// All HTML pages. English first. Every number shown comes from data/atlas-stats.json (built from
// the raw collection) or from the live counters; nothing is typed in by hand.
import { page, esc, num, pct, stateTag, boolTag, bar } from "./html.js";
import { BOTS, ROLE_LABEL, SIGNALS } from "./bots.js";
import { USAGE_TOKEN_TRAINING, isDefinite } from "./robots.js";

const shell = (x, o) => page({ origin: x.origin, repo: x.repo, ...o });

const measured = (x) => `Measured by Readable Web. Collection: ${esc(x.stats.collected_paris)}.`;

function offer(x, from) {
  if (!x.offerUrl) return "";
  return `<div class="card"><h3>Want a person to look at it?</h3>
<p>The team behind Readable Web sells one service: a written, human-reviewed audit of how AI answer engines present your brand. It is a paid service. The tools on this site stay free.</p>
<p><a class="btn alt" href="/go/offer?from=${esc(from)}" rel="nofollow">See the audit</a></p></div>`;
}

const checkForm = (value = "") => `<form class="row" action="/check" method="get">
<label class="sr" for="site">Website</label>
<input id="site" type="text" name="site" value="${esc(value)}" placeholder="your-site.com" autocapitalize="none" autocorrect="off" spellcheck="false" required>
<button type="submit">Check</button></form>`;

// ---------- Home ----------
export function home(x) {
  const T = x.stats.sets.top10k;
  const verdicts = Object.values(x.results?.hypotheses || {});
  const refuted = verdicts.filter((v) => v.verdict === "REFUTED").length;
  const body = `
<h1>What does your website tell AI?</h1>
<p class="lead">AI assistants can only help people with what they are allowed to read. Check any site, write your own rules in a minute, and see what the world's most visited sites decided.</p>
${checkForm()}
<p class="small mut">We read one public file of that site, its robots.txt, and explain it in plain words. Nothing is stored about you or about the site you type.</p>

<h2>What the web says today</h2>
<div class="grid">
<div class="card"><div class="stat">${pct(T.bots.GPTBot.blocked, T.definite)}</div><p>of the sites of the world top-10,000 list that gave a definite reading tell OpenAI's training crawler, GPTBot, to stay out of their home page.</p></div>
<div class="card"><div class="stat">${num(T.usage_token.declared)}</div><p>of them declare the new shared &ldquo;no AI training&rdquo; signal that four AI companies announced in October 2026.</p></div>
<div class="card"><div class="stat">${pct(T.llms_txt.valid, T.llms_txt.checked)}</div><p>serve an llms.txt file, a page written for AI assistants.</p></div>
</div>
<p class="small mut">${measured(x)} ${num(T.definite)} of ${num(T.origins)} sites gave a definite reading. <a href="/atlas">See all the numbers and download the data</a>.</p>

<h2>Free tools</h2>
<div class="grid">
<a class="card" href="/policy"><h3>AI Policy Builder</h3><p>Three questions. You get the exact robots.txt lines for AI training, AI search and assistants, checked by the same reader as our data.</p></a>
<a class="card" href="/check"><h3>Check a site</h3><p>What a site tells each AI crawler right now, in plain words, with the rule that decides it.</p></a>
<a class="card" href="/bot"><h3>Bot ID</h3><p>Paste a user agent or a line of your access log. Learn who the bot is, what it is for, and how to block it.</p></a>
<a class="card" href="/atlas"><h3>Atlas</h3><p>Open data: what ${num(x.stats.origins)} of the most visited sites of 32 countries tell AI. Free to download and reuse.</p></a>
<a class="card" href="/play"><h3>Open or closed?</h3><p>A one-minute daily game on the real rules of famous sites. Guess who lets AI in.</p></a>
<a class="card" href="/api"><h3>For AI agents</h3><p>The same tools as a JSON API, an OpenAPI description and an MCP server. No key.</p></a>
</div>

<h2>An experiment run in public</h2>
<p>Each part of this site started with a prediction, written and dated before launch. We publish what the measurements say, including when we were wrong${verdicts.length ? `: of ${verdicts.length} predictions about the data, ${refuted} ${refuted === 1 ? "was" : "were"} refuted` : ""}.</p>
<p><a class="btn alt" href="/lab">Open the lab</a></p>`;
  return shell(x, {
    title: "Readable Web: what websites tell AI",
    description: "Free tools and open data on what websites tell AI crawlers. Check a site, write your AI policy for robots.txt, identify a bot, explore the Atlas.",
    path: "/", body,
    jsonld: { "@context": "https://schema.org", "@type": "WebSite", name: "Readable Web", url: x.origin + "/", description: "Free tools, open data and agent interfaces on what websites tell AI." },
  });
}

// ---------- Explain block shared by live check and builder ----------
function crawlerTable(crawlers) {
  return `<table><thead><tr><th>Crawler</th><th>Answer, and what decides it</th></tr></thead><tbody>
${crawlers.map((c) => `<tr><td><code>${esc(c.token)}</code><br><span class="small mut">${esc(c.operator)} · ${esc(c.role_label || ROLE_LABEL[c.role] || "")}</span></td><td>${boolTag(c.allowed)}<br><span class="small mut">${esc(c.decided_by)}${c.rule ? ` <code>${esc(c.rule)}</code>` : ""}</span></td></tr>`).join("")}
</tbody></table>`;
}

function signalsList(signals) {
  const show = (v) => (typeof v === "string" ? esc(v) : Object.entries(v).map(([k, val]) => `<code>${esc(k)}=${esc(val)}</code>`).join(" "));
  return `<ul class="clean">
<li><b>Shared &ldquo;no AI training&rdquo; signal</b> (<code>${USAGE_TOKEN_TRAINING}</code>): ${show(signals.usage_token_ai_training)}</li>
<li><b>Content-Signal line</b>: ${show(signals.content_signal)}</li>
<li><b>Content-Usage rule</b>: ${show(signals.content_usage)}</li></ul>`;
}

// ---------- Check (live) ----------
export function checkPage(x, { site = "", live = null, atlas = null } = {}) {
  let result = "";
  if (live && live.error) result = `<div class="note warn"><b>We could not use that address.</b> ${esc(live.message)}</div>`;
  else if (live) {
    result = `<h2>${esc(live.site)}</h2>
<p class="small mut">Read live on ${esc(live.checked_at.replace("T", " ").slice(0, 16))} UTC from <code>${esc(live.source)}</code>${live.redirected_to_host ? `, which redirected to <code>${esc(live.redirected_to_host)}</code>` : ""}. HTTP status: ${esc(live.http_status ?? "no answer")}.</p>
<div class="note${live.definite ? "" : " warn"}">${esc(live.reading_text)}</div>`;
    if (live.definite) {
      result += `<ul>${live.summary.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<h3>Crawler by crawler</h3>${crawlerTable(live.crawlers)}
<h3>AI preference signals in this file</h3>${signalsList(live.signals)}
<p class="small">llms.txt: ${live.llms_txt === "present" ? "this site serves one." : live.llms_txt === "absent" ? "none found." : "could not be checked."}</p>
<p class="small mut">This is what the file says for the home page (<code>${esc(live.path)}</code>). A robots.txt is a request to crawlers. It does not prove what a crawler actually does. <a href="/about">Method and limits</a>.</p>
<p><a class="btn" href="/policy">Write or fix your AI policy</a></p>`;
    }
    if (atlas && atlas.found) result += `<p class="small">This site is in the Atlas: <a href="/site/${esc(atlas.host)}">see its dated snapshot</a>.</p>`;
    result += offer(x, "check");
  }
  const body = `<h1>Check a site</h1>
<p class="lead">Type a domain. We read its robots.txt now and tell you what each AI crawler is told.</p>
${checkForm(site)}
${result}`;
  return shell(x, { title: live && live.site ? `${live.site}: what it tells AI crawlers | Readable Web` : "Check what a site tells AI crawlers | Readable Web", description: "Read any site's robots.txt live and see, in plain words, what it tells each AI crawler and which AI preference signals it declares.", path: "/check", body, noindex: Boolean(live) });
}

// ---------- Site (Atlas snapshot) ----------
export function sitePage(x, host, row) {
  const definite = isDefinite(row.reading);
  const readingText = { parsed: "robots.txt was read.", no_file: "No robots.txt: everything is allowed.", html_not_robots: "/robots.txt returned a web page, not rules (perhaps a page shown only to our reader): we cannot tell.", access_denied: "The site refused to give its robots.txt to our reader.", other_4xx: "The site answered with a client error (4xx): under RFC 9309, everything is allowed.", server_error: "The site answered with a server error.", network_error: "The site did not answer in time." }[row.reading] || row.reading;
  const blockedByName = row.tokens_blocked_by_name ? row.tokens_blocked_by_name.split(";") : [];
  const body = `<p class="small"><a href="/atlas">Atlas</a> › site</p>
<h1>${esc(host)}</h1>
<p class="lead">What this site's robots.txt told AI crawlers when we read it.</p>
<p class="small mut">Read once on ${esc(String(row.fetched_at).replace("T", " ").slice(0, 16))} UTC. HTTP status: ${esc(row.robots_status ?? "no answer")}. ${esc(readingText)}${row.redirected_to_host ? ` Redirected to <code>${esc(row.redirected_to_host)}</code>.` : ""} Popularity: world top ${num(Number(row.rank_bucket))} (Chrome UX Report, October 2026).</p>
${definite ? `<table><thead><tr><th>Crawler</th><th>Home page</th></tr></thead><tbody>
${BOTS.map((b) => `<tr><td><code>${b.token}</code><br><span class="small mut">${esc(b.operator)} · ${esc(ROLE_LABEL[b.role])}</span></td><td>${stateTag(row[b.token])}</td></tr>`).join("")}
</tbody></table>
<h2>AI preference signals</h2>
<ul class="clean">
<li><b>Shared &ldquo;no AI training&rdquo; signal</b> (<code>${USAGE_TOKEN_TRAINING}</code>): ${row.usage_ai_training === "n" ? "declared: no AI training" : row.usage_ai_training === "y" ? "declared: training allowed" : "not declared"}</li>
<li><b>Content-Signal</b>: ${row.content_signal_ai_train || row.content_signal_ai_input || row.content_signal_search ? ["search", "ai_input", "ai_train"].filter((k) => row["content_signal_" + k]).map((k) => `<code>${k.replace("_", "-")}=${esc(row["content_signal_" + k])}</code>`).join(" ") : "not declared"}</li>
<li><b>Content-Usage</b>: ${row.content_usage_train_ai || row.content_usage_ai_use || row.content_usage_search ? ["train_ai", "ai_use", "search"].filter((k) => row["content_usage_" + k]).map((k) => `<code>${k.replace("_", "-")}=${esc(row["content_usage_" + k])}</code>`).join(" ") : "not declared"}</li>
<li><b>llms.txt</b>: ${row.llms_txt_valid === 1 ? "served" : row.llms_txt_valid === 0 ? "none found" : "could not be checked"}</li>
<li><b>Crawlers named in the file</b>: ${num(Number(row.named_tokens || 0))}${blockedByName.length ? `, of which ${blockedByName.length} are closed out by name` : ""}</li>
</ul>
${blockedByName.length ? `<details><summary>Crawlers closed out by name</summary><p class="small">${blockedByName.map((t) => `<code>${esc(t)}</code>`).join(" ")}</p></details>` : ""}` : `<div class="note warn">We have no definite reading for this site, so we report nothing about its rules.</div>`}
<p><a class="btn" href="/check?site=${esc(host)}">Read it again now</a> <a class="btn alt" href="/policy">Write your own AI policy</a></p>
<p class="small mut">&ldquo;Closed&rdquo; means the home page path <code>/</code> is disallowed for that crawler. &ldquo;Partly closed&rdquo; means some paths are disallowed, not the home page. A robots.txt is a request, not a proof of what crawlers do. Data: CC BY-SA 4.0. <a href="/about">Method and limits</a>.</p>`;
  return shell(x, { title: `${host}: what it tells AI crawlers (robots.txt snapshot) | Readable Web`, description: `Dated reading of ${host}'s robots.txt: which AI crawlers it lets in or keeps out, and which AI preference signals it declares.`, path: `/site/${host}`, body });
}

export function siteMissing(x, host) {
  const body = `<h1>${esc(host)}</h1><p class="lead">This site is not in the Atlas snapshot. You can read its robots.txt live.</p>
<p><a class="btn" href="/check?site=${esc(host)}">Check ${esc(host)} now</a></p>`;
  return shell(x, { title: `${host} | Readable Web`, description: "Site not in the Atlas snapshot.", path: `/site/${host}`, body, noindex: true });
}

// ---------- Policy Builder ----------
export function policyPage(x, { input = null, result = null } = {}) {
  const T = x.stats.sets.top10k;
  const c = result ? result.choices : { ai_training: false, ai_answers_and_search: true, user_requested_fetch: true };
  const radio = (name, val, on, label) => `<label class="opt"><input type="radio" name="${name}" value="${val}"${on ? " checked" : ""}> ${label}</label>`;
  const q = (name, legend, help, yes) => `<fieldset><legend>${legend}</legend><p class="small mut">${help}</p>${radio(name, "yes", yes, "Yes, allow")}${radio(name, "no", !yes, "No, refuse")}</fieldset>`;
  let out = "";
  if (result) {
    const sc = result.self_check;
    out = `<h2 id="result">Your robots.txt</h2>
${result.warnings.length ? `<div class="note warn"><b>Read this first.</b><ul>${result.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
<pre id="out">${esc(result.robots_txt)}</pre>
<p><button type="button" id="copy">Copy</button> <button type="button" class="alt" id="dl">Download robots.txt</button> <span id="done" class="small mut" role="status"></span></p>
<p class="small">${esc(result.how_to_use)} ${esc(result.not_changed)}</p>
<h3>Self-check: ${sc.all_ok ? '<span class="tag open">all lines do what you chose</span>' : '<span class="tag closed">something needs your attention</span>'}</h3>
<p class="small mut">We read the text above with the same reader that built the Atlas, and compared the answer with your choices.</p>
<div class="scroll"><table><thead><tr><th>Crawler</th><th>You chose</th><th>The file says</th><th>Check</th></tr></thead><tbody>
${sc.crawlers.map((r) => `<tr><td><code>${esc(r.token)}</code><br><span class="small mut">${esc(r.operator || "")}</span></td><td>${esc(r.wanted)}</td><td>${esc(r.result)}</td><td>${r.ok ? '<span class="tag open">OK</span>' : '<span class="tag closed">Conflict</span>'}</td></tr>`).join("")}
${sc.signals.map((r) => `<tr><td><code>${esc(r.signal)}</code></td><td>${esc(r.wanted)}</td><td>${esc(r.result)}</td><td>${r.ok ? '<span class="tag open">OK</span>' : '<span class="tag closed">Conflict</span>'}</td></tr>`).join("")}
</tbody></table></div>
${offer(x, "policy")}
<script>
(function(){var t=document.getElementById('out').textContent,d=document.getElementById('done');
function ping(e){try{navigator.sendBeacon('/ping?e='+e)}catch(_){}}
document.getElementById('copy').onclick=function(){navigator.clipboard.writeText(t).then(function(){d.textContent='Copied.';ping('policy_copy')},function(){d.textContent='Select the text and copy it by hand.'})};
document.getElementById('dl').onclick=function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain'}));a.download='robots.txt';a.click();d.textContent='Downloaded.';ping('policy_download')};})();
</script>`;
  }
  const body = `<h1>AI Policy Builder</h1>
<p class="lead">Decide what AI may do with your site. Answer three questions and get the exact lines for your robots.txt.</p>
<form action="/policy#result" method="post">
${q("training", "1. AI training", "May AI companies use your pages to train their models?", c.ai_training)}
${q("answers", "2. AI answers and AI search", "May AI search engines read your pages so they can cite you and link to you in their answers?", c.ai_answers_and_search)}
${q("user", "3. Assistants acting for a person", "When someone asks an assistant about your page, may it open the page for them?", c.user_requested_fetch)}
<details${input && input.existing ? " open" : ""}><summary>I already have a robots.txt (optional)</summary>
<p class="small mut">Paste it here. We keep every line of yours as it is, add our block at the end, and warn you if one of your lines contradicts your choices.</p>
<textarea name="existing" aria-label="Your current robots.txt" spellcheck="false">${esc(input?.existing || "")}</textarea></details>
<p><button type="submit">Write my robots.txt</button></p>
</form>
${out}
<h2>Which line is honored by whom</h2>
<p>There are four ways to state an AI preference in robots.txt today. The builder writes all of them, so your choice is stated in every form a crawler may read.</p>
${SIGNALS.map((s) => `<div class="card"><h3>${esc(s.name)}</h3><pre>${esc(s.example)}</pre><p>${esc(s.what)}${s.spec ? ` <a href="${esc(s.spec)}" rel="noopener">Specification</a>` : ""}</p>
<ul>${s.honored_by.map((h) => `<li><b>${esc(h.who)}</b>: ${esc(h.status)}${/^https:/.test(h.source) ? ` (<a href="${esc(h.source)}" rel="noopener">source</a>${h.source_date ? `, ${esc(h.source_date)}` : ""})` : ""}${h.note ? ` <span class="small mut">${esc(h.note)}</span>` : ""}</li>`).join("")}</ul>
<p class="small mut">Limit: ${esc(s.limit)}</p></div>`).join("")}
<h2>How many sites use each one</h2>
<div class="scroll"><table><thead><tr><th>Among the world's most visited sites (the top-10,000 list)</th><th>Sites</th><th>Share</th></tr></thead><tbody>
<tr><td>Close out at least one AI training crawler by name</td><td>${num(T.blocks_any_training_token_by_name)}</td><td>${pct(T.blocks_any_training_token_by_name, T.definite)}</td></tr>
<tr><td>Declare the shared signal <code>${USAGE_TOKEN_TRAINING}</code></td><td>${num(T.usage_token.declared)}</td><td>${pct(T.usage_token.declared, T.definite, 2)}</td></tr>
<tr><td>Declare a <code>Content-Signal</code> line</td><td>${num(T.content_signal.declared)}</td><td>${pct(T.content_signal.declared, T.definite, 2)}</td></tr>
<tr><td>Declare a <code>Content-Usage</code> rule</td><td>${num(T.content_usage.declared)}</td><td>${pct(T.content_usage.declared, T.definite, 2)}</td></tr>
</tbody></table></div>
<p class="small mut">${measured(x)} Shares are of the ${num(T.definite)} sites with a definite reading. <a href="/atlas">More in the Atlas</a>.</p>
<p class="small mut">A robots.txt states your wishes. It is not a lock, and this page is not legal advice.</p>`;
  return shell(x, { title: "AI Policy Builder: robots.txt lines for AI training, AI search and assistants | Readable Web", description: "Answer three questions and get the exact robots.txt lines that state your AI policy, with a self-check and the list of who honors which line.", path: "/policy", body });
}

// ---------- Bot ID ----------
export function botPage(x, { ua = "", result = null } = {}) {
  const top = x.stats.top_blocked_tokens.slice(0, 15);
  const T = x.stats.sets.top10k;
  let out = "";
  if (result) {
    out = `<h2 id="result">Result</h2><div class="note${result.kind === "unknown" || result.kind === "unlisted_bot" ? " warn" : ""}">${esc(result.summary)}</div>
${result.matches.map((m) => `<div class="card"><h3><code>${esc(m.token)}</code>${m.operator ? ` · ${esc(m.operator)}` : ""}</h3>
<p>${esc(m.purpose)}${m.description ? `<br><span class="small mut">${esc(m.description)}</span>` : ""}</p>
<p class="small">${m.documented_by_operator ? `Documented by its operator: <a href="${esc(m.documentation)}" rel="noopener">documentation</a>.` : `Source: ${esc(m.source)}.`}${m.note ? ` ${esc(m.note)}` : ""}</p>
${m.robots_txt_to_block ? `<p class="small">To refuse it, add to your robots.txt:</p><pre>${esc(m.robots_txt_to_block)}</pre>` : ""}</div>`).join("")}
<p class="small mut">${esc(result.caution)}</p>${offer(x, "bot")}`;
  }
  const body = `<h1>Bot ID</h1>
<p class="lead">Paste a user agent, or a whole line of your access log. We tell you who it claims to be.</p>
<form action="/bot#result" method="post">
<textarea name="ua" aria-label="User agent or log line" placeholder="Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.3; +https://openai.com/gptbot)" spellcheck="false" required>${esc(ua)}</textarea>
<p><button type="submit">Identify</button></p>
</form>
<p class="small mut">The text you paste is read once to answer you and is not stored.</p>
${out}
<h2>The crawlers sites close out most</h2>
<div class="scroll"><table><thead><tr><th>Crawler name in robots.txt</th><th>Sites closing it out by name</th><th>Share</th></tr></thead><tbody>
${top.map((t) => `<tr><td><code>${esc(t.token)}</code></td><td>${num(t.origins)}</td><td>${pct(t.origins, T.definite)}</td></tr>`).join("")}
</tbody></table></div>
<p class="small mut">${measured(x)} Among the world's most visited sites (the top-10,000 list), ${num(T.definite)} with a definite reading. Names are shown as written in the files, in lower case.</p>`;
  return shell(x, { title: "Bot ID: identify a crawler from its user agent | Readable Web", description: "Paste a user agent or a log line and learn which bot it is, who runs it, what it is for and how to refuse it in robots.txt.", path: "/bot", body });
}

// ---------- Atlas ----------
const TRAIN = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "CCBot"];
const OTHERS = ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User", "Claude-User", "Perplexity-User", "Googlebot", "Bingbot"];

function botRows(S, tokens) {
  return tokens.map((t) => { const b = S.bots[t]; const info = BOTS.find((k) => k.token === t); return `<tr><td><code>${t}</code><br><span class="small mut">${esc(info.operator)} · ${esc(ROLE_LABEL[info.role])}</span></td><td>${num(b.blocked)}</td><td>${pct(b.blocked, S.definite)}</td><td>${bar(b.blocked, S.definite)}</td><td>${num(b.blocked_by_name)}</td></tr>`; }).join("");
}

function setTables(S) {
  return `<h2>AI training crawlers</h2>
<div class="scroll"><table><thead><tr><th>Crawler</th><th>Sites closing their home page</th><th>Share</th><th></th><th>Of which by name</th></tr></thead><tbody>${botRows(S, TRAIN)}</tbody></table></div>
<h2>AI search, assistants and classic search</h2>
<div class="scroll"><table><thead><tr><th>Crawler</th><th>Sites closing their home page</th><th>Share</th><th></th><th>Of which by name</th></tr></thead><tbody>${botRows(S, OTHERS)}</tbody></table></div>
<h2>AI preference signals</h2>
<div class="scroll"><table><thead><tr><th>Signal</th><th>Sites</th><th>Share</th></tr></thead><tbody>
<tr><td>Shared signal <code>${USAGE_TOKEN_TRAINING}</code> declared</td><td>${num(S.usage_token.declared)}</td><td>${pct(S.usage_token.declared, S.definite, 2)}</td></tr>
<tr><td><code>Content-Signal</code> line declared</td><td>${num(S.content_signal.declared)}</td><td>${pct(S.content_signal.declared, S.definite, 2)}</td></tr>
<tr><td>… with <code>ai-train=no</code></td><td>${num(S.content_signal.ai_train_no)}</td><td>${pct(S.content_signal.ai_train_no, S.definite, 2)}</td></tr>
<tr><td><code>Content-Usage</code> rule declared</td><td>${num(S.content_usage.declared)}</td><td>${pct(S.content_usage.declared, S.definite, 2)}</td></tr>
<tr><td>Closed to all crawlers (<code>User-agent: *</code> with <code>Disallow: /</code>)</td><td>${num(S.closed_to_all)}</td><td>${pct(S.closed_to_all, S.definite, 2)}</td></tr>
<tr><td>Serve a valid <code>/llms.txt</code></td><td>${num(S.llms_txt.valid)}</td><td>${pct(S.llms_txt.valid, S.llms_txt.checked, 2)} of ${num(S.llms_txt.checked)} checked</td></tr>
</tbody></table></div>`;
}

const readingNote = (S) => `${num(S.definite)} of ${num(S.origins)} sites gave a definite reading (${Object.entries(S.readings).map(([k, v]) => `${esc(k.replace(/_/g, " "))}: ${num(v)}`).join(", ")}). Shares are of the sites with a definite reading.`;

export function atlasPage(x) {
  const st = x.stats, T = st.sets.top10k;
  const cc = st.country_gptbot;
  const body = `<h1>The Atlas</h1>
<p class="lead">What the world's most visited websites tell AI crawlers. One reading of robots.txt for ${num(st.origins)} sites: the global top 10,000 and the top sites of 32 country domains, .gov and .edu.</p>
<p><a class="btn" href="${esc(st.files.csv)}">Download CSV</a> <span class="small mut">${num(Math.round(st.files.csv_bytes / 1024))} KB · ${esc(st.license)} · <a href="${esc(st.files.about)}">columns and method (JSON)</a> · <a href="/data/SHA256SUMS">checksums</a></span></p>
<form class="row" action="/site" method="get"><label class="sr" for="h">Site</label><input id="h" type="text" name="host" placeholder="Look up a site in the Atlas, for example nytimes.com" autocapitalize="none" spellcheck="false" required><button type="submit" class="alt">Look up</button></form>
<p class="small mut">${measured(x)} ${readingNote(T)}</p>
<h2>World top 10,000</h2>
${setTables(T)}
<h2>By country domain: who closes out GPTBot</h2>
<p class="small mut">Each country sample is up to 300 of the most visited sites under that country's domain suffix. It is a proxy for a country, with clear limits: see <a href="/about">method</a>.</p>
<div class="scroll"><table><thead><tr><th>Sample</th><th>Sites closing out GPTBot</th><th>Share</th><th></th></tr></thead><tbody>
${cc.map((c) => `<tr><td><a href="/atlas/${esc(c.set)}">${esc(c.label)}</a></td><td>${num(c.blocked)} of ${num(c.definite)}</td><td>${c.share}%</td><td>${bar(c.blocked, c.definite)}</td></tr>`).join("")}
</tbody></table></div>
<p class="small">Other samples: ${["top1k", "known", "tld-gov", "tld-edu"].filter((k) => st.sets[k]).map((k) => `<a href="/atlas/${k}">${esc(st.sets[k].label)}</a>`).join(" · ")}</p>
<h2>Cite or reuse</h2>
<p>Readable Web Atlas, collection of ${esc(st.collected)}. License: Creative Commons Attribution-ShareAlike 4.0. The list of sites comes from the Chrome UX Report (October 2026). Each row gives the site, the time of the reading, the HTTP status, and the answer for 17 crawlers and 3 signals.</p>
<p class="small mut">One reading, from one place, with one declared user agent. A robots.txt is a request to crawlers: it does not show what crawlers do. <a href="/about">Method and limits</a> · <a href="/lab">Our predictions and how they turned out</a>.</p>`;
  return shell(x, {
    title: "Atlas: what the world's most visited sites tell AI crawlers (open data) | Readable Web",
    description: `Open dataset: robots.txt rules for AI crawlers and AI preference signals of ${st.origins} of the most visited sites, by country. Free to download.`,
    path: "/atlas", body,
    jsonld: { "@context": "https://schema.org", "@type": "Dataset", name: "Readable Web Atlas", description: "What the robots.txt of the world's most visited websites tells AI crawlers, with AI preference signals, by country sample.", url: x.origin + "/atlas", license: "https://creativecommons.org/licenses/by-sa/4.0/", dateModified: st.collected, creator: { "@type": "Organization", name: "Readable Web" }, distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: x.origin + st.files.csv }] },
  });
}

export function atlasSetPage(x, key, list) {
  const S = x.stats.sets[key];
  const letter = { b: "blocked", p: "partial", a: "allowed" };
  const body = `<p class="small"><a href="/atlas">Atlas</a> › sample</p>
<h1>${esc(S.label)}</h1>
<p class="small mut">${measured(x)} ${readingNote(S)}</p>
${setTables(S)}
${list ? `<h2>Sites in this sample</h2>
<div class="scroll"><table><thead><tr><th>Site</th>${list.tokens.map((t) => `<th>${esc(t)}</th>`).join("")}<th>Shared signal</th></tr></thead><tbody>
${list.rows.map((r) => `<tr><td><a href="/site/${esc(r.h)}">${esc(r.h)}</a></td>${[...r.s].map((ch) => `<td>${letter[ch] ? stateTag(letter[ch]) : '<span class="small mut">no reading</span>'}</td>`).join("")}<td>${r.ut === "n" ? '<span class="tag closed">no training</span>' : r.ut === "y" ? '<span class="tag open">training ok</span>' : ""}</td></tr>`).join("")}
</tbody></table></div>` : `<p>The full list of sites is in the <a href="${esc(x.stats.files.csv)}">CSV file</a>. See also the <a href="/atlas/top1k">world top 1,000</a>.</p>`}`;
  return shell(x, { title: `${S.label}: what its top sites tell AI crawlers | Readable Web Atlas`, description: `Measured robots.txt rules for AI crawlers among the most visited sites of the sample ${S.label}.`, path: `/atlas/${key}`, body });
}

// ---------- Crawlers and signals ----------
export function botsPage(x) {
  const T = x.stats.sets.top10k;
  const body = `<h1>Crawlers and signals</h1>
<p class="lead">The ${BOTS.length} crawler names we report on, each documented by its operator, and the four ways to state an AI preference in robots.txt.</p>
<div class="scroll"><table><thead><tr><th>Name in robots.txt</th><th>Operator</th><th>What it is for</th><th>Top-10,000 sites closing it out</th></tr></thead><tbody>
${BOTS.map((b) => `<tr><td><code>${b.token}</code></td><td>${esc(b.operator)}</td><td>${esc(ROLE_LABEL[b.role])}: ${esc(b.product)}. <a href="${esc(b.doc)}" rel="noopener">Operator's documentation</a> <span class="small mut">(opened ${b.checked})</span>${b.note ? `<br><span class="small mut">${esc(b.note)}</span>` : ""}</td><td>${pct(T.bots[b.token].blocked, T.definite)}</td></tr>`).join("")}
</tbody></table></div>
<p class="small mut">${measured(x)}</p>
<h2>The four signals</h2>
${SIGNALS.map((s) => `<div class="card"><h3>${esc(s.name)}</h3><pre>${esc(s.example)}</pre><p>${esc(s.what)}</p><ul>${s.honored_by.map((h) => `<li><b>${esc(h.who)}</b>: ${esc(h.status)}${/^https:/.test(h.source) ? ` (<a href="${esc(h.source)}" rel="noopener">source</a>)` : ""}</li>`).join("")}</ul><p class="small mut">Limit: ${esc(s.limit)}</p></div>`).join("")}
<p><a class="btn" href="/policy">Write your AI policy</a></p>`;
  return shell(x, { title: "AI crawlers and AI preference signals, with sources | Readable Web", description: "The AI crawlers documented by their operators, what each is for, how many top sites close them out, and who honors which robots.txt signal.", path: "/bots", body });
}

// ---------- Game ----------
export function playPage(x, game) {
  const body = `<h1>Open or closed?</h1>
<p class="lead">Eight famous sites. For each one: does it let this AI crawler read its home page? New set every day.</p>
<div class="card" id="g" aria-live="polite"><p>This game needs JavaScript.</p></div>
<p class="small mut">Answers come from the real robots.txt of each site, read for the <a href="/atlas">Atlas</a>. Collection: ${esc(x.stats.collected_paris)}. No account, nothing stored on your device.</p>
<script>
(function(){var G=${JSON.stringify(game).replace(/</g, "\\u003c")},i=0,res=[],started=false,el=document.getElementById('g');
function ping(e,x){try{navigator.sendBeacon('/ping?e='+e+(x!=null?'&x='+x:''))}catch(_){}}
function h(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function show(){var q=G.q[i];el.innerHTML='<p class="small mut">Question '+(i+1)+' of '+G.q.length+'</p><p class="q">Can <code>'+h(q.t)+'</code> read the home page of <b>'+h(q.h)+'</b>?</p><p class="small mut">'+h(q.w)+'</p><p><button class="big" id="o">Open</button> <button class="big alt" id="c">Closed</button></p>';
document.getElementById('o').onclick=function(){ans(true)};document.getElementById('c').onclick=function(){ans(false)}}
function ans(open){if(!started){started=true;ping('game_start')}var q=G.q[i],ok=(open===q.a);res.push(ok);
el.innerHTML='<p class="small mut">Question '+(i+1)+' of '+G.q.length+'</p><p class="q">'+(ok?'Right.':'No.')+' <b>'+h(q.h)+'</b> is <span class="tag '+(q.a?'open">open':'closed">closed')+'</span> to <code>'+h(q.t)+'</code>.</p><p class="small">'+h(q.e)+' <a href="/site/'+h(q.o)+'">See the full reading</a></p><p><button class="big" id="n">'+(i+1<G.q.length?'Next':'See my score')+'</button></p>';
document.getElementById('n').onclick=function(){i++;if(i<G.q.length)show();else end()}}
function end(){var s=res.filter(Boolean).length;ping('game_finish',s);var grid=res.map(function(r){return r?'\\uD83D\\uDFE9':'\\uD83D\\uDFE5'}).join('');
var txt='Readable Web: Open or closed? '+G.day+'\\n'+s+'/'+res.length+' '+grid+'\\n'+location.origin+'/play';
el.innerHTML='<p class="stat">'+s+' / '+res.length+'</p><p>'+grid+'</p><p>'+(s>=7?'You read the web like a crawler.':s>=4?'Not bad. The web is less predictable than it looks.':'Surprising, right? Many sites decide differently from what people expect.')+'</p><p><button id="s">Share my score</button> <a class="btn alt" href="/atlas">See the data</a></p><p id="d" class="small mut" role="status"></p><p class="small">Come back tomorrow for eight new sites.</p>';
document.getElementById('s').onclick=function(){ping('game_share');var d=document.getElementById('d');if(navigator.share){navigator.share({text:txt}).catch(function(){})}else{navigator.clipboard.writeText(txt).then(function(){d.textContent='Score copied. Paste it where you like.'},function(){d.textContent=txt})}}}
if(G.q.length)show();else el.innerHTML='<p>No game today: the data is being refreshed.</p>';})();
</script>`;
  return shell(x, { title: "Open or closed? A daily game on what famous sites tell AI | Readable Web", description: "Guess which famous websites let AI crawlers read them. Eight real cases a day, from measured data.", path: "/play", body });
}

// ---------- Lab ----------
export function labPage(x, report, counters) {
  const tag = (v) => `<span class="tag ${v === "CONFIRMED" ? "open" : v === "REFUTED" ? "closed" : "pending"}">${esc(v)}</span>`;
  const dataH = report.filter((r) => r.kind !== "live counter");
  const liveH = report.filter((r) => r.kind === "live counter");
  const rows = (list) => list.map((r) => `<tr id="${r.id}"><td><b>${r.id}</b><br><span class="small mut">${esc(r.block)}</span></td><td>${esc(r.hypothesis)}<br><span class="small mut">False if: ${esc(r.false_if)}</span></td><td>${esc(r.measure)}</td><td>${tag(r.verdict)}</td></tr>`).join("");
  const refuted = dataH.filter((r) => r.verdict === "REFUTED");
  const body = `<h1>The lab</h1>
<p class="lead">Every part of this site started with a prediction, written and dated before launch. Here is each one, with what the measurements say. A refuted prediction stays on this page.</p>
<p class="small mut">Predictions were first committed to the public repository on 5 December 2026 at 00:32 (Europe/Paris), before any data was collected and before anything was online. <a href="${esc(x.repo)}/blob/main/readable-web/HYPOTHESES.md">Read the file and its history</a>.</p>
${refuted.length ? `<div class="note warn"><b>Where we were wrong:</b> ${refuted.map((r) => `<a href="#${r.id}">${r.id}</a>`).join(", ")}.</div>` : ""}
<h2>Predictions about the data</h2>
<p class="small mut">Measured once, on the first collection (${esc(x.results?.collected_paris || "")}). Later collections do not change these verdicts.</p>
<div class="scroll"><table><thead><tr><th></th><th>Prediction</th><th>Measured</th><th>Verdict</th></tr></thead><tbody>${rows(dataH)}</tbody></table></div>
<h2>Predictions about use</h2>
<p class="small mut">Live counters, read now. They count events, not people: no cookie, no IP address, no user agent text is stored. &ldquo;Browser&rdquo; is our best guess from the request headers.</p>
<div class="scroll"><table><thead><tr><th></th><th>Prediction</th><th>Measured so far</th><th>Verdict</th></tr></thead><tbody>${rows(liveH)}</tbody></table></div>
<h2>Raw counters</h2>
${counters && counters.length ? `<div class="scroll"><table><thead><tr><th>Event</th><th>Class</th><th>Count</th></tr></thead><tbody>${counters.map((c) => `<tr><td><code>${esc(c.label)}</code></td><td>${esc(c.cls)}</td><td>${num(Number(c.n))}</td></tr>`).join("")}</tbody></table></div>` : `<p class="mut">${counters ? "No event counted yet." : "Counters are not available right now."}</p>`}
<p class="small"><a href="/api/lab">The same report as JSON</a></p>`;
  return shell(x, { title: "The lab: our predictions and what the measurements say | Readable Web", description: "Pre-registered hypotheses of the Readable Web experiment with live measures and verdicts, including the refuted ones.", path: "/lab", body });
}

// ---------- About ----------
export function aboutPage(x) {
  const st = x.stats, T = st.sets.top10k;
  const body = `<h1>Method, limits and privacy</h1>
<h2>Why this exists</h2>
<p>AI assistants can only help a person with what they are allowed to read. Website owners should decide that knowingly, and everyone should be able to see what the web has decided. Readable Web gives owners free tools to decide, publishes what the most visited sites decided as open data, gives AI agents the same tools, and reports its own results in public.</p>
<h2>How the Atlas is collected</h2>
<ul>
<li><b>Sites.</b> ${num(st.origins)} sites from the Chrome UX Report popularity list of October 2026: every site in the world top 10,000, plus up to 300 of the most visited sites under each of 32 country domain suffixes and under .gov and .edu, taken from the top 100,000.</li>
<li><b>Reading.</b> One request for <code>/robots.txt</code> and one for <code>/llms.txt</code> per site, with a declared user agent (<code>${esc(st.run.user_agent || "ReadableWebAtlas/1.0")}</code>), from a GitHub Actions runner. Collection: ${esc(st.collected_paris)}.</li>
<li><b>Definite reading.</b> A file that was read, a clear answer that no file exists, or another 4xx answer (RFC 9309: everything allowed). A web page served instead of the file, and the answers 401, 403 and 429, do not count: they are often shown only to our reader. In the world top 10,000: ${num(T.definite)} of ${num(T.origins)} sites. Sites that refused, failed or timed out are counted apart and are never guessed.</li>
<li><b>Closed.</b> A crawler is &ldquo;closed out&rdquo; when the home page path <code>/</code> is disallowed for it, by a group naming it or by the group for all crawlers. Rules are read as in RFC 9309: the most specific group, then the longest matching rule.</li>
<li><b>Reproducible.</b> The raw collection, the code and the list of sites are in the <a href="${esc(x.repo)}">public repository</a>. The files on this site are rebuilt from the raw collection at each deployment.</li>
</ul>
<h2>Limits you should know</h2>
<ul>
<li>A robots.txt is a request. It says what a site asks of crawlers, not what crawlers do.</li>
<li>One reading, from one place. Some sites answer differently by country, by network or by user agent. A site that blocked our reader is reported as &ldquo;no definite reading&rdquo;.</li>
<li>We read the rule for the home page. A site can open its home page and close other sections, or the reverse. &ldquo;Partly closed&rdquo; flags sites that close some paths to a crawler named in the file.</li>
<li>A country sample is the most visited sites under a country's domain suffix. It misses that country's sites on .com, and it includes foreign sites that use the suffix. The United States has no sample of this kind.</li>
<li>The status &ldquo;honored by&rdquo; of each signal is taken from what each company published, with the date. We do not test whether a company keeps its word.</li>
<li>Bot ID reads a name in a text. A user agent can be faked.</li>
<li>The license of the Chrome UX Report list is not stated in the source we used. We publish our own readings under CC BY-SA 4.0 and name the list as the source of the site names.</li>
</ul>
<h2>Privacy</h2>
<ul>
<li>No account, no cookie, no advertising, no third-party script.</li>
<li>We count events to test our predictions: a day, an event name such as &ldquo;page_home&rdquo;, and a class (browser, script or bot) guessed from request headers. We do not store IP addresses, user agent text, the sites you check or the text you paste.</li>
<li>When you check a site, our server sends two requests to that site (robots.txt and llms.txt), with a declared user agent.</li>
</ul>
<h2>Who is behind it</h2>
<p>Readable Web is an independent experiment built with AI assistance and run by a small team. Its sibling project, AI Crawler Access Check, covers software brands. Questions, corrections and data errors: <a href="${esc(x.repo)}/issues">open an issue on the public repository</a>.</p>`;
  return shell(x, { title: "Method, limits and privacy | Readable Web", description: "How the Readable Web Atlas is collected, what it can and cannot tell, and what this site records about visitors.", path: "/about", body });
}

// ---------- API docs ----------
export function apiPage(x) {
  const o = x.origin;
  const ex = (s) => `<pre>${esc(s)}</pre>`;
  const body = `<h1>API and MCP</h1>
<p class="lead">Everything on this site is also available to programs and AI agents. No key, no account. Please stay under one request per second.</p>
<h2>MCP server</h2>
<p>Endpoint (Streamable HTTP, no authentication, stateless):</p>${ex(`${o}/mcp`)}
<p class="small mut">Protocol revisions: 2026-07-28 (no handshake, <code>server/discover</code>) and the earlier handshake revisions 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05.</p>
<p>Tools: <code>build_ai_policy</code>, <code>explain_robots_txt</code>, <code>check_site</code>, <code>identify_bot</code>, <code>get_atlas_site</code>, <code>get_atlas_stats</code>, <code>list_bots</code>, <code>get_lab</code>.</p>
<h2>JSON API</h2>
<p>Machine-readable description: <a href="/openapi.json">/openapi.json</a>. Summary for language models: <a href="/llms.txt">/llms.txt</a>.</p>
<div class="scroll"><table><thead><tr><th>Request</th><th>What you get</th></tr></thead><tbody>
<tr><td><code>GET /api/check?site=example.org</code></td><td>Live reading of the site's robots.txt: answer for each AI crawler, signals, plain summary.</td></tr>
<tr><td><code>GET /api/site?host=example.org</code></td><td>The site's dated row in the Atlas, if it is one of the ${num(x.stats.origins)} sites.</td></tr>
<tr><td><code>GET or POST /api/policy</code></td><td>robots.txt lines for your choices (<code>training</code>, <code>answers</code>, <code>user</code> = yes or no; optional <code>existing</code> file), with a self-check.</td></tr>
<tr><td><code>POST /api/explain</code></td><td>Explains a robots.txt text you send (<code>robots_txt</code>, optional <code>path</code>).</td></tr>
<tr><td><code>GET /api/bot?ua=…</code></td><td>Identifies a bot from a user agent or a log line.</td></tr>
<tr><td><code>GET /api/bots</code></td><td>The crawlers and signals we report on, with sources.</td></tr>
<tr><td><code>GET /api/atlas</code> · <code>?set=cc-fr</code></td><td>Atlas statistics, for the world top 10,000 or one sample.</td></tr>
<tr><td><code>GET /api/lab</code></td><td>Our predictions, the live measures and the verdicts.</td></tr>
</tbody></table></div>
<h3>Examples</h3>
${ex(`curl "${o}/api/check?site=wikipedia.org"`)}
${ex(`curl -X POST "${o}/api/policy" -H "content-type: application/json" \\\n  -d '{"training":"no","answers":"yes","user":"yes"}'`)}
<h2>Data files</h2>
<p><a href="${esc(x.stats.files.csv)}">CSV</a> · <a href="${esc(x.stats.files.about)}">columns and method (JSON)</a> · <a href="/data/SHA256SUMS">checksums</a>. License: CC BY-SA 4.0.</p>
<p class="small mut">Answers are computed from public files and published statements. They are information, not legal advice.</p>`;
  return shell(x, { title: "API and MCP server | Readable Web", description: "JSON API, OpenAPI description and MCP server for Readable Web: check a site, build an AI policy, identify a bot, query the Atlas.", path: "/api", body, noindex: true });
}

export function notFound(x, path) {
  const body = `<h1>Page not found</h1><p class="lead">There is nothing at this address.</p>${checkForm()}<p><a href="/">Back to the home page</a></p>`;
  return shell(x, { title: "Not found | Readable Web", description: "Page not found.", path, body, noindex: true });
}
