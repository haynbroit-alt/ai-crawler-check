// Turns a robots.txt text into a plain answer: what each AI crawler is told, and which AI
// preference signals the file declares. Pure function, used by the page, the API and MCP.
import { parseRobots, verdictFor, summarize, USAGE_TOKEN_TRAINING } from "./robots.js";
import { BOTS, ROLE_LABEL } from "./bots.js";

const ROLES = ["training", "answers", "user", "search"];

export function cleanPath(p) {
  let s = typeof p === "string" && p.trim() ? p.trim().slice(0, 500) : "/";
  if (!s.startsWith("/")) s = "/" + s;
  return s;
}

export function explainRobots(text, { path = "/" } = {}) {
  const p = cleanPath(path);
  const body = typeof text === "string" ? text.slice(0, 512 * 1024) : "";
  const parsed = parseRobots(body);
  const sum = summarize(body);
  const crawlers = BOTS.map((b) => {
    const v = verdictFor(parsed, b.token, p);
    return {
      token: b.token, operator: b.operator, role: b.role, role_label: ROLE_LABEL[b.role],
      allowed: v.allowed,
      decided_by: v.matched_group === null ? "no rule applies (allowed by default)" : v.matched_group === "*" ? "the group for all crawlers (*)" : `a group naming ${b.token}`,
      rule: v.rule,
      ...(b.note ? { note: b.note } : {}),
    };
  });
  const by_role = {};
  for (const r of ROLES) {
    const list = crawlers.filter((c) => c.role === r);
    const blocked = list.filter((c) => !c.allowed).length;
    by_role[r] = { label: ROLE_LABEL[r], crawlers: list.length, blocked, state: blocked === 0 ? "open" : blocked === list.length ? "closed" : "mixed" };
  }
  const signals = {
    usage_token_ai_training: sum.usage_ai_training === "n" ? "declared: no AI training" : sum.usage_ai_training === "y" ? "declared: AI training allowed" : "not declared",
    content_signal: sum.content_signal && Object.keys(sum.content_signal).length ? sum.content_signal : sum.content_signal ? "present, but no valid value for all crawlers (*)" : "not declared",
    content_usage: sum.content_usage && Object.keys(sum.content_usage).length ? sum.content_usage : sum.content_usage ? "present, but no valid value for the whole site" : "not declared",
  };
  const lines = [];
  const say = (r, open, closed, mixed) => lines.push(by_role[r].state === "open" ? open : by_role[r].state === "closed" ? closed : mixed);
  say("training", "AI training crawlers we track may read this path.", "AI training crawlers we track are told not to read this path.",
    `Some AI training crawlers are blocked and some are not (${by_role.training.blocked} of ${by_role.training.crawlers} blocked).`);
  say("answers", "AI answer and AI search crawlers may read this path.", "AI answer and AI search crawlers are told not to read this path.",
    `Some AI answer and AI search crawlers are blocked and some are not (${by_role.answers.blocked} of ${by_role.answers.crawlers} blocked).`);
  say("user", "Assistants fetching this path for a person are not blocked.", "Assistants fetching this path for a person are told not to (two operators say this rule may not be followed for user requests).",
    `Some user-requested fetchers are blocked (${by_role.user.blocked} of ${by_role.user.crawlers}).`);
  if (sum.usage_ai_training === "n") lines.push(`The file declares the shared "no AI training" signal (${USAGE_TOKEN_TRAINING}).`);
  else if (by_role.training.state !== "open") lines.push(`The file does not declare the shared "no AI training" signal (${USAGE_TOKEN_TRAINING}), so a training crawler that is not named here is not told anything.`);
  return {
    path: p,
    summary: lines,
    by_role,
    crawlers,
    signals,
    file: { bytes: body.length, groups: sum.groups, named_crawlers: sum.named_tokens, sitemap_lines: sum.sitemaps, closed_to_all_crawlers: sum.star_blocks_home },
  };
}
