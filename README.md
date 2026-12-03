# AI Crawler Access Check

Free tool, JSON API, MCP server, badge and daily game: check which AI answer, search and training crawlers a website's `robots.txt` allows on its homepage. Built by the **AnswerRank team**.

## Live links

| What | URL |
|---|---|
| Tool | https://ai-crawler-check.lasto.workers.dev |
| Daily game | https://ai-crawler-check.lasto.workers.dev/play |
| Open dataset (CC BY 4.0) | https://ai-crawler-check.lasto.workers.dev/data |
| Method and limits | https://ai-crawler-check.lasto.workers.dev/about |
| API and MCP docs | https://ai-crawler-check.lasto.workers.dev/api |
| OpenAPI | https://ai-crawler-check.lasto.workers.dev/openapi.json |
| MCP endpoint (Streamable HTTP, no key) | https://ai-crawler-check.lasto.workers.dev/mcp |
| Badge example | https://ai-crawler-check.lasto.workers.dev/badge/freshbooks.com.svg |
| Related rankings | https://answerrank.lasto.workers.dev |

```
GET https://ai-crawler-check.lasto.workers.dev/api/check?domain=example.com
```

MCP client config:

```json
{ "mcpServers": { "ai-crawler-check": { "url": "https://ai-crawler-check.lasto.workers.dev/mcp" } } }
```

Tools: `check_ai_crawler_access`, `list_ai_crawlers`, `get_brand_dataset`. Registry metadata is in [`mcp-listing/server.json`](mcp-listing/server.json).

## Headline results (snapshot 2026-12-03)

103 software brand websites, 17 documented crawlers, path `/` only, RFC 9309.

- 1 of 103 blocks AI answer and search crawlers from its homepage (`getbento.com`) [measured].
- 4 of 103 block at least one crawler or opt-out token [measured].
- 99 of 103 allow all 17 on the homepage [calculated: 103 − 4].

Files: [`dataset/`](dataset/) (`ai-crawler-access-2026-12.csv`, `.json`, README, SHA256SUMS, CITATION.cff). Cite as: AnswerRank team, “AI crawler access of software brand websites”, 2026-12-03, https://ai-crawler-check.lasto.workers.dev/data.

## What this is for

AI should help people find useful sites. That only works when those sites can be read by AI search, and when their owners can see it. This tool answers “can they read me?”. Whether assistants actually *name* a brand is a separate measurement (see the Answer Desk audit link on the site).

## Limits

The tool reads public `robots.txt` and the homepage. It cannot see firewalls or bot management that block crawlers by IP or signature. `Google-Extended` and `Applebot-Extended` are control tokens, not crawlers. Results are a snapshot; re-check live at `/check/<domain>`. Measurement, not endorsement.

## Repository layout

```
src/core.js          robots.txt parser (RFC 9309) and live check
src/worker.js        HTTP pages, JSON API, MCP, badge, game, /ping
scripts/build.mjs    builds the Worker bundle (D1 id from env, not committed)
scripts/seed.mjs     refreshes dataset/ via the live API (~1 req/s)
data/                brand list, seed used at build time, public IndexNow key
dataset/             CC BY 4.0 snapshot of 103 sites
mcp-listing/         official MCP Registry server.json (remote, no npm package)
```

Anonymous request counts (day, route label, browser-or-script class only: no IP, no cookie, no domain checked) use a Cloudflare D1 binding named `DB`. Set `D1_DATABASE_ID` when regenerating the deploy script; do not commit account or database identifiers.

Rebuild: `node scripts/build.mjs` (writes `bundle/`, gitignored). Deploy is done with the Cloudflare API (Worker name `ai-crawler-check`, subdomain `*.lasto.workers.dev`).

## Licence and contact

Code: MIT. Dataset: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Public contact: haynbroit@hotmail.com.
