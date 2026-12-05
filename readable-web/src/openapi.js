// OpenAPI 3.1 description of the JSON API, and the small text files for agents.
import { TOOLS } from "./service.js";

const yn = { type: "string", enum: ["yes", "no"] };
const ok = (description) => ({ "200": { description, content: { "application/json": { schema: { type: "object" } } } }, "400": { description: "Invalid input", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } } });
const q = (name, description, required = false, schema = { type: "string" }) => ({ name, in: "query", required, description, schema });

export function openapi(origin, stats) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Readable Web API",
      version: "1.0.0",
      summary: "What websites tell AI crawlers: live checks, an AI policy builder, bot identification and the Atlas open data.",
      description: `No key and no account. Please stay under one request per second. Atlas numbers are measured on the collection of ${stats.collected_paris}; data license ${stats.license}. Answers describe what a robots.txt asks of crawlers, not what crawlers do.`,
      license: { name: "MIT (code), CC BY-SA 4.0 (Atlas data)", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
    },
    servers: [{ url: origin }],
    paths: {
      "/api/check": { get: { operationId: "checkSite", summary: "Live reading of a site's robots.txt for AI crawlers", parameters: [q("site", "Domain name, for example wikipedia.org", true), q("path", "Path to evaluate. Default: /")], responses: ok("The reading, crawler by crawler") } },
      "/api/site": { get: { operationId: "getAtlasSite", summary: "Dated Atlas snapshot of one of the most visited sites", parameters: [q("host", "Domain name, for example nytimes.com", true)], responses: { ...ok("The Atlas row"), "404": { description: "Site not in the Atlas", content: { "application/json": { schema: { type: "object" } } } } } } },
      "/api/policy": {
        get: { operationId: "buildAiPolicy", summary: "robots.txt lines for an AI policy", parameters: [q("training", "Allow AI training. Default: no", false, yn), q("answers", "Allow AI answers and AI search. Default: yes", false, yn), q("user", "Allow fetch on a user's request. Default: yes", false, yn)], responses: ok("The robots.txt text and its self-check") },
        post: { operationId: "buildAiPolicyMerge", summary: "Same, merged with an existing robots.txt", requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { training: yn, answers: yn, user: yn, existing: { type: "string", description: "Current robots.txt. Its lines are kept." } } } } } }, responses: ok("The merged robots.txt text and its self-check") },
      },
      "/api/explain": { post: { operationId: "explainRobotsTxt", summary: "Explain a robots.txt text for AI crawlers", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["robots_txt"], properties: { robots_txt: { type: "string" }, path: { type: "string", default: "/" } } } } } }, responses: ok("The explanation") } },
      "/api/bot": { get: { operationId: "identifyBot", summary: "Identify a bot from a user agent or a log line", parameters: [q("ua", "User-agent string or log line", true)], responses: ok("The identification") } },
      "/api/bots": { get: { operationId: "listBots", summary: "Crawlers and AI preference signals, with sources", responses: ok("The lists") } },
      "/api/atlas": { get: { operationId: "getAtlasStats", summary: "Atlas statistics", parameters: [q("set", "Sample key, for example cc-fr. Default: top10k")], responses: ok("Statistics") } },
      "/api/lab": { get: { operationId: "getLab", summary: "Pre-registered hypotheses, measures and verdicts", responses: ok("The report") } },
    },
    components: { schemas: { Error: { type: "object", properties: { error: { type: "string" }, message: { type: "string" } } } } },
    "x-mcp": { endpoint: origin + "/mcp", transport: "streamable-http", tools: TOOLS.map((t) => t.name) },
  };
}

export const llmsTxt = (origin, stats) => `# Readable Web

> Free tools and open data on what websites tell AI crawlers in robots.txt. Every number is measured and dated; every prediction was written before launch and is reported with its verdict.

Atlas collection: ${stats.collected_paris}. Sites read: ${stats.origins}. Data license: ${stats.license}.
A robots.txt states what a site asks of crawlers. It does not prove what a crawler does.

## Tools
- [Check a site](${origin}/check): live reading of a site's robots.txt for AI crawlers
- [AI Policy Builder](${origin}/policy): robots.txt lines for AI training, AI search and assistants
- [Bot ID](${origin}/bot): identify a crawler from a user agent
- [Open or closed?](${origin}/play): daily game on the rules of famous sites

## Data
- [Atlas](${origin}/atlas): statistics by sample and by country domain
- [CSV file](${origin}${stats.files.csv})
- [Columns and method of the CSV file (JSON)](${origin}${stats.files.about})
- [Crawlers and signals, with sources](${origin}/bots)
- [Method, limits and privacy](${origin}/about)
- [Hypotheses and results](${origin}/lab)

## For agents
- [OpenAPI description](${origin}/openapi.json)
- MCP server (Streamable HTTP, no authentication): ${origin}/mcp
- [API documentation](${origin}/api)
`;

// RFC 9727 api-catalog: a linkset pointing to the API description and documentation.
export const apiCatalog = (origin) => ({
  linkset: [{
    anchor: origin + "/api",
    "service-desc": [{ href: origin + "/openapi.json", type: "application/json" }],
    "service-doc": [{ href: origin + "/api", type: "text/html" }],
    "service-meta": [{ href: origin + "/llms.txt", type: "text/plain" }],
  }],
});
