// AI Policy Builder: turns three yes/no choices into robots.txt lines, merges them with an
// existing robots.txt without rewriting the owner's lines, and checks the result with the same
// parser the Atlas uses.
import { parseRobots, verdictFor, summarize, splitLine, USAGE_TOKEN_TRAINING } from "./robots.js";
import { TRAINING_TOKENS, ANSWER_TOKENS, USER_TOKENS, BY_TOKEN } from "./bots.js";

export const BEGIN = "# >>> AI policy written with Readable Web";
export const END = "# <<< end of AI policy";

const bool = (v, dflt) => {
  if (v === undefined || v === null || v === "") return dflt;
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  const s = String(v).trim().toLowerCase();
  if (["yes", "y", "1", "true", "on", "allow"].includes(s)) return true;
  if (["no", "n", "0", "false", "off", "block"].includes(s)) return false;
  return dflt;
};

export function normalizeChoices(input = {}) {
  return {
    training: bool(input.training, false),
    answers: bool(input.answers, true),
    user: bool(input.user, true),
  };
}

function stripOwnBlock(text) {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r\n|\r|\n/);
  const out = [];
  let skipping = false;
  for (const l of lines) {
    if (l.trim().startsWith(BEGIN)) { skipping = true; continue; }
    if (skipping) { if (l.trim().startsWith(END)) skipping = false; continue; }
    out.push(l);
  }
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  return out.join("\n");
}

function group(tokens, comment) {
  return [comment, ...tokens.map((t) => `User-agent: ${t}`), "Disallow: /", ""];
}

// The block we write. We only ever add "Disallow: /" groups for named tokens and preference
// lines for "*". We never write an Allow line: an Allow could silently override a rule the owner
// already has.
export function policyBlock(choices, date) {
  const c = normalizeChoices(choices);
  const L = [];
  L.push(`${BEGIN} on ${date}`);
  L.push(`# AI training: ${c.training ? "yes" : "no"} | AI answers and AI search: ${c.answers ? "yes" : "no"} | fetch on a user's request: ${c.user ? "yes" : "no"}`);
  L.push("");
  if (!c.training) {
    L.push(...group([USAGE_TOKEN_TRAINING], "# Shared \"no AI training\" signal (IETF draft-kelley-aipref-training-preference-signal)"));
    L.push(...group(TRAINING_TOKENS, "# Training crawlers and opt-out tokens, one by one"));
  }
  if (!c.answers) L.push(...group(ANSWER_TOKENS, "# Crawlers that build AI answer and AI search indexes"));
  if (!c.user) L.push(...group(USER_TOKENS, "# Fetchers that load a page when a person asks an assistant about it"));
  const cs = [`ai-train=${c.training ? "yes" : "no"}`, `ai-input=${c.answers ? "yes" : "no"}`];
  const cu = [`train-ai=${c.training ? "y" : "n"}`, `ai-use=${c.answers ? "y" : "n"}`];
  L.push("# The same choice as preference lines, for crawlers that read them");
  L.push("User-agent: *");
  L.push(`Content-Signal: ${cs.join(", ")}`);
  L.push(`Content-Usage: ${cu.join(", ")}`);
  // An empty Disallow blocks nothing. It closes the group, so that a parser that skips the two
  // lines above cannot attach "*" to a group written after this block.
  L.push("Disallow:");
  L.push("");
  L.push(END);
  return L.join("\n") + "\n";
}

function expectations(c) {
  const exp = [];
  for (const t of TRAINING_TOKENS) exp.push({ token: t, want_allowed: c.training, controlled: !c.training });
  for (const t of ANSWER_TOKENS) exp.push({ token: t, want_allowed: c.answers, controlled: !c.answers });
  for (const t of USER_TOKENS) exp.push({ token: t, want_allowed: c.user, controlled: !c.user });
  return exp;
}

// Finds the owner's own lines that fight the chosen policy, so we can point at them.
function conflictingLines(existing, token, wantAllowed) {
  const t = token.toLowerCase();
  const named = parseRobots(existing).groups.some((g) => g.agents.includes(t));
  const hits = [];
  let agents = [];
  let inRun = false;
  existing.split("\n").forEach((raw, i) => {
    const kv = splitLine(raw);
    if (!kv) return;
    const [key, val] = kv;
    if (key === "user-agent") { if (!inRun) agents = []; agents.push(val.toLowerCase()); inRun = true; return; }
    if (key !== "allow" && key !== "disallow") return;
    inRun = false;
    const applies = named ? agents.includes(t) : agents.includes("*");
    if (!applies) return;
    const whole = val === "/" || val === "/*" || val === "*";
    if (!wantAllowed && key === "allow" && whole) hits.push({ line: i + 1, text: raw.trim() });
    if (wantAllowed && key === "disallow" && whole) hits.push({ line: i + 1, text: raw.trim() });
  });
  return hits;
}

