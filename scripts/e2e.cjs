// End-to-end: create market -> drip -> gasless bet (user has 0 SOL) -> wait -> resolve -> claim.
const { Keypair, Transaction } = require("@solana/web3.js");
const c = require("../lib/chain.cjs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const dur = Number(process.env.DUR || 305);
  const endTs = Math.floor(Date.now() / 1000) + dur;
  const mk = await c.createMarket({ name: "E2E: SOL above $66 at close?", endTs, initialPriceBps: 5500, depositUsdc: 100, memo: "callout:e2e" });
  console.log("market", mk.market, "create", mk.signature);
  const user = Keypair.generate();
  console.log("drip", await c.dripDirect({ user: user.publicKey.toBase58(), amountUsdc: 50 }));
  const { tx, expectedShares } = await c.buildBetTx({ user: user.publicKey.toBase58(), market: mk.market, side: "yes", amountUsdc: 10 });
  tx.partialSign(user);
  const sig = await c.submitSigned(tx.serialize().toString("base64"));
  console.log("bet", sig, "expected YES shares", expectedShares);
  console.log("user bal", await c.balances(user.publicKey.toBase58(), [ (await c.fetchMarket(mk.market)).yesMint.toBase58() ]));
  console.log("state", c.summarize(await c.fetchMarket(mk.market)));
  if (process.env.SKIP_RESOLVE) return;
  while (Date.now() / 1000 < endTs + 2) await sleep(5000);
  console.log("resolve", await c.resolveMarket(mk.market, "yes", "callout:resolve e2e"));
  const ctx = await c.buildClaimTx({ user: user.publicKey.toBase58(), market: mk.market });
  ctx.partialSign(user);
  console.log("claim", await c.submitSigned(ctx.serialize().toString("base64")));
  console.log("user bal after", await c.balances(user.publicKey.toBase58()));
})().catch((e) => { console.error(e); process.exit(1); });
