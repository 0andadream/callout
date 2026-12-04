import { chain } from "@/lib/server";
export const metadata = { title: "How Callout settles · Callout" };
export default function How() {
  return (
    <main>
      <section className="hero"><h1>How it settles.</h1></section>
      <div className="prose">
        <p><b>Tag @calloutmkt.</b> Reply <span className="mono">@calloutmkt</span> under a price call on X. A bot fetches the parent post, Callout opens a market (or returns the existing one) and replies with the Blink link. You can also paste the post at the site, or hit <span className="mono">/api/open?url=&lt;post&gt;&amp;format=text</span> yourself. Devnet, test money only.</p>
        <p><b>The market.</b> Each call is a binary market on the open pm-AMM engine by Predict (program <span className="mono">{chain.PROGRAM_ID.toBase58()}</span>). Liquidity follows Paradigm’s dynamic pm-AMM, so there’s no order book and odds move with every bet. Opening odds are the fair value under the same Gaussian model, using the live Pyth price.</p>
        <p><b>The rule.</b> Every market is fixed at creation: asset, strike, above/below, deadline, and the Pyth price account. It’s written into the create transaction’s memo, so it can’t be changed later.</p>
        <p><b>The oracle.</b> At the deadline the Callout keeper reads the Pyth push-feed account for that asset on Solana (a PriceUpdateV2 account owned by Pyth’s receiver program) and settles YES if the price beats the strike. It writes the price, publish time and account into the settlement transaction’s memo. Anyone can trigger settlement, and anyone can check it against the Pyth account.</p>
        <p><b>What’s not trustless yet.</b> On pm-AMM, the market creator is the only key that can call resolve. Today that’s the Callout keeper key, which follows the rule above. The next step is an on-chain resolver program that owns the markets as a PDA and checks the Pyth account itself, so nobody holds a resolve key.</p>
        <p><b>Fees.</b> pm-AMM takes 2% of the USDC leg. Half goes to the protocol, half to the market creator. Callout sets the caller’s share aside from the creator half.</p>
        <p><b>Gas.</b> Callout pays the network fee and token-account rent, so you can bet with a wallet holding zero SOL.</p>
      </div>
    </main>
  );
}
