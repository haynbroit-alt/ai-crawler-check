# Readable Web

Free tools, open data and agent interfaces on **what websites tell AI**.

AI assistants can only help a person with what they are allowed to read. Readable Web lets a site
owner decide that knowingly, shows what the world's most visited sites decided, gives AI agents
the same tools as people, and reports its own results in public, including the ones that go
against it.

This folder is a second, independent block next to the seed project in the repository root
(AI Crawler Access Check). It is deployed as its own Cloudflare Worker, named `readable-web`.

## What is in it

| Block | What it does | Where |
|---|---|---|
| Atlas | One reading of `robots.txt` and `llms.txt` for 17,422 of the most visited sites (world top 10,000, 32 country domains, .gov, .edu). Open data, CC BY-SA 4.0. | `/atlas`, `/site/<host>`, `/data/*.csv` |
| AI Policy Builder | Three questions, then the exact `robots.txt` lines for all four AI preference signals, merged with an existing file, with a self-check. | `/policy` |
| Check a site | Live reading of any site's `robots.txt`, crawler by crawler, in plain words. | `/check` |
| Bot ID | Paste a user agent or a log line: which bot, whose, what for, how to refuse it. | `/bot` |
| Game | "Open or closed?": eight real cases a day. | `/play` |
| Lab | Every hypothesis written before launch, with its live measure and verdict. | `/lab`, [`HYPOTHESES.md`](HYPOTHESES.md) |
| Agent layer | JSON API, OpenAPI 3.1, MCP server (revision 2026-07-28 and earlier handshake revisions), `llms.txt`, RFC 9727 API catalog. | `/api/*`, `/openapi.json`, `/mcp`, `/llms.txt`, `/.well-known/api-catalog` |

## Rules this project holds itself to

- **Hypothesis first.** A block gets a dated hypothesis in `HYPOTHESES.md` before it goes live.
  Results are appended, never edited in. Refuted hypotheses stay.
- **No invented number.** Every number on a page comes from `data/atlas-stats.json`, which is
  built from the raw collection in `data/raw/`, or from the live counters. A test recomputes the
  headline numbers from the raw file.
- **No guess.** A site that refused, failed or timed out is reported as "no definite reading".
- **No personal data.** No account, no cookie. Counters hold a day, an event name and a class
  (browser, script, bot). No IP address, no user agent text, no checked site, no pasted text.
- **Inbound only.** No outreach, no solicitation. Contributions come through issues and pull
  requests on this repository.

## Layout

```
src/robots.js      RFC 9309 reader, policy tokens, Content-Signal, Content-Usage (pure functions)
src/policy.js      AI Policy Builder
src/explain.js     plain-language explanation of a robots.txt
src/check.js       live check and Atlas lookup
src/identify.js    Bot ID
src/lab.js         hypotheses and their live measures
src/game.js        the daily game
src/service.js     the eight operations shared by pages, API and MCP
src/mcp.js         MCP server (Streamable HTTP, stateless)
src/pages.js       HTML pages          src/html.js   page shell and styles
src/worker.js      routes, counters, security headers
scripts/sitelist.mjs   builds the fixed list of sites from the Chrome UX Report list
scripts/collect.mjs    reads robots.txt and llms.txt once per site (run by GitHub Actions)
scripts/aggregate.mjs  builds data/atlas-stats.json, data/game.json and public/ from data/raw/
data/raw/              raw collections, one compressed file per run, with checksums
public/                files served as they are: the CSV, its description, lookup shards
test/                  unit, end-to-end, hostile-input and data-consistency tests
```

## Run it

```
npm install
npm test            # all tests, no network
npm run build       # rebuild the published files from the latest raw collection
npm run dev         # local Worker on http://localhost:8787
```

## Deploy (human step)

Hosting is Cloudflare Workers. The simplest path is Workers Builds: in the Cloudflare dashboard,
*Workers & Pages → Create → Import a repository*, choose this repository, set the **root
directory** to `readable-web`, keep the default deploy command `npx wrangler deploy`. The Worker
name must be `readable-web`. No build command is needed: the data files are committed. The D1
database for the counters already exists and is referenced in `wrangler.jsonc`.

After the first deployment, the weekly workflow `.github/workflows/atlas-collect.yml` refreshes
the Atlas every Monday and commits the new files, which triggers a new deployment.

## Sources and licenses

- Code: MIT.
- Atlas data (our readings): CC BY-SA 4.0. Site names come from the Chrome UX Report popularity
  list (October 2026), as cached by `zakird/crux-top-lists`.
- Community bot list used by Bot ID: `ai-robots-txt/ai.robots.txt`, MIT, retrieved 2026-12-05.
- Crawler facts link to each operator's own documentation; see `src/bots.js`.

A `robots.txt` states what a site asks of crawlers. Nothing here proves what a crawler does, and
nothing here is legal advice.

## Collection quality rule

A collection is used only if at most 20% of origins give a network error (`scripts/aggregate.mjs`
refuses it otherwise, and the workflow commits nothing). Refused collections are kept, unchanged,
in `data/raw-refused/`, with the reason in `HYPOTHESES.md`.
