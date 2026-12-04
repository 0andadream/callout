// Callout core: post -> claim -> pm-AMM market; deadline -> Pyth -> resolution.
const chain = require("./chain.cjs");
const pyth = require("./pyth.cjs");
const { parseClaim, fairOdds } = require("./claim.cjs");
const db = require("./store.cjs");

const SEED_USDC = Number(process.env.SEED_USDC || 100);
const FRESH_SECS = Number(process.env.PYTH_MAX_AGE || 6 * 3600);

function tweetIdFrom(url) {
  const m = String(url || "").match(/(?:x|twitter)\.com\/([A-Za-z0-9_]+)\/status(?:es)?\/(\d+)/);
  return m ? { handle: m[1], id: m[2] } : /^\d{10,25}$/.test(String(url).trim()) ? { handle: null, id: String(url).trim() } : null;
}

async function fetchPost(url) {
  const t = tweetIdFrom(url);
  if (!t) throw new Error("That doesn't look like an X post link.");
  const r = await fetch(`https://api.fxtwitter.com/status/${t.id}`, { headers: { "user-agent": "callout/1.0" } });
  if (!r.ok) throw new Error(`Couldn't read that post (${r.status}).`);
  const j = await r.json();
  const tw = j.tweet;
  if (!tw) throw new Error("Couldn't read that post.");
  return {
    id: tw.id, url: `https://x.com/${tw.author.screen_name}/status/${tw.id}`, text: tw.text,
    author: { handle: tw.author.screen_name, name: tw.author.name, avatar: tw.author.avatar_url },
    createdAt: tw.created_timestamp ? tw.created_timestamp * 1000 : Date.parse(tw.created_at),
    likes: tw.likes, replies: tw.replies,
  };
}

async function supportedPrices() {
  const all = await pyth.readPrices(Object.keys(pyth.FEEDS));
  const now = Date.now() / 1000;
  const out = {};
  for (const [k, v] of Object.entries(all)) if (now - v.publishTime < FRESH_SECS) out[k] = v;
  return out;
}
let _pc = { at: 0, v: null };
async function pricesCached() {
  if (Date.now() - _pc.at < 20_000 && _pc.v) return _pc.v;
  _pc = { at: Date.now(), v: await supportedPrices() };
  return _pc.v;
}

async function preview({ url, text }) {
  const post = url ? await fetchPost(url) : { id: null, url: null, text, author: null, createdAt: Date.now() };
  const prices = await pricesCached();
  const spot = Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, v.price]));
  const claim = parseClaim(post.text, { postedAt: Date.now(), spotPrices: spot });
  if (claim.ok && !spot[claim.asset]) {
    claim.ok = false;
    claim.reason = `${claim.asset} isn't settleable on Pyth right now: its on-chain feed isn't fresh enough. Supported right now: ${Object.keys(spot).join(", ")}.`;
  }
  if (claim.ok) {
    claim.question = normalizeClaim(claim, claim.spot).question;
    claim.fair = fairOdds(claim);
    claim.pythAccount = prices[claim.asset]?.account;
    claim.spotPublishTime = prices[claim.asset]?.publishTime;
  } else if (claim.asset && !spot[claim.asset]) {
    claim.reason = `Pyth's on-chain ${claim.asset} feed isn't fresh enough to settle on right now. Supported: ${Object.keys(spot).join(", ")}.`;
  }
  return { post, claim, supported: Object.keys(spot) };
}

function normalizeClaim(c, spot) {
  const asset = String(c.asset).toUpperCase();
  const direction = c.direction === "below" ? "below" : "above";
  const strike = Number(c.strike);
  let deadline = Math.floor(Number(c.deadline));
  const min = Math.floor(Date.now() / 1000) + 330;
  if (!(strike > 0)) throw new Error("bad strike");
  if (!(deadline > 0)) throw new Error("bad deadline");
  if (deadline < min) deadline = min;
  if (deadline > min + 400 * 86400) throw new Error("deadline too far out (max ~1 year)");
  const { fmtPrice } = require("./claim.cjs");
  const d = new Date(deadline * 1000);
  const when = deadline - Date.now() / 1000 < 86400 ? d.toISOString().slice(11, 16) + " UTC" : d.toISOString().slice(5, 10).replace("-", "/") + " " + d.toISOString().slice(11, 16) + " UTC";
  const question = `${asset} ${direction === "above" ? ">" : "<"} ${fmtPrice(strike)} at ${when}?`.slice(0, 64);
  return { asset, direction, strike, strikeText: fmtPrice(strike), deadline, question, spot };
}

