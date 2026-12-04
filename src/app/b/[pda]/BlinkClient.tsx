"use client";
import { useEffect, useState } from "react";
import { Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { useWallet } from "@/components/Wallet";
import { getBurner, api, signAndSend, placeBet } from "@/components/burner";
import { timeLeft } from "@/components/MarketCard";
import CandleChart from "@/components/CandleChart";

if (typeof window !== "undefined") (window as any).Buffer ||= Buffer;

export default function BlinkClient({ pda }: { pda: string }) {
  const { wallet, setOpen } = useWallet();
  const [d, setD] = useState<any>(null);
  const [amt, setAmt] = useState(5);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [mode, setMode] = useState<"wallet" | "burner">("wallet");
  const [w, setW] = useState<any>(null);
  const [tape, setTape] = useState<any>(null);

  const load = () => {
    fetch(`/api/markets/${pda}`).then((r) => r.json()).then(setD);
    fetch(`/api/markets/${pda}/trades`).then((r) => r.json()).then((j) => { if (j.seed) setTape(j); if (j.error) setTimeout(load, 2500); });
  };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [pda]);

  const pubkey = mode === "wallet" ? wallet?.publicKey : (typeof window !== "undefined" ? getBurner().publicKey.toBase58() : "");
  useEffect(() => {
    if (!pubkey || !d?.market) return;
    fetch(`/api/wallet?pubkey=${pubkey}&yes=${d.market.yesMint || ""}&no=${d.market.noMint || ""}`).then((r) => r.json()).then(setW);
  }, [pubkey, d?.market?.yesMint, mode]);

  const m = d?.market;
  const yes = m ? Math.round(m.yesPrice * 100) : 0;
  const stake = Math.max(1, Number(custom || amt) || 5);

  async function signSubmit(b64: string, meta: any) {
    if (mode === "wallet") {
      if (!wallet) { setOpen(true); throw new Error("Connect a wallet first"); }
      const tx = Transaction.from(Buffer.from(b64, "base64"));
      const signed = await wallet.signTransaction(tx);
      return api.post("/api/tx/submit", { tx: signed.serialize().toString("base64"), meta: { ...meta, user: wallet.publicKey, via: "blink-wallet" } });
    }
    return signAndSend(getBurner(), b64, { ...meta, user: getBurner().publicKey.toBase58(), via: "blink-burner" });
  }

  async function drip() {
    setBusy("drip"); setMsg(null);
    try {
      const account = mode === "wallet" ? wallet?.publicKey : getBurner().publicKey.toBase58();
      if (!account) { setOpen(true); setBusy(""); return; }
      const j = await api.post("/api/actions/drip", { account });
      const r = await signSubmit(j.transaction, { kind: "drip" });
      setMsg({ ok: "50 test mUSDC on the way", sig: r.sig });
      const wj = await fetch(`/api/wallet?pubkey=${account}&yes=${m?.yesMint || ""}&no=${m?.noMint || ""}`).then((r) => r.json());
      setW(wj);
    } catch (e: any) { setMsg({ err: e.message }); }
    setBusy("");
  }

  async function bet(side: "yes" | "no") {
    setBusy(side); setMsg(null);
    try {
      if (mode === "wallet" && !wallet) { setOpen(true); setBusy(""); return; }
      const account = mode === "wallet" ? wallet!.publicKey : getBurner().publicKey.toBase58();
      if (!w || w.usdc < stake) {
        try {
          const j = await api.post("/api/actions/drip", { account });
          await signSubmit(j.transaction, { kind: "drip" });
        } catch {}
      }
      if (mode === "burner") {
        const r = await placeBet(getBurner(), pda, side, stake);
        setMsg({ ok: `Bought ~${r.expectedShares.toFixed(2)} ${side.toUpperCase()} for ${stake} mUSDC`, sig: r.sig });
      } else {
        const href = `/api/actions/bet/${pda}?side=${side}&amount=${stake}`;
        const j = await api.post(href, { account });
        const r = await signSubmit(j.transaction, { kind: "bet", market: pda, side, amount: stake });
        setMsg({ ok: j.message || `Bet ${side.toUpperCase()} ${stake} mUSDC`, sig: r.sig });
      }
      await load();
      const wj = await fetch(`/api/wallet?pubkey=${account}&yes=${m?.yesMint || ""}&no=${m?.noMint || ""}`).then((r) => r.json());
      setW(wj);
    } catch (e: any) { setMsg({ err: e.message }); }
    setBusy("");
  }

  if (!d) return <main className="blink-page"><div className="mono" style={{ color: "var(--mute)" }}>Loading market…</div></main>;
  if (!m) return <main className="blink-page"><div className="err">Market not found.</div></main>;
  const closed = m.secondsLeft <= 0 || m.resolved;

  return (
    <main className="blink-page">
      <article className="blink-card">
        <div className="body">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <img src="/icon.png" width={40} height={40} alt="" style={{ borderRadius: 8 }} />
              <span style={{ color: "var(--mute)", fontSize: 13 }}>callout.up.railway.app</span>
            </div>
            {m.author && <div style={{ color: "var(--mute)", fontSize: 13, marginBottom: 6 }}>@{m.author.handle} called it</div>}
            <h2>{m.question}</h2>
            <p className="desc">
              YES {yes}¢ · NO {100 - yes}¢
              {m.resolution ? ` · settled ${m.resolution.side.toUpperCase()}` : ` · ${timeLeft(m.secondsLeft)}`}
              . Settles from the on-chain Pyth {m.claim.asset}/USD feed. Gas is on us.
            </p>
          </div>
          {tape?.seed && (
            <CandleChart seed={tape.seed} trades={tape.trades || []} yes={tape.yes ?? m.yesPrice} compact />
          )}
          <div className="odds" aria-hidden><i style={{ width: `${yes}%` }} /></div>

          {closed ? (
            <a className="btn block" href={`/m/${pda}`}>{m.resolution ? "View settlement" : "Market closed"}</a>
          ) : (
            <>
              <div className="blink-actions">
                <button className="btn" disabled={!!busy} onClick={() => bet("yes")}>{busy === "yes" ? "…" : `YES ${yes}¢ · ${stake} mUSDC`}</button>
                <button className="btn no" disabled={!!busy} onClick={() => bet("no")}>{busy === "no" ? "…" : `NO ${100 - yes}¢ · ${stake} mUSDC`}</button>
              </div>
              <div className="blink-input">
                {[5, 10, 25].map((a) => (
                  <button key={a} className={"btn ghost sm"} onClick={() => { setAmt(a); setCustom(""); }}>{a}</button>
                ))}
                <input type="number" min={1} placeholder="Custom" value={custom} onChange={(e) => setCustom(e.target.value)} />
              </div>
            </>
          )}

          {msg && <div className={msg.err ? "err" : "ok"}>{msg.err || msg.ok} {msg.sig && <a href={`https://solscan.io/tx/${msg.sig}?cluster=devnet`} target="_blank"> ↗ tx</a>}</div>}

          <div className="blink-foot">
            <span>{w ? `${Number(w.usdc).toFixed(2)} mUSDC` : "—"} · {mode === "wallet" ? (wallet ? wallet.name : "no wallet") : "test wallet"}</span>
            <a href={`/m/${pda}`}>Market details</a>
          </div>
        </div>
      </article>

      <div style={{ width: "min(100%, 420px)", marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        {mode === "wallet" && !wallet && (
          <button className="btn ghost block" onClick={() => setOpen(true)}>Connect Phantom, Solflare or Backpack</button>
        )}
        <button className="btn ghost block" disabled={!!busy} onClick={drip}>{busy === "drip" ? "…" : "Get 50 test mUSDC"}</button>
        <button className="blink-alt" style={{ background: "none", border: 0, color: "var(--mute)" }} onClick={() => setMode(mode === "wallet" ? "burner" : "wallet")}>
          {mode === "wallet" ? "No wallet? Bet with a test wallet in this browser" : "Use a Solana wallet instead"}
        </button>
      </div>
    </main>
  );
}
