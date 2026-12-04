<p align="center">
  <img src="docs/logo.png" width="160" alt="Callout" />
</p>

# Callout

**Bet on any CT price call, right from the post.**

## What is Callout?

Crypto Twitter makes price calls all day: "SOL flips $75 this week", "BTC under $55k by Sunday". Nobody keeps score, and there is no way to put money on a call at the moment you read it.

Callout fixes that. Paste a post (or tag `@calloutmkt` under it) and Callout reads the asset, the price level and the deadline, then opens a **YES/NO prediction market on Solana** for that exact call. Anyone can bet from a plain link, with a wallet or with a free test wallet in the browser, and the market **settles itself from the on-chain Pyth price** when the deadline hits. No admin picks the winner.

> The post is the market. The deadline is the settlement. Pyth is the judge.

## How it works

1. **Post.** Someone calls a price on X. Paste the post link into [callout.up.railway.app](https://callout.up.railway.app) (or tag `@calloutmkt`). Callout parses it into a question Pyth can settle, like `SOL > $70 on 12/19 18:00 UTC?`, and shows you the opening odds before anything is created. Every field is editable.
2. **Market.** One click opens a real pm-AMM market on Solana at fair odds. It gets its own share page, `/b/<market>`, that works on a phone and unfurls on X with the question and odds. The odds move with every bet and are drawn as candles built from the on-chain swaps.
3. **Bet and settle.** Tap YES or NO. Connect Phantom, Solflare or Backpack, or use the built-in test wallet that holds 0 SOL, because gas is paid for you. At the deadline Pyth decides, the resolve transaction carries the exact price it used, and winners claim 1 USDC per share.

## Who it's for

- **CT readers** who want to back (or fade) a call the moment they see it, instead of screenshotting it for later.
- **Callers** who want their calls to count, with a public scoreboard. [Receipts](https://callout.up.railway.app/receipts) scores real calls against real prices, and each open call has a **Copy bet** button.
- **Builders** who want a working example of Solana Actions, Blinks, pm-AMM and Pyth settlement in one small app.

## Try it

Live site (Solana devnet, test money only): **[callout.up.railway.app](https://callout.up.railway.app)**

| Market | Bet (Blink page) |
| --- | --- |
| @rektcapital: BTC < $55k at 12/06 23:59 UTC? | [open](https://callout.up.railway.app/b/9xetUR29ByJgwZPg63UFhG9wyv1BxFUjokjxGVvZAB8L) |
| @KoroushAK: BTC < $50k at 12/17 14:59 UTC? | [open](https://callout.up.railway.app/b/2zPokcXuMSiAbZsHwLvwCDh2yPmKjm467dcu2jpxJRTx) |
| @CryptoTony__: BTC < $45k at 12/18 09:58 UTC? | [open](https://callout.up.railway.app/b/7DrbXrrFkwDyx7eQQrb3cXXy49tBfWPujBGytuM8hhft) |
| @mrbrown_nft: SOL > $70 at 12/19 18:00 UTC? (made in the demo video) | [open](https://callout.up.railway.app/b/Gbg8dbspHZLqtu5GVPZ4c8JEDbcuWjUboRAmWTd1GofJ) |

Pages on the site:

- `/` is the landing page. Paste an X post link (or type a call) and Callout reads the asset, the price and the date, prices it off Pyth, and opens the market.
- `/m/<market>` is the market page: a candlestick chart of the YES price (1m, 5m, 15m, 1h, built from the on-chain swaps), YES/NO in one tap with gas paid for you, and the on-chain proof.
- `/b/<market>` is the Blink page: a compact action card you can share, with the same candles. Connect Phantom, Solflare or Backpack (including mobile deep links), or bet with a test wallet in the browser.
- `/receipts` is the scoreboard. Real CT posts, real calls, checked against real prices. Open calls get **Copy bet** or **Open a market**.
- `/how` explains exactly how a market settles, including what is still trusted.
- `/actions.json` and `/api/actions/bet/<market>` are the Solana Action endpoints behind the Blink.

Built for the [Solana Perps & Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets). Markets run on [pm-AMM (Predict)](https://github.com/pm-amm) for the pm-AMM bounty: every Callout market is a pm-AMM market, and every bet is a pm-AMM swap.

## Demo

[![Callout demo video](docs/demo-thumb.png)](docs/demo/callout-demo-landscape.mp4)

**[Watch the 68 second demo](docs/demo/callout-demo-landscape.mp4)** (1920x1080), also as a [vertical cut](docs/demo/callout-demo-portrait.mp4) (1080x1920). It is recorded on the live site: paste a real CT post, read the parsed preview, open a real devnet market, bet from the Blink page with a test wallet that holds 0 SOL, watch the candles move, open Receipts and Copy bet, then see how Pyth settles it.

| Home | Market with candles |
| --- | --- |
| ![Home](docs/shot-home.png) | ![Market page with candlestick chart](docs/shot-market.png) |

| Blink page on a phone | Receipts |
| --- | --- |
| <img src="docs/shot-blink-mobile.png" width="300" alt="Blink page on mobile" /> | ![Receipts scoreboard](docs/shot-receipts.png) |

## Tag @calloutmkt

Reply [`@calloutmkt`](https://x.com/calloutmkt) under a price call on X. The bot fetches the parent post, Callout opens a market (or returns the existing one) and the bot replies with the Blink link. Devnet, test money only.

```
GET https://callout.up.railway.app/api/open?url=<x.com/status/url>&format=text
```

`format=text` returns one short reply line. Without it you get JSON (`ok`, `market`, `blink`, `page`, `question`, `deadline`, `reply`). Same-post or same-claim markets are reused, not opened twice. Assets whose Pyth feed is stale are refused with a friendly reply. The paste box on the site still works if you want to edit the date first.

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

Tag `@calloutmkt` under a price call (or paste the link on the site). Callout parses the asset, the direction, the strike and the deadline into a question Pyth can settle, like `SOL > $72 on 12/06 23:59 UTC?`. It opens a pm-AMM market at fair odds and replies with a Blink. The market lives on Solana from that moment on.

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
    X["X post / @calloutmkt mention"] --> Parse["lib/claim.cjs parser"]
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
| Blink page | First-party `/b/<market>` action card: wallet or test-wallet bet, candles, OG unfurl | `src/app/b`, `src/components/BlinkClient.tsx` |
| Odds chart | Candles of the YES price replayed from on-chain swaps (auto, 1m, 5m, 15m, 1h) | `src/components/CandleChart.tsx`, `src/app/api/markets/[pda]/trades` |
| Gasless bets | pm-AMM `swap` with the keeper as fee payer; the user only signs for their own mUSDC | `lib/chain.cjs`, `src/components/burner.ts` |
| Solana Actions | `actions.json`, bet, claim and faucet Actions, v2.4 headers, devnet CAIP id | `src/app/api/actions` |
| Keeper | Resolves due markets from Pyth, tops up test mUSDC, optionally polls X mentions | `lib/keeper.cjs` |
| X bot | Mention polling and reply drafts. Posts nothing unless `X_AUTO_REPLY=1` and OAuth keys are set | `lib/xbot.cjs` |
| Receipts | Hand-read calls scored on hourly candles, with a Copy bet button on open calls | `data/calls.json`, `scripts/build-receipts.py` |

### How a market settles

At the deadline the keeper (or anyone, via `/api/resolve/<market>`) reads the Pyth feed account for the asset. It takes the first price published at or after the deadline, compares it with the strike, and resolves YES or NO. The resolve tx memo is `callout:resolve:<market>:<ASSET>=<price>@<publishTime>:slot..:acct..:<side>`, so anyone can check the answer against the same account.

## Limits, plainly

- **The resolver is a key.** pm-AMM lets only the market authority resolve, so today that is the keeper. The rule is public and deterministic and every resolve carries its Pyth proof, but it is not trustless yet. Next: make the authority a PDA of a small program that reads the Pyth account itself.
- **Caller fee share is planned, not live.** pm-AMM sends half the 2% fee to the market creator. Today that is the keeper; routing it to the caller needs the PDA authority above.
- **X unfurl.** Share the `/b/<market>` link. It carries a `summary_large_image` card (question + odds). Inline Blink rendering inside the X feed still needs Dialect registry approval (email hello@dialect.to) and a Blink-capable extension; Phantom has dropped Blink rendering.
- **dial.to.** The usual interstitial (`https://dial.to/?action=solana-action:<action-url>&cluster=devnet`) is currently down — Vercel returns `DEPLOYMENT_PAUSED` for the whole dial.to deployment (any URL, including the homepage). The Action API itself is fine. Callout’s own `/b/<market>` page is the working Blink.
- **Price calls only.** "ETH looks weak" isn't a call. No number and no direction, no market.
- **Hidden demo markets.** Seven extra SOL > $70 markets opened while recording the demo are hidden from the home board (see `lib/hidden-markets.json`). Their `/m/` and `/b/` links still work, and the keeper can still settle them.
- **Devnet.** All money is test mUSDC.

## License

MIT
