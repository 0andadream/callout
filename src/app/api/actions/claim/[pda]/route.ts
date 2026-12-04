import { chain, actionJson, ACTION_HEADERS } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  return actionJson({ type: "action", icon: `${process.env.SITE_URL}/api/og/${pda}`, title: "Claim Callout winnings", description: "1 mUSDC per winning share.", label: "Claim" });
}
export async function POST(req: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  let account = ""; try { account = (await req.json()).account; } catch {}
  if (!account) return actionJson({ message: "Missing account" }, 400);
  try {
    const tx = await chain.buildClaimTx({ user: account, market: pda });
    return actionJson({ type: "transaction", transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"), message: "Claiming winnings" });
  } catch (e: any) { return actionJson({ message: String(e?.message || e).slice(0, 200) }, 400); }
}
export function OPTIONS() { return new Response(null, { headers: ACTION_HEADERS }); }
