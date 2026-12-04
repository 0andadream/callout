<p align="center">
  <img src="docs/logo.png" width="160" alt="Callout" />
</p>

# Callout

**CT talks. Now it pays.**

Every "SOL to 100 by Friday" on your timeline becomes a live YES/NO market on Solana. Bet from the post. Pyth settles it at the deadline.

## Demo

[![Callout market page: SOL above $72 by Sunday, YES 25% / NO 75%, a gasless test wallet holding YES shares](docs/05-bet-yes.png)](https://callout.up.railway.app)

Live site (devnet, test money only): [https://callout.up.railway.app](https://callout.up.railway.app)

- `/` is the landing page. Paste an X post link (or type a call) and Callout reads the asset, the price and the date, prices it off Pyth, and opens the market.
- `/m/<market>` is the market page: odds over time, YES/NO in one tap with gas paid for you, and the on-chain proof.
- `/b/<market>` is the Blink: a compact action card you can share. Connect Phantom, Solflare or Backpack (including mobile deep links), or bet with a test wallet in the browser.
- `/receipts` is the scoreboard. Real CT posts, real calls, checked against real prices. Open calls get a button to open a market on them.
- `/how` explains exactly how a market settles, including what is still trusted.
- `/actions.json` and `/api/actions/bet/<market>` are the Solana Action endpoints behind the Blink.

Built for the [Solana Perps & Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets). Markets run on [pm-AMM (Predict)](https://github.com/pm-amm) for the pm-AMM bounty: every Callout market is a pm-AMM market, and every bet is a pm-AMM swap.

## Quickstart

Node.js 22.

```bash
npm install
npm run build
KEEPER_FILE=./keys/devnet-keeper.json RPC_URL=https://api.devnet.solana.com SOLANA_CLUSTER=devnet npm start
```

That serves [http://localhost:3000](http://localhost:3000) and boots the keeper in the same process. The keeper is a throwaway devnet keypair. It needs a little devnet SOL for rent and fees, and it tops itself up with test mUSDC from the pm-AMM faucet every hour.

Nothing in this repo touches mainnet. All money is devnet mUSDC (`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`).

## What a judge runs

On the live site:

1. Open [callout.up.railway.app](https://callout.up.railway.app), paste a price call ("$SOL to 72 by sunday" works, so does an `x.com/.../status/...` link).
2. Confirm the preview reads it right: asset, above/below, strike, deadline, Pyth spot, and the opening odds. Every field is editable.
3. Hit **Open the market**. You get the market address, the create tx, and a suggested reply with the Blink link.
4. On the market page, tap **YES** or **NO**. A test wallet is made in your browser and funded with 50 mUSDC. It holds 0 SOL; the keeper pays the fee, you sign for your own mUSDC.
5. Tap **Open Blink** (or share `/b/<market>`) to get the action card. On a phone, connect a wallet or use the test-wallet path. The same link unfurls on X with the question and odds.
6. After the deadline, anyone can press **Settle now** (or wait for the keeper). The resolve tx carries a memo with the Pyth price, publish time, slot and feed account it used.
7. Winners press **Claim**: 1 mUSDC per winning share.
8. Open `/receipts`.

Locally, with no devnet SOL, the same flow runs against a localnet clone of devnet:

```bash
solana-test-validator --reset --url devnet \
  --clone-upgradeable-program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y \
  --clone-upgradeable-program metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s
# make a local mock USDC mint, fund a keeper with it, then:
RPC_URL=http://127.0.0.1:8899 SOLANA_CLUSTER=localnet USDC_MINT=<mint> KEEPER_FILE=<keeper.json> node scripts/e2e.cjs
```

`scripts/e2e.cjs` creates a market, drips a fresh 0-SOL wallet, places a gasless bet, waits for the deadline, resolves and claims. `scripts/blink-sim.cjs` walks the Action GET and POST the way a Blink client does.

## The problem

CT makes price calls all day. "BTC $100k by end of month." "SOL flips 75 this week." Nobody keeps score, and there is no way to put money on a call at the moment you read it. Prediction markets exist, but someone has to list the market first, and by then the post is gone from the feed.

## What Callout does

Reply `@callout` under a price call (or paste the link on the site). Callout parses the asset, the direction, the strike and the deadline into a question Pyth can settle, like `SOL > $72 on 12/06 23:59 UTC?`. It opens a pm-AMM market at fair odds and replies with a Blink. The market lives on Solana from that moment on.

> The post is the market. The deadline is the settlement. Pyth is the judge.

Receipts turns the same parser on CT's own history. We pulled real posts from 17 accounts (X API, Sep 1 to Dec 4 2026), read every dated price call by hand, and scored them. A call is a **hit** if price touched the target before the deadline. Undated calls get 14 days.

| Caller | Record | Note |
| --- | --- | --- |
| @rektcapital | 1/1 | BTC < $53.8k (hit $50,001). Open: BTC < $55k by Dec 6 |
| @lochie_sol | 1/2 | BTC < $80k hit, BTC > $91k missed |
| @CryptoKaleo | 0/5 | $85k and $100k targets, all missed |
| @CryptoMichNL | 0/2 | $82.7k and $70k, missed |
| @CryptoTony__ | open | BTC < $45k by Dec 18 |
| @KoroushAK | open | BTC < $50k by Dec 17 |

The other 11 scanned accounts had no dated price target in the window, so they are listed but not scored. **Partial scoring, labelled on the page:** past calls are checked on Coinbase hourly highs and lows, because Pyth's history API now needs a key. Live Callout markets settle on Pyth.

## Architecture

```mermaid
flowchart TB
    X["X post / @callout mention"] --> Parse["lib/claim.cjs parser"]
    Paste["paste box on /"] --> Parse
    Pyth["Pyth PriceUpdateV2 accounts (Solana mainnet)"] --> Odds["fair odds + spot"]
    Parse --> Odds
    Odds --> Create["lib/callout.cjs createFromClaim"]
    Create --> PM["pm-AMM program (devnet)"]
    PM --> Blink["Solana Action /api/actions/bet/*"]
    Blink --> Bet["gasless swap: keeper pays fee, user signs"]
    Keeper["lib/keeper.cjs every 20s"] --> Pyth
    Keeper --> Resolve["resolve with Pyth memo"]
    Resolve --> PM
```

| Piece | What it does | Where |
| --- | --- | --- |
| Parser | Asset aliases and $cashtags, strike, up/down wording, deadlines ("by friday", "eom", "Dec 6", "in 3d"). Defaults to 7 days and says so | `lib/claim.cjs` |
| Post reader | Public post text and author via fxtwitter. No X key needed for the paste flow | `lib/callout.cjs` |
| Pyth reader | Reads Pyth push-feed `PriceUpdateV2` accounts straight from Solana. No API key. Refuses feeds older than 6h | `lib/pyth.cjs`, `lib/feedmap.json` |
| Opening odds | `P = Φ(±ln(S/K) / (σ√T))`, σ per asset, clamped 3–97% | `lib/claim.cjs` |
| Markets | pm-AMM `initializeMarket` + `depositLiquidity`, seeded with 100 mUSDC, with a memo tying the market to the post | `lib/chain.cjs` |
| Gasless bets | pm-AMM `swap` with the keeper as fee payer; the user only signs for their own mUSDC | `lib/chain.cjs`, `src/components/burner.ts` |
| Solana Actions | `actions.json`, bet, claim and faucet Actions, v2.4 headers, devnet CAIP id | `src/app/api/actions` |
| Keeper | Resolves due markets from Pyth, tops up test mUSDC, optionally polls X mentions | `lib/keeper.cjs` |
| X bot | Mention polling and reply drafts. Posts nothing unless `X_AUTO_REPLY=1` and OAuth keys are set | `lib/xbot.cjs` |
| Receipts | Hand-read calls scored on hourly candles | `data/calls.json`, `scripts/build-receipts.py` |

### How a market settles

At the deadline the keeper (or anyone, via `/api/resolve/<market>`) reads the Pyth feed account for the asset. It takes the first price published at or after the deadline, compares it with the strike, and resolves YES or NO. The resolve tx memo is `callout:resolve:<market>:<ASSET>=<price>@<publishTime>:slot..:acct..:<side>`, so anyone can check the answer against the same account.

## Limits, plainly

- **The resolver is a key.** pm-AMM lets only the market authority resolve, so today that is the keeper. The rule is public and deterministic and every resolve carries its Pyth proof, but it is not trustless yet. Next: make the authority a PDA of a small program that reads the Pyth account itself.
- **Caller fee share is planned, not live.** pm-AMM sends half the 2% fee to the market creator. Today that is the keeper; routing it to the caller needs the PDA authority above.
- **X unfurl.** Share the `/b/<market>` link. It carries a `summary_large_image` card (question + odds). Inline Blink rendering inside the X feed still needs Dialect registry approval (email hello@dialect.to) and a Blink-capable extension; Phantom has dropped Blink rendering.
- **dial.to.** The usual interstitial (`https://dial.to/?action=solana-action:<action-url>&cluster=devnet`) is currently down — Vercel returns `DEPLOYMENT_PAUSED` for the whole dial.to deployment (any URL, including the homepage). The Action API itself is fine. Callout’s own `/b/<market>` page is the working Blink.
- **Price calls only.** "ETH looks weak" isn't a call. No number and no direction, no market.
- **Devnet.** All money is test mUSDC.

## License

MIT
