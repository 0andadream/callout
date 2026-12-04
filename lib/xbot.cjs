// X bot: poll mentions of the bot handle, turn "@callout" replies under price calls
// into markets, and queue the reply text. Posting replies is OFF unless X_AUTO_REPLY=1
// and user-context OAuth 1.0a keys are set (Matt decides; nothing posts by default).
const crypto = require("crypto");
const callout = require("./callout.cjs");
const db = require("./store.cjs");
const SITE = (process.env.SITE_URL || "").replace(/\/$/, "");

function enabled() { return !!(process.env.X_BEARER_TOKEN && process.env.X_BOT_USER_ID); }

async function api(path) {
  const r = await fetch("https://api.x.com/2" + path, { headers: { authorization: `Bearer ${process.env.X_BEARER_TOKEN}` } });
  if (!r.ok) throw new Error(`X ${r.status} ${await r.text()}`);
  return r.json();
}

function oauth1Header(method, url, body) {
  const k = { ck: process.env.X_API_KEY, cs: process.env.X_API_SECRET, tk: process.env.X_ACCESS_TOKEN, ts: process.env.X_ACCESS_SECRET };
  const o = { oauth_consumer_key: k.ck, oauth_nonce: crypto.randomBytes(16).toString("hex"), oauth_signature_method: "HMAC-SHA1", oauth_timestamp: String(Math.floor(Date.now() / 1000)), oauth_token: k.tk, oauth_version: "1.0" };
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  const params = Object.keys(o).sort().map((x) => `${enc(x)}=${enc(o[x])}`).join("&");
  const baseStr = [method, enc(url), enc(params)].join("&");
  o.oauth_signature = crypto.createHmac("sha1", `${enc(k.cs)}&${enc(k.ts)}`).update(baseStr).digest("base64");
  return "OAuth " + Object.keys(o).map((x) => `${enc(x)}="${enc(o[x])}"`).join(", ");
}

async function reply(inReplyTo, text) {
  if (process.env.X_AUTO_REPLY !== "1") return { queued: true };
  const url = "https://api.x.com/2/tweets";
  const body = JSON.stringify({ text, reply: { in_reply_to_tweet_id: inReplyTo } });
  const r = await fetch(url, { method: "POST", headers: { authorization: oauth1Header("POST", url), "content-type": "application/json" }, body });
  return r.json();
}

async function poll() {
  const since = db.meta("x_since_id");
  const j = await api(`/users/${process.env.X_BOT_USER_ID}/mentions?max_results=20&tweet.fields=referenced_tweets,author_id,created_at&expansions=author_id&user.fields=username${since ? "&since_id=" + since : ""}`);
  const tweets = j.data || [];
  if (!tweets.length) return;
  db.meta("x_since_id", tweets[0].id);
  const users = Object.fromEntries((j.includes?.users || []).map((u) => [u.id, u.username]));
  for (const t of tweets.reverse()) {
    const parent = (t.referenced_tweets || []).find((r) => r.type === "replied_to");
    if (!parent) continue;
    try {
      const pv = await callout.preview({ url: `https://x.com/i/status/${parent.id}` });
      if (!pv.claim.ok) { db.addReply({ mention: t.id, parent: parent.id, status: "unparsed", reason: pv.claim.reason, ts: Date.now() }); continue; }
      const { market } = await callout.createFromClaim({ post: pv.post, claim: pv.claim, caller: users[t.author_id] || null, via: "x" });
      const text = `market's live 👇 ${market.claim.question}\nbet YES or NO right here, settles on Pyth\n${SITE}/m/${market.pda}`;
      const res = await reply(t.id, text);
      db.addReply({ mention: t.id, parent: parent.id, market: market.pda, text, status: res.queued ? "queued" : "posted", res, ts: Date.now() });
    } catch (e) { db.addReply({ mention: t.id, parent: parent.id, status: "error", error: e.message, ts: Date.now() }); }
  }
}
module.exports = { enabled, poll, reply };
