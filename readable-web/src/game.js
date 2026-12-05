// "Open or closed?": eight questions a day, the same for everyone, drawn from the Atlas readings
// of well-known sites. Deterministic: the day (UTC) is the seed.
import { BY_TOKEN } from "./bots.js";

const ASK = ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "OAI-SearchBot", "PerplexityBot", "ChatGPT-User"];
const WHY = {
  training: "collects pages to train AI models",
  answers: "builds the index an AI search engine answers from",
  user: "opens a page when a person asks an assistant about it",
};

function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function dailyGame(items, day, rounds = 8) {
  const rand = rng(seedFrom("readable-web:" + day));
  const sites = shuffle(items, rand);
  const picked = [];
  const used = new Set();
  const take = (wantOpen, howMany) => {
    for (const s of sites) {
      if (picked.length >= rounds || howMany <= 0) break;
      if (used.has(s.h)) continue;
      const tokens = shuffle(ASK, rand).filter((t) => (wantOpen ? s.b[t] === "allowed" : s.b[t] === "blocked"));
      if (!tokens.length) continue;
      const t = tokens[0];
      const bot = BY_TOKEN[t.toLowerCase()];
      used.add(s.h);
      howMany--;
      const closedAll = s.all === 1;
      const e = wantOpen
        ? (s.n > 0 ? `It closes out ${s.n} crawler${s.n === 1 ? "" : "s"} by name, but not this one.` : "Its robots.txt closes out no crawler by name.")
        : (closedAll ? "Its robots.txt closes the home page to every crawler that is not named." : `It closes out ${s.n} crawler${s.n === 1 ? "" : "s"} by name.`);
      picked.push({ h: s.h, o: s.o, t, w: `${bot.operator}: ${WHY[bot.role] || bot.product}.`, a: wantOpen, e });
    }
  };
  const half = Math.floor(rounds / 2);
  take(false, half);
  take(true, rounds - picked.length);
  take(false, rounds - picked.length);
  return { day, q: shuffle(picked, rand) };
}
