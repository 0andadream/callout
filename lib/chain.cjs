// All Solana work for Callout: create pm-AMM markets, build gasless bet txs,
// resolve markets from Pyth. CommonJS on purpose (@anchor-lang/core is CJS).
const fs = require("fs");
const bs58 = require("bs58").default || require("bs58");
const {
  Connection, Keypair, PublicKey, Transaction, ComputeBudgetProgram, TransactionInstruction,
} = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const {
  getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} = require("@solana/spl-token");
const { PmAmmClient, PROTOCOL_DAO } = require("@pm-amm/sdk");
const { i80f48ToNumber, capitalPhi, phi, phiInv } = require("@pm-amm/sdk/math");

const CLUSTER = process.env.SOLANA_CLUSTER || "devnet";
const IS_MAINNET = /^mainnet/.test(CLUSTER);
const noFreeMoney = () => { if (IS_MAINNET) throw new Error("Test-money drips are off on mainnet."); };
const RPC = process.env.RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey(process.env.PM_AMM_PROGRAM || "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey(process.env.USDC_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const DECIMALS = 6;

function loadKeeper() {
  const raw = process.env.KEEPER_SECRET;
  if (raw) {
    const s = raw.trim();
    return Keypair.fromSecretKey(s.startsWith("[") ? Uint8Array.from(JSON.parse(s)) : bs58.decode(s));
  }
  const file = process.env.KEEPER_FILE || "/workspace/callout/keys/devnet-keeper.json";
  if (fs.existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  return null;
}

let _ctx;
function ctx() {
  if (_ctx) return _ctx;
  const connection = new Connection(RPC, "confirmed");
  const keeper = loadKeeper();
  const signer = keeper || Keypair.generate(); // read-only mode if no keeper
  const provider = new AnchorProvider(connection, new Wallet(signer), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  _ctx = { connection, keeper, client };
  return _ctx;
}

const cu = (units) => ComputeBudgetProgram.setComputeUnitLimit({ units });
const memoIx = (text, signers = []) =>
  new TransactionInstruction({ programId: MEMO, keys: signers.map((p) => ({ pubkey: p, isSigner: true, isWritable: false })), data: Buffer.from(text, "utf8") });

async function sendKeeper(ixs) {
  const { connection, keeper } = ctx();
  if (!keeper) throw new Error("keeper key not configured");
  const tx = new Transaction().add(...ixs);
  tx.feePayer = keeper.publicKey;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.sign(keeper);
  const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}

function randomId() {
  return Math.floor(Math.random() * 2 ** 47) + 1;
}

/** Create a pm-AMM binary market owned by the keeper, seeded with liquidity. */
async function createMarket({ name, endTs, initialPriceBps, depositUsdc, memo }) {
  const { client, keeper } = ctx();
  if (!keeper) throw new Error("keeper key not configured");
  const marketId = randomId();
  const market = client.marketPda(marketId);
  const ixs = [cu(1_400_000)];
  ixs.push(await client.ix.initializeMarket({ authority: keeper.publicKey, marketId, endTs, name, initialPriceBps, collateralMint: USDC_MINT }));
  ixs.push(createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, getAssociatedTokenAddressSync(USDC_MINT, keeper.publicKey), keeper.publicKey, USDC_MINT));
  ixs.push(await client.ix.depositLiquidity({ signer: keeper.publicKey, market, amount: Math.floor(depositUsdc * 1e6), collateralMint: USDC_MINT }));
  if (memo) ixs.push(memoIx(memo.slice(0, 500)));
  const signature = await sendKeeper(ixs);
  return { marketId, market: market.toBase58(), signature };
}

// ---- market state & exact quotes (ported from pm-amm-helpers.ts, 2% fee included) ----
function marketState(m, now = Math.floor(Date.now() / 1000)) {
  const endTs = Number(m.endTs);
  const lZero = i80f48ToNumber(m.lZero);
  const secondsLeft = Math.max(endTs - now, 0);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - Number(m.lastAccrualTs), 1));
  const scale = lLast > 0 ? lEff / lLast : 0;
  const x = i80f48ToNumber(m.reserveYes) * scale;
  const y = i80f48ToNumber(m.reserveNo) * scale;
  const winner = m.winningSide === 1 ? "yes" : m.winningSide === 2 ? "no" : null;
  const price = winner ? (winner === "yes" ? 1 : 0) : lEff > 0 ? capitalPhi((y - x) / lEff) : 0.5;
  return { x, y, lEff, price, endTs, secondsLeft, expired: secondsLeft === 0, resolved: !!m.resolved, winner };
}
const base = (u) => u * capitalPhi(u) + phi(u);
function solveU(f, target, increasing) {
  let lo = -40, hi = 40;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; const v = f(mid); if (increasing ? v < target : v > target) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const xFromY = (y, L) => y - L * solveU(base, y / L, true);
const yFromX = (x, L) => x + solveU((v) => base(v) - v, x / L, false) * L;
function quoteBuy(m, side, amountInRaw) {
  const s = marketState(m);
  if (s.resolved || s.expired) throw new Error("market is closed");
  const fee = Math.floor((amountInRaw * 200) / 10_000);
  const dIn = amountInRaw - fee;
  const gross = side === "yes" ? dIn + (s.x - xFromY(s.y + dIn, s.lEff)) : dIn + (s.y - yFromX(s.x + dIn, s.lEff));
  return { out: Math.max(Math.floor(gross), 0), fee, state: s };
}

async function fetchMarket(market) {
  const { client } = ctx();
  return client.fetchMarket(new PublicKey(market));
}

async function fetchMarkets(pdas) {
  const { client } = ctx();
  const accts = await client.program.account.market.fetchMultiple(pdas.map((p) => new PublicKey(p)));
  return accts;
}

function summarize(m) {
  if (!m) return null;
  const st = marketState(m);
  return { secondsLeft: st.secondsLeft,
    authority: m.authority.toBase58(), name: Buffer.from(m.name).toString('utf8').replace(/\0+$/, ''), endTs: Number(m.endTs), startTs: Number(m.startTs),
    resolved: !!m.resolved, winningSide: m.winningSide, yesPrice: st.price, expired: st.expired,
    yesMint: m.yesMint.toBase58(), noMint: m.noMint.toBase58(), vault: m.vault.toBase58(),
  };
}

/**
 * Build a gasless bet: the keeper pays the fee and any token-account rent, the
 * user signs only to spend their own mUSDC. Returned partially signed (keeper).
 */
async function buildBetTx({ user, market, side, amountUsdc, slippageBps = 300, memo }) {
  const { client, connection, keeper } = ctx();
  if (!keeper) throw new Error("keeper key not configured");
  const userPk = new PublicKey(user);
  const marketPk = new PublicKey(market);
  const m = await client.fetchMarket(marketPk);
  if (!m) throw new Error("market not found");
  const amountIn = Math.floor(amountUsdc * 1e6);
  const q = quoteBuy(m, side, amountIn);
  const st = q.state, out = q.out;
  const minOut = Math.floor(out * (1 - slippageBps / 10_000));
  const yesMint = m.yesMint, noMint = m.noMint;
  const pay = keeper.publicKey;
  const ixs = [cu(1_400_000)];
  for (const mint of [yesMint, noMint]) ixs.push(createAssociatedTokenAccountIdempotentInstruction(pay, getAssociatedTokenAddressSync(mint, userPk), userPk, mint));
  ixs.push(createAssociatedTokenAccountIdempotentInstruction(pay, getAssociatedTokenAddressSync(USDC_MINT, PROTOCOL_DAO, true), PROTOCOL_DAO, USDC_MINT));
  ixs.push(createAssociatedTokenAccountIdempotentInstruction(pay, getAssociatedTokenAddressSync(USDC_MINT, m.authority, true), m.authority, USDC_MINT));
  ixs.push(await client.ix.swap({ signer: userPk, market: marketPk, direction: side === "yes" ? "usdcToYes" : "usdcToNo", amountIn, minOutput: minOut, creatorAuthority: m.authority, collateralMint: USDC_MINT }));
  if (memo) ixs.push(memoIx(memo));
  const tx = new Transaction().add(...ixs);
  tx.feePayer = pay;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  tx.partialSign(keeper);
  return { tx, expectedShares: out / 1e6, minShares: minOut / 1e6, price: st.price };
}

/** Gasless test-money drip: keeper sends mUSDC; the user co-signs a memo. */
async function buildDripTx({ user, amountUsdc = 50 }) {
  noFreeMoney();
  const { connection, keeper } = ctx();
  const userPk = new PublicKey(user);
  const from = getAssociatedTokenAddressSync(USDC_MINT, keeper.publicKey);
  const to = getAssociatedTokenAddressSync(USDC_MINT, userPk);
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, to, userPk, USDC_MINT),
    createTransferCheckedInstruction(from, USDC_MINT, to, keeper.publicKey, Math.floor(amountUsdc * 1e6), DECIMALS),
    memoIx("callout: test mUSDC drip", [userPk]),
  );
  tx.feePayer = keeper.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  tx.partialSign(keeper);
  return tx;
}

