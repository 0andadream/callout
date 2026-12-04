// Turn a CT price call ("$SOL 100 by friday") into a Pyth-settleable YES/NO claim.
const { FEEDS } = require("./pyth.cjs");

const ALIASES = {
  bitcoin: "BTC", btc: "BTC", xbt: "BTC", ethereum: "ETH", eth: "ETH", ether: "ETH", solana: "SOL", sol: "SOL",
  jupiter: "JUP", jup: "JUP", jito: "JTO", jto: "JTO", pyth: "PYTH", bnb: "BNB", xrp: "XRP", doge: "DOGE", dogecoin: "DOGE",
  hype: "HYPE", hyperliquid: "HYPE", sui: "SUI", bonk: "BONK", wif: "WIF", pepe: "PEPE", avax: "AVAX", link: "LINK",
  trump: "TRUMP", zec: "ZEC", zcash: "ZEC", tao: "TAO", aave: "AAVE", ray: "RAY", raydium: "RAY", popcat: "POPCAT",
  fartcoin: "FARTCOIN", near: "NEAR", pump: "PUMP", pengu: "PENGU", op: "OP", arb: "ARB",
};
const UP = /\b(above|over|flip(?:s|ping)?|break(?:s|ing)?|hit(?:s|ting)?|reach(?:es)?|tap(?:s)?|send(?:s|ing)?\s+to|moon(?:s)?\s+to|pump(?:s)?\s+to|reclaim(?:s)?|clear(?:s)?|>|≥|higher\s+than|at\s+least)\b|>/i;
const DOWN = /\b(below|under|dump(?:s)?\s+to|drop(?:s)?\s+to|fall(?:s)?\s+to|lose(?:s)?|crash(?:es)?\s+to|nuke(?:s)?\s+to|retrace(?:s)?\s+to|back\s+to|sub|lower\s+than|<|≤)\b|</i;
// Chart-speak around the level: "turn $55k into resistance" is a bearish call, "hold $60k as support" a bullish one.
const BEAR = /\b(resistance|reject(?:s|ed|ion)?|bearish|short(?:s|ing)?|breakdown)\b/i;
const BULL = /\b(support|bullish|long(?:s|ing)?|breakout)\b/i;
const around = (t, i) => t.slice(Math.max(0, i - 30), i + 60);
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function findAsset(text) {
  const cash = [...text.matchAll(/\$([A-Za-z]{2,10})\b/g)].map((m) => m[1].toLowerCase());
  for (const c of cash) { const a = ALIASES[c] || c.toUpperCase(); if (FEEDS[a]) return a; }
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  for (const w of words) if (ALIASES[w] && FEEDS[ALIASES[w]]) return ALIASES[w];
  return null;
}

function parseNum(s) {
  const m = s.replace(/,/g, "").match(/^\$?(\d+(?:\.\d+)?)\s*([kKmMbB])?$/);
  if (!m) return null;
  let v = parseFloat(m[1]);
  const u = (m[2] || "").toLowerCase();
  if (u === "k") v *= 1e3; else if (u === "m") v *= 1e6; else if (u === "b") v *= 1e9;
  return v;
}

function findStrike(text, asset, spot) {
  const re = /\$?\d[\d,]*(?:\.\d+)?\s*[kKmMbB]?\b/g;
  const cands = [];
  for (const m of text.matchAll(re)) {
    const raw = m[0].trim();
    const v = parseNum(raw);
    if (!v) continue;
    const before = text.slice(Math.max(0, m.index - 1), m.index);
    if (/[A-Za-z]/.test(before) && !raw.startsWith("$")) continue;
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 3);
    if (/^\s*%/.test(after) || /^\s*(x|d|h|w|day|days|week|hrs|hours|am|pm)\b/i.test(after)) continue;
    if (/^(19|20)\d\d$/.test(raw)) continue; // a year
    cands.push({ v, raw, idx: m.index, dollar: raw.startsWith("$") || /[kKmMbB]$/.test(raw) });
  }
  if (!cands.length) return null;
  // prefer the candidate closest to spot on a log scale (a strike is near the price)
  if (spot) cands.sort((a, b) => Math.abs(Math.log(a.v / spot)) - Math.abs(Math.log(b.v / spot)) || b.dollar - a.dollar);
  const best = cands[0];
  if (spot && (best.v / spot > 20 || spot / best.v > 20)) return null;
  return best;
}

function nextDow(from, dow) {
  const d = new Date(from); const cur = d.getUTCDay(); const add = (dow - cur + 7) % 7;
  d.setUTCDate(d.getUTCDate() + add); return d;
}
const endOfDayUTC = (d) => { const x = new Date(d); x.setUTCHours(23, 59, 0, 0); return x; };

