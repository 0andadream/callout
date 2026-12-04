import { chain, db, json, marketView } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const recs = db.markets().slice(0, 60);
  const ons = recs.length ? await chain.fetchMarkets(recs.map((r: any) => r.pda)).catch(() => recs.map(() => null)) : [];
  return json({ markets: recs.map((r: any, i: number) => marketView(r, ons[i])) });
}
