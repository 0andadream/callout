// Simulates a Blink client + wallet: GET action, POST drip, POST bet, sign, send.
const { Keypair, Transaction, Connection } = require("@solana/web3.js");
const SITE = process.env.SITE || "http://localhost:3123";
const RPC = process.env.RPC_URL || "http://127.0.0.1:8899";
const pda = process.argv[2];
(async () => {
  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.generate();
  const g = await fetch(`${SITE}/api/actions/bet/${pda}`); console.log("GET", g.status, g.headers.get("x-blockchain-ids"));
  const meta = await g.json(); console.log(meta.title, "|", meta.links.actions.map((a) => a.label).join(" / "));
  async function run(href, label) {
    const r = await fetch(href.startsWith("http") ? href : SITE + href, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: kp.publicKey.toBase58() }) });
    const j = await r.json(); if (!r.ok) throw new Error(label + " " + JSON.stringify(j));
    const tx = Transaction.from(Buffer.from(j.transaction, "base64")); tx.partialSign(kp);
    const sig = await conn.sendRawTransaction(tx.serialize()); await conn.confirmTransaction(sig, "confirmed");
    console.log(label, "->", j.message, sig);
  }
  await run(meta.links.actions.find((a) => a.label.startsWith("Get")).href, "drip");
  await run(meta.links.actions[1].href, "bet NO $5");
  await run(meta.links.actions[2].href.replace("{amount}", "12"), "bet YES $12");
  const g2 = await (await fetch(`${SITE}/api/actions/bet/${pda}`)).json(); console.log("after:", g2.description.slice(0, 80));
  console.log("wallet SOL", (await conn.getBalance(kp.publicKey)) / 1e9);
})().catch((e) => { console.error(e); process.exit(1); });
