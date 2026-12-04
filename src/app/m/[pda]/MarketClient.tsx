"use client";
import { useEffect, useMemo, useState } from "react";
import { timeLeft } from "@/components/MarketCard";

export default function MarketClient({ pda }: { pda: string }) {
  const [d, setD] = useState<any>(null);
  const [w, setW] = useState<any>(null);
  const [kp, setKp] = useState<any>(null);
  const [amt, setAmt] = useState(5);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [now, setNow] = useState(Date.now());
  const [price, setPrice] = useState<any>(null);

  const load = () => fetch(`/api/markets/${pda}`).then((r) => r.json()).then(setD);
  useEffect(() => { load(); const t = setInterval(load, 15000); const c = setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(t); clearInterval(c); }; }, [pda]);
  useEffect(() => { import("@/components/burner").then((b) => setKp(b.getBurner())); }, []);
  const m = d?.market;
  const refreshWallet = async () => {
    if (!kp || !m) return;
    const j = await fetch(`/api/wallet?pubkey=${kp.publicKey.toBase58()}&yes=${m.yesMint || ""}&no=${m.noMint || ""}`).then((r) => r.json());
    setW(j);
  };
  useEffect(() => { refreshWallet(); }, [kp, m?.yesMint]);
  useEffect(() => {
    if (!m) return;
    const f = () => fetch("/api/prices").then((r) => r.json()).then((j) => setPrice(j.prices?.[m.claim.asset]));
    f(); const t = setInterval(f, 20000); return () => clearInterval(t);
  }, [m?.claim?.asset]);

  const secs = useMemo(() => (m ? Math.max(0, m.claim.deadline - now / 1000) : 0), [m, now]);
  if (!d) return <div className="mono" style={{ padding: 40 }}>loading market…</div>;
  if (!m) return <div className="err" style={{ padding: 40 }}>Market not found.</div>;
  const yes = Math.round(m.yesPrice * 100);
  const closed = secs <= 0 || m.resolved;

  async function fund() {
    setBusy("fund"); setMsg(null);
    try { const b = await import("@/components/burner"); const j = await b.api.post("/api/burner/fund", { pubkey: kp.publicKey.toBase58() }); setMsg({ ok: j.skipped ? "you already have test mUSDC" : "+50 test mUSDC", sig: j.sig }); await refreshWallet(); }
    catch (e: any) { setMsg({ err: e.message }); } setBusy("");
  }
  async function bet(side: "yes" | "no") {
    setBusy(side); setMsg(null);
    try {
      const b = await import("@/components/burner");
      if (!w || w.usdc < amt) await b.api.post("/api/burner/fund", { pubkey: kp.publicKey.toBase58() }).catch(() => null);
      const r = await b.placeBet(kp, pda, side, amt);
      setMsg({ ok: `bought ~${r.expectedShares.toFixed(2)} ${side.toUpperCase()} for ${amt} mUSDC`, sig: r.sig });
      await load(); await refreshWallet();
    } catch (e: any) { setMsg({ err: e.message }); } setBusy("");
  }
  async function claimIt() {
    setBusy("claim"); setMsg(null);
    try { const b = await import("@/components/burner"); const r = await b.claim(kp, pda); setMsg({ ok: "claimed", sig: r.sig }); await refreshWallet(); }
    catch (e: any) { setMsg({ err: e.message }); } setBusy("");
  }
  async function settle() {
    setBusy("settle"); setMsg(null);
    const j = await fetch(`/api/resolve/${pda}`, { method: "POST" }).then((r) => r.json());
    if (j.error) setMsg({ err: j.error }); else { setMsg({ ok: `settled ${j.resolution.side.toUpperCase()}`, sig: j.resolution.sig }); load(); }
    setBusy("");
  }
  const shareText = encodeURIComponent(`${m.author ? "@" + m.author.handle + " called it. " : ""}${m.question}\nYES ${yes}% rn. back it or fade it 👇`);
  const tx = (s: string) => `https://solscan.io/tx/${s}?cluster=devnet`;

  return (
    <main style={{ paddingTop: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 18 }} className="mgrid">
        <section className="card">
          {m.author ? (
            <a className="tweet" href={m.tweetUrl} target="_blank" style={{ textDecoration: "none" }}>
              <img src={m.author.avatar} alt="" />
              <div><span className="h">{m.author.name}</span> <span className="u">@{m.author.handle} · the call</span><div className="t">{m.text}</div></div>
            </a>
          ) : <div className="mono" style={{ color: "var(--mute)" }}>manual call: “{m.text}”</div>}
          <div className="q" style={{ marginTop: 22 }}>{m.question}</div>
          <div className="mono" style={{ color: "var(--mute)", fontSize: 14 }}>
            {m.claim.asset} {m.claim.direction} {m.claim.strikeText} at {new Date(m.claim.deadline * 1000).toUTCString().slice(0, 25)} UTC · {m.resolution ? "resolved" : timeLeft(secs)}
          </div>
          <div className="bar" style={{ margin: "22px 0" }}>
            <div className="y" style={{ flex: Math.max(yes, 1) }}>YES {yes}%</div>
            <div className="n" style={{ flex: Math.max(100 - yes, 1) }}>NO {100 - yes}%</div>
          </div>
          {m.resolution ? (
            <div className="card" style={{ background: "var(--ink3)" }}>
              <div className={m.resolution.side === "yes" ? "ok" : "err"} style={{ fontFamily: "Unbounded", fontSize: 22 }}>SETTLED {m.resolution.side.toUpperCase()}</div>
              <div className="kv" style={{ marginTop: 10 }}>
                <span>Pyth price</span><b>{m.claim.asset} ${Number(m.resolution.price).toFixed(4)} ± {Number(m.resolution.conf).toFixed(4)}</b>
                <span>publish time</span><b>{new Date(m.resolution.publishTime * 1000).toUTCString()}</b>
                <span>Pyth account</span><b><a href={`https://solscan.io/account/${m.resolution.account}`} target="_blank">{m.resolution.account}</a></b>
                <span>rule</span><b>{m.claim.direction === "above" ? "price > strike" : "price < strike"} → YES</b>
                {m.resolution.sig && <><span>settle tx</span><b><a href={tx(m.resolution.sig)} target="_blank">{m.resolution.sig.slice(0, 20)}…</a></b></>}
              </div>
              <button className="btn" style={{ marginTop: 14 }} disabled={!!busy} onClick={claimIt}>{busy === "claim" ? "claiming…" : "Claim winnings"}</button>
            </div>
          ) : closed ? (
            <div className="row"><div className="mono">Trading closed. Settles from Pyth within a minute.</div><button className="btn ghost" disabled={!!busy} onClick={settle}>Settle now (anyone can)</button></div>
          ) : (
            <>
              <div className="row" style={{ marginBottom: 12 }}>
                <span className="mono" style={{ color: "var(--mute)", fontSize: 13 }}>stake</span>
                <div className="amt">{[1, 5, 10, 25].map((a) => <button key={a} className={amt === a ? "on" : ""} onClick={() => setAmt(a)}>{a} mUSDC</button>)}</div>
              </div>
              <div className="row">
                <button className="big y" disabled={!!busy || !kp} onClick={() => bet("yes")}>{busy === "yes" ? "…" : `YES · ${yes}¢`}</button>
                <button className="big n" disabled={!!busy || !kp} onClick={() => bet("no")}>{busy === "no" ? "…" : `NO · ${100 - yes}¢`}</button>
              </div>
            </>
          )}
          {msg && <div className={msg.err ? "err" : "ok"} style={{ marginTop: 12 }}>{msg.err || msg.ok} {msg.sig && <a href={tx(msg.sig)} target="_blank">↗ tx</a>}</div>}
        </section>

        <aside style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <section className="card">
            <div className="mono" style={{ color: "var(--mute)", fontSize: 12 }}>YOUR TEST WALLET (in this browser, gas on us)</div>
            <div className="kv" style={{ marginTop: 10 }}>
              <span>address</span><b>{kp ? kp.publicKey.toBase58().slice(0, 6) + "…" + kp.publicKey.toBase58().slice(-4) : "…"}</b>
              <span>mUSDC</span><b>{w ? Number(w.usdc).toFixed(2) : "…"}</b>
              <span>YES shares</span><b>{w ? Number(w.yes).toFixed(2) : "…"}</b>
              <span>NO shares</span><b>{w ? Number(w.no).toFixed(2) : "…"}</b>
            </div>
            <button className="btn ghost" style={{ marginTop: 12 }} disabled={!!busy} onClick={fund}>{busy === "fund" ? "…" : "Get 50 test mUSDC"}</button>
          </section>
          <section className="card">
            <div className="mono" style={{ color: "var(--mute)", fontSize: 12 }}>SHARE / BET FROM X</div>
            <div className="row" style={{ marginTop: 12 }}>
              <a className="btn" href={m.blink} target="_blank">Open Blink</a>
              <a className="btn ghost" href={`https://x.com/intent/post?text=${shareText}&url=${encodeURIComponent(m.page)}`} target="_blank">Post on X</a>
            </div>
            <div className="mono" style={{ color: "var(--mute)", fontSize: 12, marginTop: 10, wordBreak: "break-all" }}>Open Blink renders the bet on dial.to. Inline unfurl in the X feed needs Dialect registry approval and a Blink-capable extension.</div>
          </section>
          <section className="card">
            <div className="mono" style={{ color: "var(--mute)", fontSize: 12 }}>ON-CHAIN</div>
            <div className="kv" style={{ marginTop: 10 }}>
              <span>market</span><b><a href={m.explorer} target="_blank">{m.pda.slice(0, 10)}…</a></b>
              <span>created</span><b><a href={tx(m.createSig)} target="_blank">{m.createSig.slice(0, 10)}…</a></b>
              <span>engine</span><b>pm-AMM (Predict)</b>
              <span>oracle</span><b>{price ? `Pyth ${m.claim.asset} $${Number(price.price).toPrecision(6)}` : "Pyth"}</b>
              <span>opened at</span><b>YES {m.seedBps / 100}% · spot ${Number(m.spotAtCreate).toPrecision(6)}</b>
              <span>activity</span><b>{m.bets} bets · {m.traders} traders · {m.volume} mUSDC</b>
            </div>
          </section>
          {d.recentBets?.length > 0 && (
            <section className="card">
              <div className="mono" style={{ color: "var(--mute)", fontSize: 12 }}>RECENT BETS</div>
              {d.recentBets.map((b: any) => (
                <div key={b.sig} className="meta"><span className={b.side === "yes" ? "ok" : "err"}>{b.side.toUpperCase()} {b.amount}</span><a href={tx(b.sig)} target="_blank">{b.user.slice(0, 4)}…{b.user.slice(-4)}</a></div>
              ))}
            </section>
          )}
        </aside>
      </div>
      <style>{`@media (max-width:820px){ .mgrid{ grid-template-columns:1fr !important } }`}</style>
    </main>
  );
}
