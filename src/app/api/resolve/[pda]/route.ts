import { callout, json } from "@/lib/server";
export const dynamic = "force-dynamic";
// Permissionless trigger: anyone can ask for settlement once the deadline passes.
// The outcome is fixed by the public rule (Pyth on-chain price vs strike), not by the caller.
export async function POST(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  try { return json({ resolution: await callout.tryResolve(pda) }); } catch (e: any) { return json({ error: String(e?.message || e) }, 400); }
}
