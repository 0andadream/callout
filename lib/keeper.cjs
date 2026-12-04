// Background jobs: Pyth settlement + optional X mention polling.
const callout = require("./callout.cjs");
const db = require("./store.cjs");
const xbot = require("./xbot.cjs");
let started = false;
function log(...a) { console.log(new Date().toISOString(), "[keeper]", ...a); }
async function tick() {
  try {
    const r = await callout.resolveDue();
    for (const x of r) log("resolve", x.pda, x.error || `${x.side} @ ${x.price} sig ${x.sig}`);
  } catch (e) { log("resolve error", e.message); }
}
// Top the keeper up from the pm-AMM devnet faucet (1,000 mUSDC/h; SOL only when its reserve allows).
async function topUp() {
  const chain = require("./chain.cjs");
  if (chain.CLUSTER !== "devnet") return;
  const k = chain.ctx().keeper; if (!k) return;
  const b = await chain.balances(k.publicKey.toBase58());
  db.meta("keeper_balance", { ...b, at: Date.now() });
  if (b.usdc > 2000 && b.sol > 0.5) return;
  const last = db.meta("faucet_at") || 0;
  if (Date.now() - last < 61 * 60e3) return;
  const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: k.publicKey.toBase58() }) });
  const j = await r.json().catch(() => ({}));
  db.meta("faucet_at", Date.now());
  log("faucet", r.status, JSON.stringify(j).slice(0, 160));
}
function start() {
  if (started) return; started = true;
  log("started");
  setInterval(tick, Number(process.env.KEEPER_INTERVAL_MS || 20_000));
  setTimeout(tick, 5000);
  setTimeout(() => topUp().catch((e) => log("topup", e.message)), 8000);
  setInterval(() => topUp().catch((e) => log("topup", e.message)), 10 * 60e3);
  if (xbot.enabled()) { log("x mention polling on"); setInterval(() => xbot.poll().catch((e) => log("x poll", e.message)), Number(process.env.X_POLL_MS || 90_000)); }
}
module.exports = { start, tick };
