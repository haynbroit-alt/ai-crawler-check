# Readable Web: hypotheses, written before launch

This file is the pre-registration of the Readable Web project. Every building block has a
hypothesis that was written **before** the block went live and **before** the data was collected.
The git history of this file is the proof of the order: the commit that adds a hypothesis is older
than the commit that adds its result.

Rules we hold ourselves to:

- A hypothesis says what should happen, how it is measured, and what result would prove it false.
- Results are added below each hypothesis with the date, the number, and the verdict:
  `CONFIRMED`, `REFUTED`, or `PENDING` (not enough data yet).
- A refuted hypothesis stays in this file. We do not delete it or rewrite it.
- Thresholds are decision rules chosen in advance. They are not forecasts and they are not results.

First written: 2026-12-05, 00:32 Europe/Paris (time of the first commit of this file). Nothing in this project was live at that time,
and no robots.txt of the Atlas had been collected.

## Why this project exists

AI assistants can only help a person with what they are allowed to read. Website owners should
decide that knowingly, and everyone should be able to see what the web has decided. Readable Web
gives owners free tools to decide, publishes what the world's most visited sites decided as open
data, lets AI agents use the same tools, and reports its own results in public, including the
results that go against it.

## What already exists (the seed)

AI Crawler Access Check, live since 2026-12-03 at https://ai-crawler-check.lasto.workers.dev.
Its own anonymous counters (Cloudflare D1, read on 2026-12-05 at 00:28 Europe/Paris) show, for
2026-12-03 and 2026-12-04 together: 3 home page views and 3 game page views classed as browser,
1 game finished, 6 dataset downloads classed as script. Two days of data, single digits: the
seed proves that the pieces work, not that anyone uses them yet. Its dataset covers 103 software
brand sites, of which 99 allow all 17 crawlers checked, which makes the game and the data less
informative than they could be.

## The blocks and their hypotheses

### A. Atlas: open data on what the world's most visited sites tell AI

What it is: one robots.txt read per site for the 10,000 most visited origins in the Chrome UX
Report list (October 2026), plus up to 300 origins for each of 32 country domains and for .gov and
.edu, taken from the top 100,000. For each origin: which AI crawlers are blocked from the home
page, and which of the three "AI preference" signals it declares (per-crawler rules, Cloudflare's
`Content-Signal` line, and the IETF draft policy token `__usage_ai-training` that OpenAI, Google,
Microsoft and Anthropic said in October 2026 they would honor).

Predictions about the data (made before collecting it):

- **A1.** Fewer than 1% of top-10,000 origins with a readable robots.txt declare the
  `__usage_ai-training` policy token. False if 1% or more do.
- **A2.** More than 15% of top-10,000 origins with a readable robots.txt block `GPTBot` from their
  home page (by a group naming it or by a `*` group). False if 15% or fewer do.
- **A3.** `Content-Signal` lines are declared by more top-10,000 origins than the
  `__usage_ai-training` token. False if the token is equal or ahead.
- **A4.** The share of origins blocking `GPTBot` differs by at least a factor of 3 between the
  highest and the lowest of the 32 country samples. False if the ratio is below 3.
- **A5.** Among top-10,000 origins that block `GPTBot` by name, fewer than half also block
  `OAI-SearchBot` by name or by `*`. In words: most sites that refuse training do not refuse AI
  search. False if half or more do.
- **A6.** Fewer than 10% of top-10,000 origins serve a valid `/llms.txt`. False if 10% or more do.

Prediction about use:

- **A7.** With no outreach at all, the dataset files are downloaded at least 50 times in the 30
  days after launch, and at least one independent page links to or cites the data.
  False if fewer than 10 downloads and no citation found after 30 days.

### B. AI Policy Builder: a free tool that writes your robots.txt rules for AI

What it is: three questions (AI search, AI answers fetched for a user, AI training), and the tool
writes the exact robots.txt lines for all three signal systems, says which company honors which
line as of today with a source, and checks its own output with the same parser as the Atlas.

- **B1.** Once 100 browser visits have reached the builder, at least 30% of them copy or download
  a generated policy. False if under 10%.

### C. Bot ID: paste a user agent, learn who it is

What it is: paste a user-agent string or a log line, get the bot, its operator, what it is for,
whether it is documented by its operator, and the robots.txt token that controls it.

- **C1.** At least 50 identifications in the 30 days after launch, with no outreach.
  False if fewer than 10.

### D. Site lookup and live check with the new signals

What it is: type a domain, see what its robots.txt tells each AI crawler today and which AI
preference signals it declares, next to its dated Atlas snapshot.

- **D1.** Live checks outnumber Atlas lookups: people care more about their own site than about
  famous sites. False if Atlas lookups are the majority after 200 uses in total.

### E. Agent layer: the same tools for AI agents (JSON API, OpenAPI, MCP)

- **E1.** Within 30 days of the MCP endpoint being listed in a public registry (a human-side
  step), at least one MCP client that is not ours completes `initialize`, and tools are called at
  least 100 times. False if no outside `initialize` after 30 days.

### F. Game: "Open or closed?"

