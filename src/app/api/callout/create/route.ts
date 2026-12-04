import { callout, db, json, rateLimit, clientIp, marketView, chain } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit("mk:" + clientIp(req), 6, 3600e3)) return json({ error: "Market creation limit reached for now. Try again in a bit." }, 429);
  const { url, text, claim, caller } = await req.json().catch(() => ({}));
  try {
    const post = url ? await callout.fetchPost(url) : { id: null, url: null, text: text || claim?.question, author: null };
    const { market, existing } = await callout.createFromClaim({ post, claim, caller, via: "web" });
    const m = await chain.fetchMarket(market.pda).catch(() => null);
    const v = marketView(market, m);
    const replyText = `${market.author ? "@" + market.author.handle + " " : ""}called it. now back it 👇\n\n${market.claim.question}\nYES ${Math.round(v.yesPrice * 100)}% · settles on Pyth, no admin\n\n${v.page}`;
    db.patchMarket(market.pda, { replyText });
    return json({ market: v, existing, replyText });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