function findExisting(c, post) {
  const all = db.markets();
  const prefer = (arr) => {
    if (!arr.length) return null;
    return arr.find((m) => !db.hidden(m.pda)) || arr[0];
  };
  if (post && post.id) {
    const same = all.filter((m) => String(m.tweetId) === String(post.id));
    if (same.length) return prefer(same);
  }
  return prefer(all.filter((m) => m.claim && m.claim.asset === c.asset && m.claim.direction === c.direction && Number(m.claim.strike) === Number(c.strike) && Math.abs(Number(m.claim.deadline) - c.deadline) < 3600));
}

async function createFromClaim({ post, claim, caller, via = "web" }) {
  const prices = await pricesCached();
  const p = prices[String(claim.asset).toUpperCase()];
  if (!p) throw new Error(`${claim.asset} isn't settleable on Pyth right now.`);
  const c = normalizeClaim(claim, p.price);
  const dup = findExisting(c, post);
  if (dup) return { market: dup, existing: true };
  const fair = fairOdds({ ...c, spot: p.price });
  const bps = Math.max(100, Math.min(9900, Math.round(fair * 10000)));
  const memo = `callout:${post?.id || "manual"}:${c.asset}:${c.direction}:${c.strike}:${c.deadline}:pyth:${p.account}`;
  const res = await chain.createMarket({ name: c.question, endTs: c.deadline, initialPriceBps: bps, depositUsdc: SEED_USDC, memo });
  const rec = {
    pda: res.market, marketId: res.marketId, createSig: res.signature, createdAt: Date.now(), via,
    claim: c, seedBps: bps, spotAtCreate: p.price, spotPublishTime: p.publishTime, pythAccount: p.account,
    tweetId: post?.id || null, tweetUrl: post?.url || null, text: post?.text || null, author: post?.author || null,
    caller: caller || null, cluster: chain.CLUSTER,
  };
  db.putMarket(rec);
  return { market: rec, existing: false };
}

/** Resolve one market from Pyth if its deadline passed. Anyone may trigger this. */
async function tryResolve(pda) {
  const rec = db.market(pda);
  if (!rec) throw new Error("unknown market");
  if (rec.resolution) return rec.resolution;
  const now = Math.floor(Date.now() / 1000);
  if (now < rec.claim.deadline) throw new Error("not past the deadline yet");
  const onchain = await chain.fetchMarket(pda);
  const p = await pyth.readPrice(rec.claim.asset);
  const hit = rec.claim.direction === "above" ? p.price > rec.claim.strike : p.price < rec.claim.strike;
  const side = hit ? "yes" : "no";
  let sig = null;
  if (onchain && !onchain.resolved) {
    const memo = `callout:resolve:${pda}:${rec.claim.asset}=${p.price.toFixed(6)}@${p.publishTime}:slot${p.postedSlot}:acct${p.account}:${side}`;
    sig = await chain.resolveMarket(pda, side, memo);
  }
  const resolution = { side, price: p.price, conf: p.conf, publishTime: p.publishTime, postedSlot: p.postedSlot, account: p.account, readAt: now, sig, alreadyResolvedOnChain: !sig };
  db.patchMarket(pda, { resolution });
  return resolution;
}

async function resolveDue() {
  const now = Math.floor(Date.now() / 1000);
  const due = db.markets().filter((m) => !m.resolution && m.claim.deadline <= now);
  const out = [];
  for (const m of due) {
    try { out.push({ pda: m.pda, ...(await tryResolve(m.pda)) }); } catch (e) { out.push({ pda: m.pda, error: String(e.message || e) }); }
  }
  return out;
}

module.exports = { fetchPost, preview, createFromClaim, findExisting, tryResolve, resolveDue, pricesCached, tweetIdFrom, normalizeClaim };