export function buildPolicy(input = {}, { date = new Date().toISOString().slice(0, 10) } = {}) {
  const choices = normalizeChoices(input);
  const hadExisting = typeof input.existing === "string" && input.existing.trim() !== "";
  const existing = hadExisting ? stripOwnBlock(input.existing.slice(0, 200000)) : "";
  const block = policyBlock(choices, date);
  // If the owner's file ends inside a group that has no Allow or Disallow line yet, our first
  // User-agent line would join that group. An empty "Disallow:" closes it without changing its meaning.
  let closer = "";
  if (existing) {
    const tail = existing.split(/\r\n|\r|\n/).map(splitLine).filter(Boolean);
    let open = false;
    for (const [k] of tail) { if (k === "user-agent") open = true; else if (k === "allow" || k === "disallow") open = false; }
    if (open) closer = "\nDisallow:";
  }
  const robots_txt = (existing ? existing + closer + "\n\n" : "") + block;

  const parsed = parseRobots(robots_txt);
  const checks = expectations(choices).map((e) => {
    const v = verdictFor(parsed, e.token, "/");
    const ok = v.allowed === e.want_allowed;
    const bot = BY_TOKEN[e.token.toLowerCase()];
    const row = { token: e.token, operator: bot?.operator, role: bot?.role, wanted: e.want_allowed ? "allowed" : "blocked", result: v.allowed ? "allowed" : "blocked", ok, decided_by: v.matched_group ? `group "${v.matched_group}"` : "no rule", rule: v.rule };
    if (!ok) row.fix = conflictingLines(existing, e.token, e.want_allowed);
    if (bot?.note) row.note = bot.note;
    return row;
  });
  const sum = summarize(robots_txt);
  const wantUsage = choices.training ? null : "n";
  const signal_checks = [
    { signal: USAGE_TOKEN_TRAINING, wanted: wantUsage === "n" ? "no AI training" : "not stated, or allowed", result: sum.usage_ai_training === "n" ? "no AI training" : sum.usage_ai_training === "y" ? "AI training allowed" : "not stated", ok: choices.training ? sum.usage_ai_training !== "n" : sum.usage_ai_training === "n" },
    { signal: "Content-Signal ai-train", wanted: choices.training ? "yes" : "no", result: sum.content_signal?.["ai-train"] ?? "not stated", ok: sum.content_signal?.["ai-train"] === (choices.training ? "yes" : "no") },
    { signal: "Content-Signal ai-input", wanted: choices.answers ? "yes" : "no", result: sum.content_signal?.["ai-input"] ?? "not stated", ok: sum.content_signal?.["ai-input"] === (choices.answers ? "yes" : "no") },
    { signal: "Content-Usage train-ai", wanted: choices.training ? "y" : "n", result: sum.content_usage?.["train-ai"] ?? "not stated", ok: sum.content_usage?.["train-ai"] === (choices.training ? "y" : "n") },
  ];

  // Guard: our block must not change what any crawler we do not manage is told about "/".
  let untouched = true;
  if (existing) {
    const before = parseRobots(existing);
    const named = [...new Set(before.groups.flatMap((g) => g.agents))].filter((a) => a !== "*").slice(0, 200);
    const ours = new Set(expectations(choices).map((e) => e.token.toLowerCase()));
    for (const probe of ["googlebot", "bingbot", "some-other-bot", ...named.filter((a) => !ours.has(a))]) {
      for (const path of ["/", "/a/b"]) if (verdictFor(before, probe, path).allowed !== verdictFor(parsed, probe, path).allowed) untouched = false;
    }
  }
  const warnings = [];
  const bad = checks.filter((c) => !c.ok);
  for (const b of bad) {
    warnings.push(b.fix && b.fix.length
      ? `${b.token} is still ${b.result} because of your own line ${b.fix.map((f) => `${f.line} ("${f.text}")`).join(", ")}. Remove or change that line.`
      : `${b.token} is ${b.result} although you chose ${b.wanted}. A rule elsewhere in your file decides it (${b.decided_by}${b.rule ? `, ${b.rule}` : ""}).`);
  }
  if (existing) {
    const old = summarize(existing);
    const pairs = [["content_signal", "ai-train", choices.training ? "yes" : "no", "Content-Signal"], ["content_signal", "ai-input", choices.answers ? "yes" : "no", "Content-Signal"], ["content_usage", "train-ai", choices.training ? "y" : "n", "Content-Usage"], ["content_usage", "ai-use", choices.answers ? "y" : "n", "Content-Usage"]];
    for (const [field, key, want, label] of pairs) {
      const had = old[field]?.[key];
      if (had && had !== want) warnings.push(`Your file already has a ${label} line with ${key}=${had}. It contradicts the new line (${key}=${want}). Remove the older line so that only one statement remains.`);
    }
  }
  for (const s of signal_checks) if (!s.ok) warnings.push(`${s.signal}: your file already states something different (${s.result}). Remove the older line so that only one statement remains.`);
  if (!untouched) warnings.push("Internal check failed: the added block changed what other crawlers are told. Do not use this output and please report it.");
  if (!choices.user) warnings.push("User-requested fetchers: OpenAI says robots.txt rules \"may not apply\" to ChatGPT-User, and Perplexity says Perplexity-User \"generally ignores robots.txt rules\". The lines state your choice; they may not be followed.");

  return {
    choices: { ai_training: choices.training, ai_answers_and_search: choices.answers, user_requested_fetch: choices.user },
    robots_txt,
    added_block: block,
    merged_with_existing_file: Boolean(existing),
    self_check: { all_ok: bad.length === 0 && signal_checks.every((s) => s.ok) && untouched, crawlers: checks, signals: signal_checks, other_crawlers_untouched: untouched },
    warnings,
    not_changed: "Classic search crawlers (Googlebot, Bingbot, Applebot) and every rule you already had are left exactly as they are.",
    how_to_use: "Put the text in the file named robots.txt at the root of your site (https://your-domain/robots.txt). Crawlers can take up to 24 hours to read the new version.",
    generated_on: date,
  };
}
