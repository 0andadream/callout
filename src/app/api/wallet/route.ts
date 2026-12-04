import { chain, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pubkey = u.searchParams.get("pubkey");
  const yes = u.searchParams.get("yes"), no = u.searchParams.get("no");
  if (!pubkey) return json({ error: "missing pubkey" }, 400);
  try {
    const b = await chain.balances(pubkey, [yes, no].filter(Boolean));
    return json({ usdc: b.usdc, yes: yes ? b.tokens[0] : 0, no: no ? b.tokens[yes ? 1 : 0] : 0 });
  } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
