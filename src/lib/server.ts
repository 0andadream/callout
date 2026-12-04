// Load the CommonJS chain libs from disk at runtime (keeps Anchor/web3 out of the bundle).
import { createRequire } from "module";
import path from "path";
const req = createRequire(path.join(process.cwd(), "package.json"));
export const chain = req("./lib/chain.cjs");
export const callout = req("./lib/callout.cjs");
export const db = req("./lib/store.cjs");
export const pyth = req("./lib/pyth.cjs");
export const receipts = (() => { try { return req("./lib/receipts.json"); } catch { return null; } })();

export const SITE = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const ICON = `${SITE}/icon.png`;
export const CAIP = /^mainnet/.test(process.env.SOLANA_CLUSTER || "")
  ? "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp"
  : "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
export const ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": CAIP,
  "Content-Type": "application/json",
};
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
export const actionJson = (body: unknown, status = 200) => json(body, status, ACTION_HEADERS);
export const blinkUrl = (pda: string) => `${SITE}/b/${pda}`;
/** Dialect interstitial — currently paused (Vercel DEPLOYMENT_PAUSED). Kept for docs only. */
export const dialectBlinkUrl = (pda: string) =>
  `https://dial.to/?action=${encodeURIComponent(`solana-action:${SITE}/api/actions/bet/${pda}`)}${/^mainnet/.test(process.env.SOLANA_CLUSTER || "") ? "" : "&cluster=devnet"}`;

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
}
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) return false;
  arr.push(now); hits.set(key, arr); return true;
}

export function marketView(rec: any, onchain: any) {
  const s = onchain ? chain.summarize(onchain) : null;
  const bets = db.bets(rec.pda);
  const volume = bets.reduce((a: number, b: any) => a + (b.amount || 0), 0);
  return {
    pda: rec.pda, marketId: rec.marketId, question: rec.claim.question, claim: rec.claim, author: rec.author, text: rec.text,
    tweetUrl: rec.tweetUrl, caller: rec.caller, createdAt: rec.createdAt, createSig: rec.createSig, seedBps: rec.seedBps,
    spotAtCreate: rec.spotAtCreate, pythAccount: rec.pythAccount, resolution: rec.resolution || null,
    yesPrice: s ? s.yesPrice : rec.seedBps / 10000, resolved: s ? s.resolved : false, winningSide: s ? s.winningSide : 0,
    secondsLeft: s ? s.secondsLeft : Math.max(0, rec.claim.deadline - Date.now() / 1000), yesMint: s?.yesMint, noMint: s?.noMint,
    bets: bets.length, traders: new Set(bets.map((b: any) => b.user)).size, volume,
    blink: blinkUrl(rec.pda), page: `${SITE}/m/${rec.pda}`, explorer: chain.explorer("account", rec.pda),
    history: [
      { t: rec.createdAt, yes: rec.seedBps / 10000 },
      ...bets.filter((b: any) => typeof b.yesPrice === "number").map((b: any) => ({ t: b.ts, yes: b.yesPrice })),
    ],
  };
}
