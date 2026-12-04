import { chain, db, json } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const bets = db.bets().filter((b: any) => b.sig);
  const keeper = chain.ctx().keeper;
  return json({
    markets: db.markets().length, bets: bets.length, traders: new Set(bets.map((b: any) => b.user)).size,
    volume: bets.reduce((a: number, b: any) => a + b.amount, 0), cluster: chain.CLUSTER,
    keeper: keeper ? keeper.publicKey.toBase58() : null, keeperBalance: db.meta("keeper_balance") || null, program: chain.PROGRAM_ID.toBase58(), collateral: chain.USDC_MINT.toBase58(),
  });
}
