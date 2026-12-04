import { chain, db, json, marketView } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const rec = db.market(pda);
  if (!rec) return json({ error: "not found" }, 404);
  const m = await chain.fetchMarket(pda).catch(() => null);
  return json({ market: marketView(rec, m), recentBets: db.bets(pda).filter((b: any) => b.sig).slice(-20).reverse() });
}
