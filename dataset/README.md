---
license: cc-by-4.0
language:
- en
pretty_name: AI crawler access of software brand websites (December 2026)
size_categories:
- n<1K
tags:
- robots-txt
- ai-crawlers
- generative-engine-optimization
- seo
- web-crawling
---

# AI crawler access of software brand websites (collected 2026-12-03)

Which AI answer, search and training crawlers may read the homepage of 103 software brand websites, according to each site's own public `robots.txt`.

- **Publisher:** AnswerRank team
- **Licence:** CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Attribute as "AnswerRank team, AI crawler access of software brand websites, 2026-12-03, https://ai-crawler-check.lasto.workers.dev/data".
- **Live tool, API and MCP server that produced it:** https://ai-crawler-check.lasto.workers.dev
- **Files:** `ai-crawler-access-2026-12.csv` (110 rows), `ai-crawler-access-2026-12.json` (same rows plus the crawler list). SHA-256 in `SHA256SUMS`.

## What is measured

One automated run of the tool (version 1.0.0) per domain, on 2026-12-03 (about 19:18 Europe/Paris), from Cloudflare's network. For each of 17 documented crawler tokens (OAI-SearchBot, ChatGPT-User, GPTBot, Claude-SearchBot, Claude-User, ClaudeBot, PerplexityBot, Perplexity-User, Googlebot, Google-Extended, Bingbot, Applebot, Applebot-Extended, DuckAssistBot, Amazonbot, meta-externalagent, CCBot) the file says whether the path `/` is allowed under RFC 9309 (matching group, else `*`; longest rule wins; Allow wins ties; 4xx = no rules; 5xx or network failure = all disallowed). It also records the homepage HTTP status, the number of words in the raw HTML, the number of JSON-LD blocks and whether `/llms.txt` exists.

Rows are the brands named in public buyer discussions for 25 software categories (AnswerRank's category list). 110 rows = brand × category pairs; 104 distinct domains; 103 distinct domains could be checked. `eaglesoft.net` was unreachable and its columns are empty (not counted). A brand listed in two categories appears twice (e.g. Gusto, Rippling, Wave, QuickBooks).

## Headline results (counted once per website)

- 1 of 103 websites blocks AI answer and search crawlers from its homepage (getbento.com: `User-agent: *` / `Disallow: /`, checked by hand) [mesuré].
- 4 of 103 websites block at least one crawler or opt-out token: getbento.com (all 17), rillet.com (5 training tokens), vagaro.com (6 training tokens), kajabi.com (CCBot only) [mesuré].
- 99 of 103 allow all 17 on the homepage [calcul: 103 − 4].

## Columns

`domain, brand, category, robots_status, robots_interpretation, answers_and_search_allowed (of 8), answers_and_search_total, user_triggered_allowed (of 3), training_allowed (of 6), training_total, blocks_<token> (1 = homepage blocked for that token, 0 = allowed), homepage_status, homepage_words, jsonld_blocks, llms_txt_present, checked_at (UTC)`.

## Limits (read before citing)

- Only `robots.txt` rules for `/` are evaluated. A site that blocks a section but not its homepage shows as allowed.
- Firewalls or bot management that block crawlers by IP or signature are invisible here; our own requests can be blocked where real crawlers are not (several homepages returned 403 or 429 to our tool: this does not affect the robots.txt reading).
- `Google-Extended` and `Applebot-Extended` are control tokens, not crawlers; they are listed as "training" tokens.
- This is a dated snapshot. Robots files change. Re-run any domain live at https://ai-crawler-check.lasto.workers.dev/check/<domain>.
- Measurement, not endorsement. It says nothing about whether any AI assistant names or recommends a brand.

Corrections: haynbroit@hotmail.com.
