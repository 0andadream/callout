"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Transaction } from "@solana/web3.js";

type Connected = { name: string; publicKey: string; signTransaction: (tx: Transaction) => Promise<Transaction>; disconnect: () => Promise<void> };

const WALLETS = [
  {
    name: "Phantom",
    get: () => {
      const w = window as any;
      return w.phantom?.solana || (w.solana?.isPhantom ? w.solana : null);
    },
    mobile: (url: string) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(location.origin)}`,
  },
  {
    name: "Solflare",
    get: () => (window as any).solflare,
    mobile: (url: string) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(location.origin)}`,
  },
  {
    name: "Backpack",
    get: () => (window as any).backpack,
    mobile: (url: string) => `https://backpack.app/ul/browse?url=${encodeURIComponent(url)}`,
  },
];

const isMobile = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

const Ctx = createContext<{
  wallet: Connected | null;
  connecting: string;
  error: string;
  open: boolean;
  setOpen: (v: boolean) => void;
  connect: (name: string) => Promise<void>;
  disconnect: () => Promise<void>;
} | null>(null);

export function useWallet() {
  const c = useContext(Ctx);
  if (!c) throw new Error("WalletProvider missing");
  return c;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<Connected | null>(null);
  const [connecting, setConnecting] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const attach = useCallback(async (name: string, provider: any) => {
    if (!provider) throw new Error(`${name} is not available in this browser`);
    if (!provider.publicKey) await provider.connect();
    const publicKey = provider.publicKey.toBase58();
    setWallet({
      name,
      publicKey,
      signTransaction: async (tx: Transaction) => provider.signTransaction(tx),
      disconnect: async () => { try { await provider.disconnect?.(); } catch {} setWallet(null); },
    });
    provider.on?.("disconnect", () => setWallet(null));
    provider.on?.("accountChanged", (pk: any) => {
      if (!pk) setWallet(null);
      else setWallet((w) => (w ? { ...w, publicKey: pk.toBase58?.() || String(pk) } : w));
    });
  }, []);

  const connect = useCallback(async (name: string) => {
    setError(""); setConnecting(name);
    try {
      const spec = WALLETS.find((w) => w.name === name)!;
      const provider = spec.get();
      if (!provider) {
        if (isMobile()) {
          location.href = spec.mobile(location.href);
          return;
        }
        throw new Error(`${name} is not installed. Install the extension, or open this page in the ${name} mobile app.`);
      }
      await attach(name, provider);
      setOpen(false);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setConnecting("");
    }
  }, [attach]);

  useEffect(() => {
    // Eager reconnect if a wallet already authorized this origin (in-app browsers included).
    (async () => {
      for (const w of WALLETS) {
        const p = w.get();
        if (p?.isConnected || p?.publicKey) {
          try { await attach(w.name, p); return; } catch {}
        }
        try {
          if (p?.connect) {
            await p.connect({ onlyIfTrusted: true });
            if (p.publicKey) { await attach(w.name, p); return; }
          }
        } catch {}
      }
    })();
  }, [attach]);

  const disconnect = useCallback(async () => { await wallet?.disconnect(); setWallet(null); }, [wallet]);

  const value = useMemo(() => ({ wallet, connecting, error, open, setOpen, connect, disconnect }), [wallet, connecting, error, open, connect, disconnect]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function ConnectButton() {
  const { wallet, open, setOpen, connect, disconnect, connecting, error } = useWallet();
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(isMobile()), []);
  const short = wallet ? wallet.publicKey.slice(0, 4) + "…" + wallet.publicKey.slice(-4) : "";
  return (
    <>
      {wallet ? (
        <button className="btn ghost w-btn" onClick={() => disconnect()} title={wallet.publicKey}>
          {wallet.name} {short}
        </button>
      ) : (
        <button className="btn ghost w-btn" onClick={() => setOpen(true)}>Connect wallet</button>
      )}
      {open && (
        <div className="w-modal" onClick={() => setOpen(false)}>
          <div className="w-panel" onClick={(e) => e.stopPropagation()}>
            <button className="w-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
            <h3>Connect a wallet</h3>
            <div className="w-list">
              {WALLETS.map((w) => (
                <button key={w.name} className="w-item" disabled={!!connecting} onClick={() => connect(w.name)}>
                  <span className="mark" style={{ background: w.name === "Phantom" ? "#ab9ff2" : w.name === "Solflare" ? "#fc7227" : "#e33e3f" }} />
                  {connecting === w.name ? "Connecting…" : w.name}
                  {mobile ? <span style={{ marginLeft: "auto", color: "var(--mute)", fontWeight: 500, fontSize: 12 }}>Open app</span> : null}
                </button>
              ))}
            </div>
            {error && <div className="err">{error}</div>}
            <p className="blink-alt" style={{ marginTop: 12 }}>Phantom, Solflare and Backpack. On phone, we’ll open the wallet’s in-app browser.</p>
          </div>
        </div>
      )}
    </>
  );
}

export { WALLETS, isMobile };