/** Keeper-signed drip, no user signature (used for in-site burner wallets). */
async function dripDirect({ user, amountUsdc = 50 }) {
  noFreeMoney();
  const { keeper } = ctx();
  const userPk = new PublicKey(user);
  const from = getAssociatedTokenAddressSync(USDC_MINT, keeper.publicKey);
  const to = getAssociatedTokenAddressSync(USDC_MINT, userPk);
  return sendKeeper([
    createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, to, userPk, USDC_MINT),
    createTransferCheckedInstruction(from, USDC_MINT, to, keeper.publicKey, Math.floor(amountUsdc * 1e6), DECIMALS),
  ]);
}

/** Gasless claim of winnings for a user (user signs, keeper pays). */
async function buildClaimTx({ user, market }) {
  const { client, connection, keeper } = ctx();
  const userPk = new PublicKey(user);
  const marketPk = new PublicKey(market);
  const m = await client.fetchMarket(marketPk);
  const ixs = [cu(1_400_000)];
  for (const mint of [m.yesMint, m.noMint, USDC_MINT]) ixs.push(createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, getAssociatedTokenAddressSync(mint, userPk), userPk, mint));
  ixs.push(await client.ix.claimWinnings({ signer: userPk, market: marketPk, collateralMint: USDC_MINT }));
  const tx = new Transaction().add(...ixs);
  tx.feePayer = keeper.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  tx.partialSign(keeper);
  return tx;
}

