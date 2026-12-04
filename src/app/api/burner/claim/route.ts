import { chain, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { pubkey, market } = await req.json().catch(() => ({}));
  try {
    const tx = await chain.buildClaimTx({ user: pubkey, market });
    return json({ tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64") });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
