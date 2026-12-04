import { chain, db, json, clientIp, rateLimit } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { pubkey } = await req.json().catch(() => ({}));
  if (!pubkey) return json({ error: "missing pubkey" }, 400);
  const bal = await chain.balances(pubkey).catch(() => ({ usdc: 0 }));
  if (bal.usdc >= 10) return json({ ok: true, skipped: true, usdc: bal.usdc });
  const last = db.funded("burner:" + pubkey);
  if (last && Date.now() - last < 3 * 3600e3) return json({ error: "Already topped up recently" }, 429);
  if (!rateLimit("burner:" + clientIp(req), 4, 3600e3)) return json({ error: "Too many wallets from here" }, 429);
  try {
    const sig = await chain.dripDirect({ user: pubkey, amountUsdc: 50 });
    db.setFunded("burner:" + pubkey, Date.now());
    return json({ ok: true, sig, usdc: 50 });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
