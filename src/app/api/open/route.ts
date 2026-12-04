import { callout, chain, db, json, rateLimit, clientIp, marketView, blinkUrl } from "@/lib/server";

export const dynamic = "force-dynamic";
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const DAY_CAP = 50;
const SITE_URL = "https://callout.up.railway.app";

function dayKey() {
  return "opens_" + new Date().toISOString().slice(0, 10);
}

async function paramsOf(req: Request) {
  const u = new URL(req.url);
  const q = u.searchParams;
  let body: any = {};
  if (req.method === "POST") {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("application/json")) body = await req.json().catch(() => ({}));
    else if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
      const fd = await req.formData().catch(() => null);
      if (fd) body = Object.fromEntries(fd.entries());
    }
  }
  return {
    url: String(q.get("url") || body.url || "").trim(),
    text: String(q.get("text") || body.text || "").trim(),
    format: String(q.get("format") || body.format || "").trim().toLowerCase(),
  };
}

function replyOk(v: any) {
  const who = (v.author?.handle ? `@${v.author.handle} called it. ` : "called it. ").toLowerCase();
  const q = String(v.question || "").toLowerCase();
  // Blink PDAs are base58 and case-sensitive — never lowercase the link.
  return `${who}${q}\n${v.blink}\ndevnet, test money only. pyth settles it.`;
}
function replyNo(reason: string) {
  const r = (reason || "couldn't open a market from that.").replace(/\s+/g, " ").trim();
  return `${r} paste it at ${SITE_URL} if you want to edit the fields.`.toLowerCase();
}

function send(format: string, body: any, status = 200) {
  const headers = { ...CORS };
  if (format === "text") {
    return new Response(String(body.reply || body.reason || ""), {
      status,
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return json(body, status, headers);
}

async function open(req: Request) {
  const { url, text, format } = await paramsOf(req);
  if (!rateLimit("open:" + clientIp(req), 10, 3600e3)) {
    return send(format, { ok: false, reason: "rate limited", reply: `slow down, too many opens from here. try again in a bit, or paste it at ${SITE_URL}.` }, 429);
  }
  if (!url && !text) {
    return send(format, { ok: false, reason: "need a post url or the call text", reply: `need a post url (or the call text). paste it at ${SITE_URL}.` }, 200);
  }
  try {
    const pv = await callout.preview({ url: url || undefined, text: text || undefined });
    const claim = pv.claim;
    if (!claim?.ok) {
      const reason = claim?.reason || "No price call found in that post.";
      let reply: string;
      if (/isn't settleable|isn't fresh/i.test(reason)) {
        const supported = (pv.supported || []).join(", ").toLowerCase() || "sol, jto, jup, pyth";
        reply = `${(claim.asset || "that asset").toLowerCase()} isn't settleable on pyth right now (feed isn't fresh). supported right now: ${supported}. paste it at ${SITE_URL} to check.`;
      } else {
        reply = `couldn't find a dated price call in that post (need an asset, a level and a date). paste it at ${SITE_URL} and you can edit the fields.`;
      }
      return send(format, { ok: false, reason, reply });
    }
    if (claim.deadlineDefaulted) {
      return send(format, {
        ok: false,
        reason: "no date in the post",
        reply: `couldn't find a dated price call in that post (need an asset, a level and a date). paste it at ${SITE_URL} and you can set the date.`,
      });
    }
    const prices = await callout.pricesCached();
    const p = prices[String(claim.asset).toUpperCase()];
    if (!p) {
      const supported = Object.keys(prices).join(", ").toLowerCase() || "sol, jto, jup, pyth";
      return send(format, {
        ok: false,
        reason: `${claim.asset} isn't settleable on Pyth right now.`,
        reply: `${String(claim.asset).toLowerCase()} isn't settleable on pyth right now (feed isn't fresh). supported right now: ${supported}. paste it at ${SITE_URL} to check.`,
      });
    }
    const c = callout.normalizeClaim(claim, p.price);
    const existingRec = callout.findExisting(c, pv.post);
    if (!existingRec) {
      const n = Number(db.meta(dayKey()) || 0);
      if (n >= DAY_CAP) {
        return send(format, { ok: false, reason: "daily cap", reply: `daily market cap reached. paste it at ${SITE_URL}.` }, 429);
      }
      const kb = await chain.balances(chain.ctx().keeper.publicKey.toBase58()).catch(() => null);
      if (kb && kb.sol < 0.01) {
        return send(format, { ok: false, reason: "keeper out of sol", reply: `the devnet keeper is out of test sol right now, so it can't open new markets. paste it at ${SITE_URL} later.` }, 503);
      }
    }
    const { market, existing } = await callout.createFromClaim({ post: pv.post, claim, caller: null, via: "open" });
    if (!existing) db.meta(dayKey(), Number(db.meta(dayKey()) || 0) + 1);
    const on = await chain.fetchMarket(market.pda).catch(() => null);
    const v = marketView(market, on);
    const reply = replyOk(v);
    db.patchMarket(market.pda, { replyText: reply });
    return send(format, {
      ok: true,
      existing: !!existing,
      market: v.pda,
      blink: v.blink || blinkUrl(v.pda),
      page: v.page,
      question: v.question,
      deadline: market.claim.deadline,
      reply,
    });
  } catch (e: any) {
    const msg = String(e?.message || e);
    return send(format, { ok: false, reason: msg, reply: replyNo(msg) }, 200);
  }
}

export async function GET(req: Request) { return open(req); }
export async function POST(req: Request) { return open(req); }
export async function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
