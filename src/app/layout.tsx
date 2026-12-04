import "./globals.css";
import type { Metadata } from "next";
const SITE = process.env.SITE_URL || "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Callout · bet on any CT call",
  description: "Reply @callout under a price call on X. It becomes a live prediction market on Solana that settles itself from Pyth.",
  openGraph: { title: "Callout · bet on any CT call", description: "Every CT price call becomes a market. Settles on Pyth. No admin." },
  twitter: { card: "summary_large_image" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <a href="/" className="logo"><span className="dot" />CALLOUT</a>
            <a className="l" href="/#markets">Markets</a>
            <a className="l" href="/receipts">Receipts</a>
            <a className="l" href="/how">How it settles</a>
            <span style={{ marginLeft: "auto" }} className="pill">{process.env.SOLANA_CLUSTER === "mainnet" ? "mainnet" : "devnet · test money"}</span>
          </nav>
          {children}
          <div className="foot">Callout · markets priced by pm-AMM (Predict) · settled by Pyth · built on Solana. Devnet build: all money is test mUSDC.</div>
        </div>
      </body>
    </html>
  );
}
