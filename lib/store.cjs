// Tiny JSON store (Railway volume at DATA_DIR). On-chain state stays the source of truth.
const fs = require("fs");
const path = require("path");
const HIDDEN = new Set((() => { try { return require("./hidden-markets.json").pdas || []; } catch { return []; } })());
const DIR = process.env.DATA_DIR || path.join(process.cwd(), ".data-local");
const FILE = path.join(DIR, "callout.json");
let cache;
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { cache = {}; }
  cache.markets ||= {}; cache.bets ||= []; cache.funded ||= {}; cache.replies ||= []; cache.meta ||= {};
  return cache;
}
function save() {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 1));
  fs.renameSync(tmp, FILE);
}
const db = {
  all() { return load(); },
  markets() { return Object.values(load().markets).sort((a, b) => b.createdAt - a.createdAt); },
  hidden(pda) { return HIDDEN.has(pda); },
  listed() { return this.markets().filter((m) => !HIDDEN.has(m.pda)); },
  market(pda) { return load().markets[pda] || null; },
  byTweet(id) { return Object.values(load().markets).filter((m) => m.tweetId === id); },
  putMarket(m) { load().markets[m.pda] = m; save(); return m; },
  patchMarket(pda, patch) { const s = load(); s.markets[pda] = { ...s.markets[pda], ...patch }; save(); return s.markets[pda]; },
  addBet(b) { load().bets.push(b); save(); },
  bets(pda) { return load().bets.filter((b) => !pda || b.market === pda); },
  funded(key) { return load().funded[key]; },
  setFunded(key, v) { load().funded[key] = v; save(); },
  meta(k, v) { const s = load(); if (v === undefined) return s.meta[k]; s.meta[k] = v; save(); },
  addReply(r) { load().replies.push(r); save(); },
};
module.exports = db;
