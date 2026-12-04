import { chain, db, SITE, actionJson, ACTION_HEADERS, clientIp, rateLimit } from "@/lib/server";
export const dynamic = "force-dynamic";
export function GET() {
  return actionJson({ type: "action", icon: `${SITE}/icon.png`, title: "Callout test money", description: "50 test mUSDC on Solana devnet. Gas is on us.", label: "Get 50 test mUSDC" });
}
export async function POST(req: Request) {
  let account = ""; try { account = (await req.json()).account; } catch {}
  if (!account) return actionJson({ message: "Missing account" }, 400);
  const last = db.funded("drip:" + account);
  if (last && Date.now() - last < 6 * 3600e3) return actionJson({ message: "You already got test mUSDC in the last 6h." }, 429);
  if (!rateLimit("drip:" + clientIp(req), 5, 3600e3)) return actionJson({ message: "Too many drips from here" }, 429);
  try {
    const tx = await chain.buildDripTx({ user: account, amountUsdc: 50 });
    db.setFunded("drip:" + account, Date.now());
    return actionJson({ type: "transaction", transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"), message: "50 test mUSDC on the way" });
  } catch (e: any) { return actionJson({ message: String(e?.message || e).slice(0, 200) }, 400); }
}
export function OPTIONS() { return new Response(null, { headers: ACTION_HEADERS }); }
