import { callout, db, json, rateLimit, clientIp, marketView, chain } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit("mk:" + clientIp(req), 6, 3600e3)) return json({ error: "Market creation limit reached for now. Try again in a bit." }, 429);
  const { url, text, caller, claim: given } = await req.json().catch(() => ({}));
  try {
    let claim = given;
    if (!claim) {
      const pv = await callout.preview({ url, text });
      if (!pv.claim?.ok) return json({ error: pv.claim?.reason || "No price call found in that post." }, 400);
      claim = pv.claim;
    }
    const kb = await chain.balances(chain.ctx().keeper.publicKey.toBase58()).catch(() => null);
    if (kb && kb.sol < 0.01) return json({ error: "The devnet keeper is out of test SOL right now, so it can't open new markets. Existing markets still trade and settle." }, 503);
    const post = url ? await callout.fetchPost(url) : { id: null, url: null, text: text || claim?.question, author: null };
    const { market, existing } = await callout.createFromClaim({ post, claim, caller, via: "web" });
    const m = await chain.fetchMarket(market.pda).catch(() => null);
    const v = marketView(market, m);
    const replyText = `${market.author ? "@" + market.author.handle + " " : ""}called it. now back it 👇\n\n${market.claim.question}\nYES ${Math.round(v.yesPrice * 100)}% · settles on Pyth, no admin\n\n${v.blink}`;
    db.patchMarket(market.pda, { replyText });
    return json({ market: v, existing, replyText });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
