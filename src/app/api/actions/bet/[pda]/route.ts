import { chain, db, SITE, actionJson, ACTION_HEADERS, rateLimit, clientIp } from "@/lib/server";
export const dynamic = "force-dynamic";

const pct = (p: number) => `${Math.round(p * 100)}%`;

export async function GET(_req: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const rec = db.market(pda);
  if (!rec) return actionJson({ message: "Unknown Callout market" }, 404);
  const m = await chain.fetchMarket(pda).catch(() => null);
  const s = m ? chain.summarize(m) : null;
  const icon = `${SITE}/api/og/${pda}`;
  const who = rec.author ? `@${rec.author.handle} called it` : "A Callout market";
  const base = `${SITE}/api/actions/bet/${pda}`;
  if (!s || s.resolved || s.expired) {
    const res = rec.resolution;
    return actionJson({
      type: "action", icon, title: rec.claim.question,
      description: res ? `Settled ${res.side.toUpperCase()} on Pyth: ${rec.claim.asset} = $${res.price.toFixed(4)}. Winners claim 1 mUSDC per share.` : "Trading closed. Settling from Pyth.",
      label: res ? `Resolved ${res.side.toUpperCase()}` : "Closed",
      links: res ? { actions: [{ type: "transaction", label: "Claim winnings", href: `${SITE}/api/actions/claim/${pda}` }] } : undefined,
      disabled: !res,
    });
  }
  return actionJson({
    type: "action", icon, title: rec.claim.question,
    description: `${who}. YES ${pct(s.yesPrice)} · NO ${pct(1 - s.yesPrice)}. Settles automatically from the Pyth ${rec.claim.asset}/USD feed at the deadline. Priced by pm-AMM on Solana. Gas is on us (devnet, test mUSDC).`,
    label: "Bet",
    links: {
      actions: [
        { type: "transaction", label: `YES ${pct(s.yesPrice)} · $5`, href: `${base}?side=yes&amount=5` },
        { type: "transaction", label: `NO ${pct(1 - s.yesPrice)} · $5`, href: `${base}?side=no&amount=5` },
        { type: "transaction", label: "Bet YES", href: `${base}?side=yes&amount={amount}`, parameters: [{ name: "amount", label: "mUSDC on YES", type: "number", min: 1, max: 500 }] },
        { type: "transaction", label: "Bet NO", href: `${base}?side=no&amount={amount}`, parameters: [{ name: "amount", label: "mUSDC on NO", type: "number", min: 1, max: 500 }] },
        { type: "transaction", label: "Get 50 test mUSDC", href: `${SITE}/api/actions/drip` },
      ],
    },
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const url = new URL(req.url);
  const side = url.searchParams.get("side") === "no" ? "no" : "yes";
  const amount = Math.min(500, Math.max(1, Number(url.searchParams.get("amount") || 5)));
  let account = "";
  try { account = (await req.json()).account; } catch {}
  if (!account) return actionJson({ message: "Missing account" }, 400);
  if (!rateLimit("bet:" + clientIp(req), 30, 60_000)) return actionJson({ message: "Slow down a little" }, 429);
  try {
    const bal = await chain.balances(account);
    if (bal.usdc < amount) return actionJson({ message: `You have ${bal.usdc} test mUSDC. Tap "Get 50 test mUSDC" first.` }, 400);
    const { tx, expectedShares } = await chain.buildBetTx({ user: account, market: pda, side, amountUsdc: amount, memo: `callout:bet:${side}` });
    const ser = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    db.addBet({ market: pda, user: account, side, amount, ts: Date.now(), via: "blink", status: "built" });
    return actionJson({ type: "transaction", transaction: ser, message: `~${expectedShares.toFixed(2)} ${side.toUpperCase()} shares. Each pays 1 mUSDC if ${side.toUpperCase()} wins.` });
  } catch (e: any) {
    return actionJson({ message: String(e?.message || e).slice(0, 200) }, 400);
  }
}
export function OPTIONS() { return new Response(null, { headers: ACTION_HEADERS }); }
