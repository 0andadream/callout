"use client";
import { useEffect, useMemo, useState } from "react";
import { Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { timeLeft } from "@/components/MarketCard";
import CandleChart from "@/components/CandleChart";
import { useWallet } from "@/components/Wallet";
import { getBurner, api, signAndSend, placeBet, claim as claimBurner } from "@/components/burner";

if (typeof window !== "undefined") (window as any).Buffer ||= Buffer;

export default function MarketClient({ pda }: { pda: string }) {
  const { wallet, setOpen } = useWallet();
  const [d, setD] = useState<any>(null);
  const [w, setW] = useState<any>(null);
  const [kp, setKp] = useState<any>(null);
  const [amt, setAmt] = useState(5);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [now, setNow] = useState(Date.now());
  const [price, setPrice] = useState<any>(null);
  const [mode, setMode] = useState<"burner" | "wallet">("burner");
  const [tape, setTape] = useState<any>(null);

  const load = () => {
    fetch(`/api/markets/${pda}`).then((r) => r.json()).then(setD);
    fetch(`/api/markets/${pda}/trades`).then((r) => r.json()).then((j) => { if (j.seed) setTape(j); if (j.error) setTimeout(load, 2500); });
  };
  useEffect(() => { load(); const t = setInterval(load, 15000); const c = setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(t); clearInterval(c); }; }, [pda]);
  useEffect(() => { import("@/components/burner").then((b) => setKp(b.getBurner())); }, []);
  const m = d?.market;
  const pubkey = mode === "wallet" ? wallet?.publicKey : kp?.publicKey.toBase58();
  const refreshWallet = async () => {
    if (!pubkey || !m) return;
    const j = await fetch(`/api/wallet?pubkey=${pubkey}&yes=${m.yesMint || ""}&no=${m.noMint || ""}`).then((r) => r.json());
    setW(j);
  };
  useEffect(() => { refreshWallet(); }, [pubkey, m?.yesMint, mode]);
  useEffect(() => {
    if (!m) return;
    const f = () => fetch("/api/prices").then((r) => r.json()).then((j) => setPrice(j.prices?.[m.claim.asset]));
    f(); const t = setInterval(f, 20000); return () => clearInterval(t);
  }, [m?.claim?.asset]);

  const secs = useMemo(() => (m ? Math.max(0, m.claim.deadline - now / 1000) : 0), [m, now]);
  if (!d) return <div className="mono" style={{ padding: 40, color: "var(--mute)" }}>Loading market…</div>;
  if (!m) return <div className="err" style={{ padding: 40 }}>Market not found.</div>;
  const yes = Math.round(m.yesPrice * 100);
  const closed = secs <= 0 || m.resolved;
  const tx = (s: string) => `https://solscan.io/tx/${s}?cluster=devnet`;

  async function signSubmit(b64: string, meta: any) {
    if (mode === "wallet") {
      if (!wallet) { setOpen(true); throw new Error("Connect a wallet first"); }
      const txo = Transaction.from(Buffer.from(b64, "base64"));
      const signed = await wallet.signTransaction(txo);
      return api.post("/api/tx/submit", { tx: signed.serialize().toString("base64"), meta: { ...meta, user: wallet.publicKey, via: "web-wallet" } });
    }
    return signAndSend(kp, b64, { ...meta, user: kp.publicKey.toBase58() });
  }

  async function fund() {
    setBusy("fund"); setMsg(null);
    try {
      const account = pubkey;
      if (!account) { if (mode === "wallet") setOpen(true); setBusy(""); return; }
      const j = await api.post("/api/actions/drip", { account });
      const r = await signSubmit(j.transaction, { kind: "drip" });
      setMsg({ ok: "+50 test mUSDC", sig: r.sig });
      await refreshWallet();
    } catch (e: any) { setMsg({ err: e.message }); }
    setBusy("");
  }
  async function bet(side: "yes" | "no") {
    setBusy(side); setMsg(null);
    try {
      if (mode === "wallet" && !wallet) { setOpen(true); setBusy(""); return; }
      if (mode === "burner") {
        if (!w || w.usdc < amt) await api.post("/api/burner/fund", { pubkey: kp.publicKey.toBase58() }).catch(() => null);
        const r = await placeBet(kp, pda, side, amt);
        setMsg({ ok: `Bought ~${r.expectedShares.toFixed(2)} ${side.toUpperCase()} for ${amt} mUSDC`, sig: r.sig });
      } else {
        if (!w || w.usdc < amt) { try { await fund(); } catch {} }
        const j = await api.post(`/api/actions/bet/${pda}?side=${side}&amount=${amt}`, { account: wallet!.publicKey });
        const r = await signSubmit(j.transaction, { kind: "bet", market: pda, side, amount: amt });
        setMsg({ ok: j.message || `Bet ${side.toUpperCase()}`, sig: r.sig });
      }
      await load(); await refreshWallet();
    } catch (e: any) { setMsg({ err: e.message }); }
    setBusy("");
  }
  async function claimIt() {
    setBusy("claim"); setMsg(null);
    try {
      if (mode === "burner") {
        const r = await claimBurner(kp, pda);
        setMsg({ ok: "Claimed", sig: r.sig });
      } else {
        const j = await api.post(`/api/actions/claim/${pda}`, { account: wallet!.publicKey });
        const r = await signSubmit(j.transaction, { kind: "claim", market: pda });
        setMsg({ ok: "Claimed", sig: r.sig });
      }
      await refreshWallet();
    } catch (e: any) { setMsg({ err: e.message }); }
    setBusy("");
  }
  async function settle() {
    setBusy("settle"); setMsg(null);
    const j = await fetch(`/api/resolve/${pda}`, { method: "POST" }).then((r) => r.json());
    if (j.error) setMsg({ err: j.error }); else { setMsg({ ok: `Settled ${j.resolution.side.toUpperCase()}`, sig: j.resolution.sig }); load(); }
    setBusy("");
  }

  return (
    <main className="mgrid">
      <section className="card">
        {m.author ? (
          <a className="tweet" href={m.tweetUrl} target="_blank" style={{ textDecoration: "none" }}>
            <img src={m.author.avatar} alt="" />
            <div><span className="h">{m.author.name}</span> <span className="u">@{m.author.handle}</span><div className="t">{m.text}</div></div>
          </a>
        ) : <div style={{ color: "var(--mute)", fontSize: 13 }}>Manual call</div>}
        <h1 className="q" style={{ marginTop: 18, fontSize: "clamp(24px, 3.4vw, 36px)" }}>{m.question}</h1>
        <div style={{ color: "var(--mute)", fontSize: 13 }}>
          {m.claim.asset} {m.claim.direction} {m.claim.strikeText} · {new Date(m.claim.deadline * 1000).toUTCString().slice(0, 22)} UTC · {m.resolution ? "resolved" : timeLeft(secs)}
        </div>

        <div style={{ margin: "14px 0 8px" }}>
          {tape?.seed ? (
            <CandleChart seed={tape.seed} trades={tape.trades || []} yes={tape.yes ?? m.yesPrice} />
          ) : (
            <div className="candle-plot" style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "var(--mute)", fontSize: 13 }}>Loading tape…</div>
          )}
        </div>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 18 }}>
          <div><div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em" }}>YES</div><div className="num" style={{ fontSize: 28, fontWeight: 700, color: "var(--yes)", letterSpacing: "-0.03em" }}>{yes}¢</div></div>
          <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em" }}>NO</div><div className="num" style={{ fontSize: 28, fontWeight: 700, color: "var(--no)", letterSpacing: "-0.03em" }}>{100 - yes}¢</div></div>
        </div>
        <div className="bar" style={{ height: 6, marginBottom: 18 }}><i style={{ width: `${yes}%` }} /></div>

        {m.resolution ? (
          <div className="card" style={{ background: "var(--bg2)", padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 18, color: m.resolution.side === "yes" ? "var(--yes)" : "var(--no)" }}>Settled {m.resolution.side.toUpperCase()}</div>
            <div className="kv" style={{ marginTop: 10 }}>
              <span>Pyth</span><b>{m.claim.asset} ${Number(m.resolution.price).toFixed(4)}</b>
              <span>Published</span><b>{new Date(m.resolution.publishTime * 1000).toUTCString()}</b>
              {m.resolution.sig && <><span>Settle tx</span><b><a href={tx(m.resolution.sig)} target="_blank">{m.resolution.sig.slice(0, 20)}…</a></b></>}
            </div>
            <button className="btn" style={{ marginTop: 14 }} disabled={!!busy} onClick={claimIt}>{busy === "claim" ? "Claiming…" : "Claim winnings"}</button>
          </div>
        ) : closed ? (
          <div className="row"><div style={{ color: "var(--mute)", fontSize: 14 }}>Trading closed. Settles from Pyth within a minute.</div><button className="btn ghost" disabled={!!busy} onClick={settle}>Settle now</button></div>
        ) : (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <span style={{ color: "var(--mute)", fontSize: 13 }}>Stake</span>
              <div className="amt">{[1, 5, 10, 25].map((a) => <button key={a} className={amt === a ? "on" : ""} onClick={() => setAmt(a)}>{a}</button>)}</div>
            </div>
            <div className="trade">
              <button className="big y" disabled={!!busy || (mode === "burner" && !kp)} onClick={() => bet("yes")}>{busy === "yes" ? "…" : `Buy YES ${yes}¢`}</button>
              <button className="big n" disabled={!!busy || (mode === "burner" && !kp)} onClick={() => bet("no")}>{busy === "no" ? "…" : `Buy NO ${100 - yes}¢`}</button>
            </div>
          </>
        )}
        {msg && <div className={msg.err ? "err" : "ok"} style={{ marginTop: 12 }}>{msg.err || msg.ok} {msg.sig && <a href={tx(msg.sig)} target="_blank"> ↗ tx</a>}</div>}
      </section>

      <aside className="side">
        <section className="card">
          <div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em", textTransform: "uppercase" }}>{mode === "wallet" ? "Wallet" : "Test wallet"} · gas on us</div>
          <div className="kv" style={{ marginTop: 10 }}>
            <span>Address</span><b>{pubkey ? pubkey.slice(0, 6) + "…" + pubkey.slice(-4) : (mode === "wallet" ? "Not connected" : "…")}</b>
            <span>mUSDC</span><b>{w ? Number(w.usdc).toFixed(2) : "—"}</b>
            <span>YES</span><b>{w ? Number(w.yes || 0).toFixed(2) : "—"}</b>
            <span>NO</span><b>{w ? Number(w.no || 0).toFixed(2) : "—"}</b>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn ghost sm" disabled={!!busy} onClick={fund}>{busy === "fund" ? "…" : "Get 50 test mUSDC"}</button>
            <button className="btn ghost sm" onClick={() => { if (mode === "burner") { setMode("wallet"); if (!wallet) setOpen(true); } else setMode("burner"); }}>
              {mode === "burner" ? "Use wallet" : "Use test wallet"}
            </button>
          </div>
        </section>
        <section className="card">
          <div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em", textTransform: "uppercase" }}>Share</div>
          <div className="row" style={{ marginTop: 12 }}>
            <a className="btn sm" href={m.blink}>Open Blink</a>
            <a className="btn ghost sm" href={`https://x.com/intent/post?text=${encodeURIComponent((m.author ? "@" + m.author.handle + " called it. " : "") + m.question + "\nYES " + yes + "¢") }&url=${encodeURIComponent(m.blink)}`} target="_blank">Post on X</a>
          </div>
          <div style={{ color: "var(--mute)", fontSize: 12, marginTop: 10, lineHeight: 1.45 }}>The Blink lives on Callout. Our own card — wallet or a test key — because dial.to is currently offline.</div>
        </section>
        <section className="card">
          <div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em", textTransform: "uppercase" }}>On-chain</div>
          <div className="kv" style={{ marginTop: 10 }}>
            <span>Market</span><b><a href={m.explorer} target="_blank">{m.pda.slice(0, 10)}…</a></b>
            <span>Created</span><b><a href={tx(m.createSig)} target="_blank">{m.createSig.slice(0, 10)}…</a></b>
            <span>Engine</span><b>pm-AMM (Predict)</b>
            <span>Oracle</span><b>{price ? `Pyth ${m.claim.asset} $${Number(price.price).toPrecision(6)}` : "Pyth"}</b>
            <span>Opened</span><b>YES {m.seedBps / 100}¢ · spot ${Number(m.spotAtCreate).toPrecision(6)}</b>
            <span>Activity</span><b>{m.bets} bets · {m.traders} traders · {m.volume} mUSDC</b>
          </div>
        </section>
        {d.recentBets?.length > 0 && (
          <section className="card">
            <div style={{ fontSize: 11, color: "var(--mute)", letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 8 }}>Recent bets</div>
            {d.recentBets.map((b: any) => (
              <div key={b.sig} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, margin: "6px 0" }}>
                <span className={b.side === "yes" ? "ok" : "err"}>{b.side.toUpperCase()} {b.amount}</span>
                <a href={tx(b.sig)} target="_blank" style={{ color: "var(--mute)" }}>{b.user.slice(0, 4)}…{b.user.slice(-4)}</a>
              </div>
            ))}
          </section>
        )}
      </aside>
    </main>
  );
}
