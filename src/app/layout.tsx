import "./globals.css";
import type { Metadata } from "next";
import Shell from "@/components/Shell";
const SITE = process.env.SITE_URL || "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Callout · bet on any CT call",
  description: "Tag @calloutmkt under a price call on X. It becomes a live prediction market on Solana that settles itself from Pyth.",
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
export const viewport = { themeColor: "#09090b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cluster = /^mainnet/.test(process.env.SOLANA_CLUSTER || "") ? "mainnet" : "devnet · test money";
  return (
    <html lang="en">
      <body>
        <Shell cluster={cluster}>{children}</Shell>
      </body>
    </html>
  );
}
