import { chain, json, rateLimit, clientIp } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { pubkey, market, side, amount } = await req.json().catch(() => ({}));
  if (!rateLimit("bb:" + clientIp(req), 40, 60_000)) return json({ error: "slow down" }, 429);
  try {
    const { tx, expectedShares, price } = await chain.buildBetTx({ user: pubkey, market, side: side === "no" ? "no" : "yes", amountUsdc: Math.min(500, Math.max(1, Number(amount) || 5)), memo: `callout:bet:${side}` });
    return json({ tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"), expectedShares, price });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