function findDeadline(text, postedAt) {
  const t = text.toLowerCase();
  const now = new Date(postedAt || Date.now());
  let m;
  if ((m = t.match(/\b(?:in|within|next)\s+(\d{1,3})\s*(h|hr|hrs|hours?|d|days?|w|wks?|weeks?|m|mins?|minutes?)\b/))) {
    const n = +m[1]; const u = m[2][0];
    const ms = u === "h" ? 3600e3 : u === "d" ? 86400e3 : u === "w" ? 7 * 86400e3 : 60e3;
    return { date: new Date(now.getTime() + n * ms), label: `in ${n}${u}` };
  }
  if (/\b(today|tonight|eod)\b/.test(t)) return { date: endOfDayUTC(now), label: "end of today" };
  if (/\btomorrow|tmrw|tmr\b/.test(t)) { const d = new Date(now); d.setUTCDate(d.getUTCDate() + 1); return { date: endOfDayUTC(d), label: "tomorrow" }; }
  for (let i = 0; i < 7; i++) if (new RegExp(`\\b(by|on|before|this|next)?\\s*${DAYS[i]}\\b`).test(t)) return { date: endOfDayUTC(nextDow(now, i)), label: DAYS[i][0].toUpperCase() + DAYS[i].slice(1) };
  if (/\b(this week|end of (the )?week|eow|weekend)\b/.test(t)) return { date: endOfDayUTC(nextDow(now, 0)), label: "end of week" };
  if (/\b(next week)\b/.test(t)) { const d = nextDow(now, 0); d.setUTCDate(d.getUTCDate() + 7); return { date: endOfDayUTC(d), label: "end of next week" }; }
  if (/\b(eoy|end of (the )?year|by (the )?year end|year end)\b/.test(t)) return { date: new Date(Date.UTC(now.getUTCFullYear(), 11, 31, 23, 59)), label: "end of year" };
  if (/\b(eom|end of (the )?month|this month)\b/.test(t)) return { date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59)), label: "end of month" };
  if ((m = t.match(new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`)))) {
    let d = new Date(Date.UTC(now.getUTCFullYear(), MONTHS.indexOf(m[1]), +m[2], 23, 59));
    if (d < now) d = new Date(Date.UTC(now.getUTCFullYear() + 1, MONTHS.indexOf(m[1]), +m[2], 23, 59));
    return { date: d, label: d.toUTCString().slice(5, 11) };
  }
  if ((m = t.match(new RegExp(`\\b(?:by|before|end of|in)\\s+(${MONTHS.join("|")})[a-z]*\\b`)))) {
    let d = new Date(Date.UTC(now.getUTCFullYear(), MONTHS.indexOf(m[1]) + 1, 0, 23, 59));
    if (d < now) d = new Date(Date.UTC(now.getUTCFullYear() + 1, MONTHS.indexOf(m[1]) + 1, 0, 23, 59));
    return { date: d, label: `end of ${m[1][0].toUpperCase() + m[1].slice(1)}` };
  }
  return { date: new Date(now.getTime() + 7 * 86400e3), label: "in 7 days (no date in post)", defaulted: true };
}

function fmtPrice(v) {
  if (v >= 1000) return "$" + (v >= 1e4 && v % 1000 === 0 ? (v / 1000) + "k" : Math.round(v).toLocaleString("en-US"));
  if (v >= 1) return "$" + (+v.toFixed(2)).toString();
  return "$" + (+v.toPrecision(3)).toString();
}

/** Parse a post. spotPrices: {ASSET: price} used to pick the right number and direction. */
function parseClaim(text, { postedAt, spotPrices = {} } = {}) {
  const clean = (text || "").replace(/https?:\/\/\S+/g, " ").replace(/@\w+/g, " ");
  const asset = findAsset(clean);
  if (!asset) return { ok: false, reason: "No supported asset found (Callout handles Pyth crypto feeds like $BTC, $ETH, $SOL)." };
  const spot = spotPrices[asset];
  const strike = findStrike(clean, asset, spot);
  if (!strike) return { ok: false, asset, reason: "No price target found in the post." };
  let direction;
  const near = clean.slice(Math.max(0, strike.idx - 40), strike.idx);
  if (DOWN.test(near)) direction = "below";
  else if (UP.test(near)) direction = "above";
  else if (BEAR.test(around(clean, strike.idx))) direction = "below";
  else if (BULL.test(around(clean, strike.idx))) direction = "above";
  else direction = spot ? (strike.v >= spot ? "above" : "below") : "above";
  const dl = findDeadline(clean, postedAt);
  const sym = direction === "above" ? ">" : "<";
  const day = dl.date.toISOString().slice(5, 10).replace("-", "/");
  const question = `${asset} ${sym} ${fmtPrice(strike.v)} on ${day} 23:59 UTC?`.slice(0, 64);
  return {
    ok: true, asset, direction, strike: strike.v, strikeText: fmtPrice(strike.v), deadline: Math.floor(dl.date.getTime() / 1000),
    deadlineLabel: dl.label, deadlineDefaulted: !!dl.defaulted, question, spot: spot || null,
  };
}

// Fair YES odds under the same Gaussian model pm-AMM assumes: P = Φ(±ln(S/K) / (σ√T)).
const VOL = { BTC: 0.55, ETH: 0.7, SOL: 0.85 };
function fairOdds({ asset, direction, strike, deadline, spot }) {
  if (!spot) return 0.5;
  const T = Math.max(deadline - Date.now() / 1000, 300) / (365 * 86400);
  const sigma = VOL[asset] || 1.0;
  const d = Math.log(spot / strike) / (sigma * Math.sqrt(T));
  const { capitalPhi } = require("@pm-amm/sdk/math");
  const p = direction === "above" ? capitalPhi(d) : 1 - capitalPhi(d);
  return Math.min(0.97, Math.max(0.03, p));
}

module.exports = { parseClaim, fairOdds, fmtPrice, findDeadline };
