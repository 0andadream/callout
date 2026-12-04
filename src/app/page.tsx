"use client";
import { useEffect, useState } from "react";
import MarketCard from "@/components/MarketCard";

const EXAMPLES = ["$SOL to 75 by sunday", "BTC flips 55k this week", "ETH dumps to $1,400 by end of month", "$JUP 0.30 in 7 days"];

export default function Home() {
  const [url, setUrl] = useState("");
  const [pv, setPv] = useState<any>(null);
  const [claim, setClaim] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<any>(null);
  const [markets, setMarkets] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const u = q.get("u");
    if (u) {
      setUrl(u);
      preview(u).then((j: any) => {
        if (!j || !q.get("asset")) return;
        fetch("/api/prices").then((r) => r.json()).then((p) => {
          const a = q.get("asset")!;
          setErr("");
          setClaim({ ok: true, asset: a, direction: q.get("dir") || "above", strike: Number(q.get("strike")), deadline: Number(q.get("deadline")), spot: p.prices?.[a]?.price, fair: 0.5 });
        });
      });
    }
  }, []);
  useEffect(() => {
    const load = () => { fetch("/api/markets").then((r) => r.json()).then((j) => setMarkets(j.markets || [])); fetch("/api/stats").then((r) => r.json()).then(setStats); };
    load(); const t = setInterval(load, 20000); return () => clearInterval(t);
  }, []);

  async function preview(input?: string) {
    const v = (input ?? url).trim(); if (!v) return;
    setErr(""); setMade(null); setBusy(true); setPv(null);
    const isUrl = /^https?:\/\//.test(v) || /^\d{10,}$/.test(v);
    const r = await fetch("/api/callout/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isUrl ? { url: v } : { text: v }) });
    const j = await r.json(); setBusy(false);
    if (j.error) { setErr(j.error); return null; }
    setPv(j); setClaim(j.claim.ok ? j.claim : null);
    if (!j.claim.ok) setErr(j.claim.reason);
    return j;
  }
  async function create() {
    setBusy(true); setErr("");
    const r = await fetch("/api/callout/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: pv.post.url, text: pv.post.text, claim }) });
    const j = await r.json(); setBusy(false);
    if (j.error) return setErr(j.error);
    setMade(j); setMarkets((ms) => [j.market, ...ms.filter((m) => m.pda !== j.market.pda)]);
  }
  const dl = claim ? new Date(claim.deadline * 1000) : null;

  return (
    <main>
      <section className="hero">
        <div className="pill" style={{ display: "inline-block", marginBottom: 18 }}>reply <span style={{ color: "var(--lime)" }}>@callout</span> under any price call</div>
        <h1>CT talks.<br /><em>Now it pays.</em></h1>
        <p>Every “SOL to 100 by Friday” on your timeline becomes a live prediction market on Solana. Bet YES or NO from the post. Pyth settles it at the deadline. No admin, no order book.</p>
        <div className="paste">
          <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && preview()} placeholder="paste an X post link, or type a call" />
          <button className="btn" disabled={busy} onClick={() => preview()}>{busy ? "reading…" : "Call it out"}</button>
        </div>
        <div className="chips">{EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => { setUrl(e); preview(e); }}>{e}</button>)}</div>
        {err && <div className="err">{err}</div>}
      </section>

      {pv && claim && !made && (
        <section className="card" style={{ marginBottom: 20 }}>
          {pv.post.author && (
            <div className="tweet" style={{ marginBottom: 16 }}>
              <img src={pv.post.author.avatar} alt="" />
              <div><span className="h">{pv.post.author.name}</span> <span className="u">@{pv.post.author.handle}</span><div className="t">{pv.post.text}</div></div>
            </div>
          )}
          <div className="mono" style={{ color: "var(--mute)", fontSize: 13 }}>we read it as</div>
          <div className="q">{claim.asset} {claim.direction === "above" ? "above" : "below"} {claim.strikeText} by {dl!.toUTCString().slice(0, 22)} UTC</div>
          <div className="row" style={{ margin: "14px 0" }}>
            <label className="field">asset<select value={claim.asset} onChange={(e) => setClaim({ ...claim, asset: e.target.value })}>{pv.supported.map((a: string) => <option key={a}>{a}</option>)}</select></label>
            <label className="field">side<select value={claim.direction} onChange={(e) => setClaim({ ...claim, direction: e.target.value })}><option value="above">above</option><option value="below">below</option></select></label>
            <label className="field">strike ($)<input type="number" value={claim.strike} onChange={(e) => setClaim({ ...claim, strike: Number(e.target.value) })} style={{ width: 130 }} /></label>
            <label className="field">deadline (UTC)<input type="datetime-local" value={dl!.toISOString().slice(0, 16)} onChange={(e) => setClaim({ ...claim, deadline: Math.floor(Date.parse(e.target.value + ":00Z") / 1000) })} /></label>
          </div>
          <div className="kv" style={{ marginBottom: 16 }}>
            <span>Pyth now</span><b>{claim.asset} ${Number(claim.spot).toPrecision(6)} (on-chain push feed)</b>
            <span>opening odds</span><b>YES {Math.round(claim.fair * 100)}% (Gaussian fair value, same model as pm-AMM)</b>
            <span>settles</span><b>Pyth {claim.asset}/USD price read on Solana at the deadline</b>
            {claim.deadlineDefaulted && <><span>note</span><b>no date in the post, so we used 7 days. Edit it above.</b></>}
          </div>
          <button className="btn" disabled={busy} onClick={create}>{busy ? "opening market on Solana…" : "Open the market"}</button>
        </section>
      )}

      {made && (
        <section className="card" style={{ marginBottom: 20, borderColor: "var(--lime)" }}>
          <div className="ok">{made.existing ? "market already exists for this call" : "market is live on Solana"}</div>
          <div className="q">{made.market.question}</div>
          <div className="row" style={{ margin: "12px 0" }}>
            <a className="btn" href={`/m/${made.market.pda}`}>Open market</a>
            <a className="btn ghost" href={made.market.blink} target="_blank">Blink</a>
            <a className="btn ghost" href={`https://solscan.io/tx/${made.market.createSig}?cluster=devnet`} target="_blank">tx</a>
          </div>
          <div className="mono" style={{ color: "var(--mute)", fontSize: 12, margin: "10px 0 6px" }}>suggested reply (post it yourself under the call)</div>
          <textarea className="reply" readOnly value={made.replyText} />
        </section>
      )}

      <section className="how">
        <div className="card"><div className="n">01</div><h3>Someone calls it</h3><p>“SOL to 100 by Friday.” Reply @callout, or paste the post here.</p></div>
        <div className="card"><div className="n">02</div><h3>It becomes a market</h3><p>Asset, price and date are read off the post. A pm-AMM market opens on Solana at fair odds from Pyth.</p></div>
        <div className="card"><div className="n">03</div><h3>Bet from the feed</h3><p>The reply carries a Blink. YES or NO in one tap, gas paid for you.</p></div>
        <div className="card"><div className="n">04</div><h3>Pyth settles it</h3><p>At the deadline the on-chain Pyth price decides. Winners claim 1 USDC a share.</p></div>
      </section>

      <div className="section-h" id="markets">Live callouts {stats && <span className="pill">{stats.markets} markets · {stats.bets} bets · {stats.traders} traders</span>}</div>
      <div className="grid">{markets.map((m) => <MarketCard key={m.pda} m={m} />)}</div>
      {!markets.length && <div className="mono" style={{ color: "var(--mute)" }}>No markets yet. Paste a call above.</div>}
    </main>
  );
}
