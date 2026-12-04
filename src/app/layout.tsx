import "./globals.css";
import type { Metadata } from "next";
const SITE = process.env.SITE_URL || "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Callout · bet on any CT call",
  description: "Reply @callout under a price call on X. It becomes a live prediction market on Solana that settles itself from Pyth.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon.png", sizes: "1024x1024", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Callout · bet on any CT call",
    description: "Every CT price call becomes a market. Settles on Pyth. No admin.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Callout" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <a href="/" className="logo"><img src="/icon.png" width={36} height={36} alt="Callout" />CALLOUT</a>
            <a className="l" href="/#markets">Markets</a>
            <a className="l" href="/receipts">Receipts</a>
            <a className="l" href="/how">How it settles</a>
            <span style={{ marginLeft: "auto" }} className="pill">{process.env.SOLANA_CLUSTER === "mainnet" || /^mainnet/.test(process.env.SOLANA_CLUSTER || "") ? "mainnet" : "devnet · test money"}</span>
          </nav>
          {children}
          <div className="foot">Callout · markets priced by pm-AMM (Predict) · settled by Pyth · built on Solana. Devnet build: all money is test mUSDC.</div>
        </div>
      </body>
    </html>
  );
}
