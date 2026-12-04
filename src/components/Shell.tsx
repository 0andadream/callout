"use client";
import { usePathname } from "next/navigation";
import { ConnectButton, WalletProvider } from "./Wallet";

export default function Shell({ children, cluster }: { children: React.ReactNode; cluster: string }) {
  const path = usePathname() || "/";
  const blink = path.startsWith("/b/");
  const showConnect = blink || path.startsWith("/m/");
  return (
    <WalletProvider>
      <div className={blink ? "shell shell-blink" : "shell"}>
        <header className="top">
          <a href="/" className="brand"><img src="/icon.png" width={28} height={28} alt="" />Callout</a>
          {!blink && (
            <nav className="nav-links">
              <a href="/#markets">Markets</a>
              <a href="/receipts">Receipts</a>
              <a href="/how">How it settles</a>
            </nav>
          )}
          <div className="top-right">
            <span className="pill">{cluster}</span>
            {showConnect && <ConnectButton />}
          </div>
        </header>
        {children}
        {!blink && (
          <div className="foot">Callout · markets priced by pm-AMM (Predict) · settled by Pyth · built on Solana. Devnet build: all money is test mUSDC.</div>
        )}
      </div>
    </WalletProvider>
  );
}