/** Co-sign + submit a tx the user already signed (burner flow). */
async function submitSigned(base64) {
  const { connection } = ctx();
  const raw = Buffer.from(base64, "base64");
  const sig = await connection.sendRawTransaction(raw, { skipPreflight: false });
  const bh = await connection.getLatestBlockhash("confirmed");
  await connection.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  return sig;
}

async function resolveMarket(market, side, memo) {
  const { client, keeper } = ctx();
  const ixs = [cu(400_000), await client.ix.resolveMarket({ signer: keeper.publicKey, market: new PublicKey(market), side })];
  if (memo) ixs.push(memoIx(memo.slice(0, 500)));
  return sendKeeper(ixs);
}

async function balances(owner, mints = []) {
  const { connection } = ctx();
  const pk = new PublicKey(owner);
  const atas = [USDC_MINT, ...mints.map((m) => new PublicKey(m))].map((m) => getAssociatedTokenAddressSync(m, pk, true));
  const infos = await connection.getMultipleParsedAccounts(atas);
  const vals = infos.value.map((i) => (i && i.data && i.data.parsed ? Number(i.data.parsed.info.tokenAmount.uiAmount) : 0));
  const sol = await connection.getBalance(pk);
  return { sol: sol / 1e9, usdc: vals[0], tokens: vals.slice(1) };
}

const explorer = (kind, id) => `https://solscan.io/${kind}/${id}${CLUSTER === "mainnet" ? "" : CLUSTER === "devnet" ? "?cluster=devnet" : "?cluster=custom&customUrl=" + encodeURIComponent(RPC)}`;


