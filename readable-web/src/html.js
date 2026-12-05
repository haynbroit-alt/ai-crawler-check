// Page shell, styles and small HTML helpers. No external asset, no cookie, no tracker.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const num = (n) => (typeof n === "number" ? n.toLocaleString("en-US") : esc(n));
export const pct = (a, b, digits = 1) => (b ? (Math.round((a / b) * 100 * 10 ** digits) / 10 ** digits).toFixed(digits) + "%" : "n/a");

const CSS = `
:root{--bg:#fbfaf7;--fg:#1b1d1f;--mut:#5d646b;--line:#dedbd3;--card:#fff;--acc:#0b6b5c;--acc2:#e6f3ef;--open:#0f7b3f;--openbg:#e4f5ea;--closed:#b3261e;--closedbg:#fbe9e7;--part:#8a5a00;--partbg:#fdf1d7;--code:#f1efe9}
@media (prefers-color-scheme:dark){:root{--bg:#131516;--fg:#ecebe7;--mut:#a3a9ae;--line:#33383c;--card:#1b1e20;--acc:#5fd0b8;--acc2:#16312c;--open:#6fd695;--openbg:#143322;--closed:#ff9a8f;--closedbg:#3b1a17;--part:#f2c35e;--partbg:#3a2c0c;--code:#22262a}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--acc)}a:hover{text-decoration-thickness:2px}
.wrap{max-width:860px;margin:0 auto;padding:0 18px}
header.top{border-bottom:1px solid var(--line);background:var(--card)}
header.top .wrap{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;padding-top:12px;padding-bottom:12px}
.brand{font-weight:750;font-size:19px;text-decoration:none;color:var(--fg);letter-spacing:-.01em}
.brand b{color:var(--acc)}
nav{display:flex;flex-wrap:wrap;gap:2px 14px}nav a{font-size:15px;text-decoration:none;color:var(--mut);white-space:nowrap}nav a:hover,nav a[aria-current]{color:var(--fg);text-decoration:underline}
main{padding:26px 0 56px}
h1{font-size:clamp(27px,6vw,40px);line-height:1.13;letter-spacing:-.02em;margin:.2em 0 .45em}
h2{font-size:23px;line-height:1.25;margin:1.9em 0 .5em;letter-spacing:-.01em}
h3{font-size:18px;margin:1.4em 0 .35em}
p{margin:.6em 0}.lead{font-size:19px;color:var(--mut);max-width:44em}
.mut{color:var(--mut)}.small{font-size:14.5px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(235px,1fr))}
.grid .card{margin:0}.card h3{margin-top:.1em}
a.card{display:block;text-decoration:none;color:inherit}a.card:hover{border-color:var(--acc)}
.stat{font-size:34px;font-weight:750;letter-spacing:-.02em;line-height:1.1}
form.row{display:flex;gap:8px;flex-wrap:wrap}
input[type=text],textarea{font:inherit;width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--fg)}
form.row input[type=text]{flex:1 1 220px;width:auto}
textarea{min-height:120px;font:14px/1.45 ui-monospace,Menlo,Consolas,monospace}
button,.btn{font:inherit;font-weight:650;padding:11px 18px;border-radius:9px;border:1px solid var(--acc);background:var(--acc);color:var(--bg);cursor:pointer;text-decoration:none;display:inline-block}
button.alt,.btn.alt{background:transparent;color:var(--acc)}
fieldset{border:1px solid var(--line);border-radius:10px;margin:12px 0;padding:10px 14px}legend{font-weight:650;padding:0 6px}
label.opt{display:inline-flex;align-items:center;gap:6px;margin:4px 18px 4px 0}
pre{background:var(--code);border:1px solid var(--line);border-radius:10px;padding:13px;overflow:auto;font:13.5px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre}
code{background:var(--code);padding:1px 5px;border-radius:5px;font:.9em ui-monospace,Menlo,Consolas,monospace}
table{border-collapse:collapse;width:100%;font-size:15px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:13.5px;color:var(--mut);font-weight:650}
.scroll{overflow-x:auto}
.tag{display:inline-block;padding:1px 9px;border-radius:999px;font-size:13.5px;font-weight:650;white-space:nowrap}
.open{color:var(--open);background:var(--openbg)}.closed{color:var(--closed);background:var(--closedbg)}.partial,.pending{color:var(--part);background:var(--partbg)}.neutral{color:var(--mut);background:var(--code)}
.bar{height:9px;background:var(--code);border-radius:5px;overflow:hidden;min-width:70px}.bar i{display:block;height:100%;background:var(--acc)}
.note{border-left:4px solid var(--acc);background:var(--acc2);padding:10px 14px;border-radius:0 9px 9px 0;margin:14px 0}
.warn{border-left-color:var(--part);background:var(--partbg)}
footer{border-top:1px solid var(--line);padding:22px 0 40px;color:var(--mut);font-size:14.5px}
footer a{color:var(--mut)}
.q{font-size:21px;font-weight:650;margin:.4em 0}.big{font-size:19px;padding:15px 22px;min-width:130px}
ul.clean{list-style:none;padding:0;margin:0}ul.clean li{padding:5px 0;border-bottom:1px solid var(--line)}
.sr{position:absolute;left:-9999px}
`;

const NAV = [["/check", "Check a site"], ["/policy", "Policy Builder"], ["/bot", "Bot ID"], ["/atlas", "Atlas"], ["/play", "Game"], ["/lab", "Lab"], ["/api", "API & MCP"]];

export function page({ title, description, path, origin, body, noindex = false, jsonld = null, repo }) {
  const canonical = origin + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(canonical)}">
<link rel="alternate" type="application/json" href="${esc(origin)}/openapi.json" title="OpenAPI description">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230b6b5c'/%3E%3Cpath d='M8 10h16M8 16h16M8 22h10' stroke='%23fff' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<style>${CSS}</style>
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<header class="top"><div class="wrap">
<a class="brand" href="/">Readable <b>Web</b></a>
<nav aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}"${path === h || path.startsWith(h + "/") ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>
</div></header>
<main><div class="wrap">
${body}
</div></main>
<footer><div class="wrap">
<p><b>Readable Web</b> is an open experiment: free tools, open data and agent interfaces on what websites tell AI. Every claim on this site is either measured, with its date, or marked as a hypothesis.</p>
<p><a href="/about">Method, limits and privacy</a> · <a href="/bots">Crawlers and signals</a> · <a href="/lab">Hypotheses and results</a> · <a href="/api">API and MCP</a> · <a href="${esc(repo)}">Source code</a> · <a href="${esc(repo)}/issues">Report an error</a></p>
<p>No account, no cookie, no advertising. Code: MIT. Atlas data: CC BY-SA 4.0.</p>
</div></footer>
</body>
</html>`;
}

const STATE = { blocked: ["closed", "Closed"], partial: ["partial", "Partly closed"], allowed: ["open", "Open"], unstated: ["neutral", "Not stated"] };
export const stateTag = (s) => { const [c, t] = STATE[s] || ["neutral", "Unknown"]; return `<span class="tag ${c}">${t}</span>`; };
export const boolTag = (allowed) => stateTag(allowed ? "allowed" : "blocked");
export const bar = (a, b) => `<div class="bar" role="img" aria-label="${esc(pct(a, b))}"><i style="width:${b ? Math.min(100, (a / b) * 100).toFixed(1) : 0}%"></i></div>`;