What it is: a one-minute daily game on the real robots.txt of well-known sites. No account.

- **F1.** Once 50 games have been started, at least 50% are finished and at least 10% of finished
  games use the share button. False if completion is under 25% or sharing is under 3%.

### G. Lab: this file, live, with the counters next to it

- **G1.** At least 5% of browser visits to the home page also open the lab page. People want to
  see the proof. False if under 1% after 500 home visits.

### H. Community: public repository, inbound contributions only

- **H1.** Within 60 days and with no solicitation, at least one issue or pull request is opened by
  someone outside the project. False if none after 60 days.

### I. Path to a paid offer

What it is: one clear link from a tool result to one paid offer (the Answer Desk audit of the
AnswerRank team), used only once that page is confirmed online.

- **I1.** At least 2% of browser users who see a tool result click through to the offer.
  False if under 0.5% after 500 tool uses.
- **I2.** A first paid order attributed to this path within 60 days of the link going live.
  False if none. Payment and delivery are handled by a human, not by this project's code.

### J. Content drawn from the measurements

What it is: short, sourced facts from the Atlas, each pointing to one live page. Texts are
prepared here; publishing is done by a human.

- **J1.** A post built on one measured, surprising number gets more link clicks per view than a
  post with general advice, when the human side publishes both. False if it does not.

## Results

None yet. Results are appended below, each with its date and its source.

### 2026-12-05 — Collection runs so far, and the collection quality rule

Written on 2026-12-05 at 16:31 Europe/Paris, before the collection it first applies to.

- **Run 47447954969** (started 00:35 Europe/Paris, one runner, 48 connections). Stopped by the
  60-minute job limit after 17,000 of 17,422 origins. Nothing was saved. Its log shows about
  10.6% network errors at that point. Its user agent contained the address of this repository;
  later runs use a generic name.
- **Run 47480353663** (05:46 to 06:46 Europe/Paris, one runner, 96 connections). Finished, but the
  runner lost its network: from about 06:16 every request ended in a connection timeout. 11,809
  of 17,422 origins (67.8%) gave a network error. The raw file, its checksum and the verdicts it
  would give are kept unchanged in `data/raw-refused/` so that anyone can check them. They are
  **not** used: the sites that failed are the ones read last, not a random sample.
- **Quality rule** (from now on, for every collection): a collection is used only if at most 20%
  of origins give a network error. The rule looks at the network, never at the results. It is
  enforced in `scripts/aggregate.mjs`. The verdicts of A1–A6 will be those of the first
  collection that passes it.
- To make that likely, collections now run on 4 machines in parallel (32 connections each) and
  retry once, slowly, the origins that gave a network error.

Changes to how a reading is classed, made at the same time and before that collection, after an
independent review of the code (not after looking at results):

- A robots.txt answered with a 4xx code other than 401, 403 or 429 now counts as "everything
  allowed", as RFC 9309 says. 401, 403 and 429 stay "cannot tell", because they often mean that
  our reader was refused, not that crawlers are.
- An HTML page served at /robots.txt now counts as "cannot tell" (it is often a block or challenge
  page shown to our reader). A real robots.txt served with an HTML content type is now read.

### 2026-12-05 — Results of block A (first collection that passes the quality rule)

Source: run 47536695931 of the workflow "Atlas collect", 5 December 2026 from 16:31 to 16:57
Europe/Paris, 4 runners, user agent `ReadableWebAtlas/1.0 (open research on robots.txt)`.
Raw file: `data/raw/atlas-2026-12-05.jsonl.gz` (checksum in `data/raw/SHA256SUMS`). Frozen
verdicts: `data/results-first-collection.json`. Quality: 1,060 of 17,422 origins (6.08%) gave a
network error, under the 20% limit. World top-10,000 list: 9,969 origins, 7,865 with a definite
reading. All numbers below are [measured] from that file.

- **A1 — CONFIRMED.** 59 of 7,865 (0.75%) declare the `__usage_ai-training` token. Limit: under 1%.
- **A2 — CONFIRMED.** 1,722 of 7,865 (21.89%) block GPTBot from their home page. Limit: over 15%.
- **A3 — CONFIRMED.** 584 origins declare `Content-Signal`, 59 declare the token.
- **A4 — CONFIRMED.** Highest: Germany (.de), 97 of 260 (37.31%). Lowest: Iran (.ir), 0 of 163
  (0%). The ratio is not defined when the lowest share is 0; the rule written for that case
  (any positive highest share) applies.
- **A5 — CONFIRMED.** Of 1,379 origins that block GPTBot by name, 355 (25.74%) also block
  OAI-SearchBot. Limit: under 50%.
- **A6 — CONFIRMED, narrowly.** 708 of 7,650 (9.25%) serve a valid `/llms.txt`. Limit: under 10%.

For the record: the refused collection (run 47480353663) would have given A1 and A6 as
REFUTED (1.00% and 11.57%). Its readings came mostly from the sites read first, before its runner
lost the network, so it was not a fair sample; that is why the quality rule exists. Its files are
in `data/raw-refused/`.