/** On-chain swap history for a market, replayed through the same pm-AMM math. */
const _swapCache = new Map(); // market -> { sigs, trades, seed, at }
function reservesFromPrice(price, lEff) {
  const u = phiInv(price);
  const x = lEff * (u * price + phi(u) - u);
  const y = lEff * (u * price + phi(u));
  return { x, y };
}
function keysOf(tx) {
  const msg = tx.transaction.message;
  const keys = (msg.staticAccountKeys || msg.accountKeys).map((k) => (k.toBase58 ? k.toBase58() : String(k)));
  const loaded = tx.meta && tx.meta.loadedAddresses;
  if (loaded) {
    for (const k of (loaded.writable || [])) keys.push(k.toBase58 ? k.toBase58() : String(k));
    for (const k of (loaded.readonly || [])) keys.push(k.toBase58 ? k.toBase58() : String(k));
  }
  return keys;
}
async function fetchSwapHistory(market) {
  const { connection, client } = ctx();
  const marketPk = new PublicKey(market);
  const sigs = [];
  let before;
  for (let n = 0; n < 10; n++) {
    const page = await connection.getSignaturesForAddress(marketPk, { limit: 1000, before });
    sigs.push(...page);
    if (page.length < 1000) break;
    before = page[page.length - 1].signature;
  }
  const sigList = sigs.map((s) => s.signature);
  const hit = _swapCache.get(market);
  const m = await fetchMarket(market);
  if (!m) throw new Error("market not found");
  if (hit && hit.sigs.length === sigList.length && hit.sigs[0] === sigList[0]) {
    return { ...hit, yes: summarize(m).yesPrice, at: Date.now() };
  }
  const lZero = i80f48ToNumber(m.lZero);
  const endTs = Number(m.endTs);
  const init = m.initialPriceBps / 10000;
  const program = PROGRAM_ID.toBase58();
  const chronological = [...sigs].reverse();

  const txs = [];
  for (let i = 0; i < chronological.length; i += 25) {
    const chunk = chronological.slice(i, i + 25);
    const got = await Promise.all(chunk.map((g) => connection.getTransaction(g.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" })));
    txs.push(...got.map((tx, j) => ({ tx, sig: chunk[j].signature })));
  }

  let sim = null, seed = null;
  const trades = [];
  for (const { tx, sig } of txs) {
    if (!tx || !tx.blockTime) continue;
    const t = tx.blockTime;
    const keys = keysOf(tx);
    const compiled = tx.transaction.message.compiledInstructions || tx.transaction.message.instructions || [];
    for (const ix of compiled) {
      if (keys[ix.programIdIndex] !== program) continue;
      const raw = ix.data;
      const data = Buffer.isBuffer(raw) ? raw : Buffer.from(typeof raw === "string" ? (require("bs58").default || require("bs58")).decode(raw) : raw);
      let dec;
      try { dec = client.program.coder.instruction.decode(data); } catch { continue; }
      if (!dec) continue;
      if (dec.name === "depositLiquidity") {
        const lEff = lZero * Math.sqrt(Math.max(endTs - t, 1));
        const { x, y } = reservesFromPrice(init, lEff);
        sim = { x, y, lastAccrualTs: t, lZero, endTs };
        seed = { t, yes: capitalPhi((y - x) / lEff), amount: Number(dec.data.amount) / 1e6, sig };
      }
      if (dec.name === "swap" && sim) {
        const dir = Object.keys(dec.data.direction)[0];
        const amountIn = Number(dec.data.amountIn);
        const lEff = lZero * Math.sqrt(Math.max(endTs - t, 1));
        const lLast = lZero * Math.sqrt(Math.max(endTs - sim.lastAccrualTs, 1));
        const scale = lLast > 0 ? lEff / lLast : 0;
        let x = sim.x * scale, y = sim.y * scale;
        const fee = Math.floor((amountIn * 200) / 10_000);
        const dIn = amountIn - fee;
        if (dir === "usdcToYes") { y = y + dIn; x = xFromY(y, lEff); }
        else if (dir === "usdcToNo") { x = x + dIn; y = yFromX(x, lEff); }
        else continue; // sell / switch sides can be added later
        sim = { x, y, lastAccrualTs: t, lZero, endTs };
        const yes = capitalPhi((y - x) / lEff);
        const side = dir === "usdcToYes" ? "yes" : dir === "usdcToNo" ? "no" : dir;
        trades.push({ t, yes, amount: amountIn / 1e6, side, sig });
      }
    }
  }
  if (!seed) {
    const created = Number(m.startTs) || (trades[0] ? trades[0].t : Math.floor(Date.now() / 1000));
    seed = { t: created, yes: init, amount: 0, sig: null };
  }
  const rec = { seed, trades, sigs: sigList, at: Date.now(), yes: summarize(m).yesPrice, endTs };
  _swapCache.set(market, rec);
  return rec;
}

module.exports = {
  CLUSTER, RPC, PROGRAM_ID, USDC_MINT, ctx, createMarket, fetchMarket, fetchMarkets, summarize, marketState, quoteBuy,
  buildBetTx, buildDripTx, dripDirect, buildClaimTx, submitSigned, resolveMarket, balances, explorer, sendKeeper, fetchSwapHistory,
};
