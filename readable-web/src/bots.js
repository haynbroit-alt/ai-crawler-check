// The crawlers and tokens Readable Web reports on by name. Each one is documented by its
// operator at the URL given. "role" says what the token is for:
//   training = collecting content for model training, or an opt-out token for it
//   answers  = building an index used for AI answers and AI search
//   user     = fetching a page because a person asked an assistant about it
//   search   = classic web search index (also feeds AI features of that search engine)
// Sources were opened on 2026-12-05 (Europe/Paris) unless a note says otherwise.

export const BOTS = [
  { token: "GPTBot", operator: "OpenAI", role: "training", product: "OpenAI model training", doc: "https://developers.openai.com/api/docs/bots", checked: "2026-12-05" },
  { token: "OAI-SearchBot", operator: "OpenAI", role: "answers", product: "ChatGPT search", doc: "https://developers.openai.com/api/docs/bots", checked: "2026-12-05" },
  { token: "ChatGPT-User", operator: "OpenAI", role: "user", product: "ChatGPT, on a user's request", doc: "https://developers.openai.com/api/docs/bots", checked: "2026-12-05", note: "OpenAI states: \"Because these actions are initiated by a user, robots.txt rules may not apply.\"" },
  { token: "ClaudeBot", operator: "Anthropic", role: "training", product: "Anthropic model training", doc: "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler", checked: "2026-12-05" },
  { token: "Claude-SearchBot", operator: "Anthropic", role: "answers", product: "Claude search", doc: "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler", checked: "2026-12-05" },
  { token: "Claude-User", operator: "Anthropic", role: "user", product: "Claude, on a user's request", doc: "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler", checked: "2026-12-05" },
  { token: "PerplexityBot", operator: "Perplexity", role: "answers", product: "Perplexity search", doc: "https://docs.perplexity.ai/guides/bots", checked: "2026-12-05" },
  { token: "Perplexity-User", operator: "Perplexity", role: "user", product: "Perplexity, on a user's request", doc: "https://docs.perplexity.ai/guides/bots", checked: "2026-12-05", note: "Perplexity states: \"Since a user requested the fetch, this fetcher generally ignores robots.txt rules.\"" },
  { token: "Google-Extended", operator: "Google", role: "training", product: "Gemini training and grounding (a control token, not a crawler)", doc: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers", checked: "2026-12-03" },
  { token: "Applebot-Extended", operator: "Apple", role: "training", product: "Apple model training (a control token, not a crawler)", doc: "https://support.apple.com/en-us/119829", checked: "2026-12-03" },
  { token: "meta-externalagent", operator: "Meta", role: "training", product: "Meta AI training and products", doc: "https://developers.facebook.com/docs/sharing/webmasters/web-crawlers", checked: "2026-12-03" },
  { token: "CCBot", operator: "Common Crawl", role: "training", product: "Common Crawl open web corpus, widely used for training", doc: "https://commoncrawl.org/ccbot", checked: "2026-12-03" },
  { token: "DuckAssistBot", operator: "DuckDuckGo", role: "answers", product: "DuckDuckGo AI answers", doc: "https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot", checked: "2026-12-03" },
  { token: "Amazonbot", operator: "Amazon", role: "answers", product: "Alexa and Amazon AI answers", doc: "https://developer.amazon.com/amazonbot", checked: "2026-12-03" },
  { token: "Googlebot", operator: "Google", role: "search", product: "Google Search, including its AI features", doc: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers", checked: "2026-12-03" },
  { token: "Bingbot", operator: "Microsoft", role: "search", product: "Bing, including Copilot answers", doc: "https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0", checked: "2026-12-03" },
  { token: "Applebot", operator: "Apple", role: "search", product: "Siri and Spotlight suggestions", doc: "https://support.apple.com/en-us/119829", checked: "2026-12-03" },
];

export const ROLE_LABEL = {
  training: "AI training",
  answers: "AI answers and AI search",
  user: "Fetch on a user's request",
  search: "Classic web search",
};

export const BY_TOKEN = Object.fromEntries(BOTS.map((b) => [b.token.toLowerCase(), b]));

// The three ways a site can state an AI preference in robots.txt today, and who says they honor
// each one. Every line has a source and the date of the source.
export const SIGNALS = [
  {
    id: "per-crawler",
    name: "Per-crawler rules",
    example: "User-agent: GPTBot\nDisallow: /",
    what: "A robots.txt group that names one company's crawler or opt-out token.",
    honored_by: [
      { who: "Each operator, for its own tokens", status: "documented by each operator", source: "see the documentation link of each crawler" },
    ],
    limit: "One group per company. A company you did not list is not covered.",
  },
  {
    id: "usage-token",
    name: "Shared training signal (policy token)",
    example: "User-agent: __usage_ai-training\nDisallow: /",
    what: "One robots.txt group that says \"no AI training\" to every provider that reads it. Defined in the IETF Internet-Draft draft-kelley-aipref-training-preference-signal-01 (16 November 2026), an individual draft that is not yet an IETF standard.",
    spec: "https://datatracker.ietf.org/doc/draft-kelley-aipref-training-preference-signal/",
    honored_by: [
      { who: "Anthropic", status: "recognized since 30 October 2026", source: "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler", source_date: "2026-11-04" },
      { who: "OpenAI", status: "announced on 30 October 2026, to be implemented \"in the coming months\"", source: "https://openai.com/index/helping-websites-express-ai-training-preferences/", source_date: "2026-10-30" },
      { who: "Google", status: "announced in October 2026, support planned for early 2027", source: "https://developers.google.com/search/blog/2026/10/ai-training-control", source_date: "2026-10", note: "The date \"early 2027\" is reported by Search Engine Roundtable (30 October 2026) from Google's crawler documentation." },
      { who: "Microsoft Bing", status: "announced in October 2026; the announcement page did not load when we checked on 5 December 2026", source: "https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/", source_date: "2026-10" },
    ],
    limit: "A \"*\" group does not apply to this token: a site must name it. It expresses a preference; it does not stop a crawler from fetching pages.",
  },
  {
    id: "content-signal",
    name: "Content-Signal line",
    example: "User-agent: *\nContent-Signal: ai-train=no, ai-input=yes",
    what: "A line inside a robots.txt group with yes or no for search, ai-input and ai-train. Published by Cloudflare as the Content Signals Policy on 24 September 2025.",
    spec: "https://blog.cloudflare.com/content-signals-policy/",
    honored_by: [
      { who: "No AI provider commitment found", status: "we found no AI provider stating that it honors this line as of 5 December 2026", source: "our own search of the operators' documentation listed on this page" },
    ],
    limit: "It states a reservation of rights in text. Whether a given crawler acts on it is not documented by the crawler operators we list.",
  },
  {
    id: "content-usage",
    name: "Content-Usage rule",
    example: "User-agent: *\nContent-Usage: train-ai=n",
    what: "The rule of the IETF AI Preferences working group drafts (draft-ietf-aipref-attach-05, 19 August 2026, with the vocabulary of draft-ietf-aipref-vocab-08: train-ai, ai-use, search). Working drafts, not yet a standard.",
    spec: "https://datatracker.ietf.org/doc/draft-ietf-aipref-attach/",
    honored_by: [
      { who: "No AI provider commitment found", status: "we found no AI provider stating that it honors this rule as of 5 December 2026", source: "our own search of the operators' documentation listed on this page" },
    ],
    limit: "The drafts are still changing. Lines written today may need to be updated when the standard is final.",
  },
];

export const TRAINING_TOKENS = BOTS.filter((b) => b.role === "training").map((b) => b.token);
export const ANSWER_TOKENS = BOTS.filter((b) => b.role === "answers" && b.token !== "Amazonbot").map((b) => b.token);
export const USER_TOKENS = BOTS.filter((b) => b.role === "user").map((b) => b.token);
