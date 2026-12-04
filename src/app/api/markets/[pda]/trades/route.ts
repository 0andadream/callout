import { chain, db, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const rec = db.market(pda);
  if (!rec) return json({ error: "not found" }, 404);
  try {
    const hist = await chain.fetchSwapHistory(pda);
    return json({
      seed: hist.seed,
      trades: hist.trades,
      yes: hist.yes,
      endTs: hist.endTs,
      createdAt: rec.createdAt,
      seedBps: rec.seedBps,
    });
  } catch (e: any) {
    return json({
      seed: { t: Math.floor((rec.createdAt || Date.now()) / 1000), yes: rec.seedBps / 10000, amount: 0 },
      trades: [],
      yes: rec.seedBps / 10000,
      error: String(e?.message || e).slice(0, 200),
    }, 200);
  }
}
