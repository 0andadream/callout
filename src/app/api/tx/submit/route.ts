import { chain, db, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { tx, meta } = await req.json().catch(() => ({}));
  if (!tx) return json({ error: "missing tx" }, 400);
  try {
    const sig = await chain.submitSigned(tx);
    if (meta?.market && meta?.kind === "bet") {
      const on = await chain.fetchMarket(meta.market).catch(() => null);
      const yesPrice = on ? chain.summarize(on).yesPrice : undefined;
      db.addBet({ market: meta.market, user: meta.user, side: meta.side, amount: Number(meta.amount), sig, ts: Date.now(), via: meta.via || "web", yesPrice });
    }
    return json({ sig, explorer: chain.explorer("tx", sig) });
  } catch (e: any) { return json({ error: String(e?.message || e).slice(0, 300) }, 400); }
}
