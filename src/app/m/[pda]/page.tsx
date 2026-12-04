import type { Metadata } from "next";
import { db } from "@/lib/server";
import MarketClient from "./MarketClient";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ pda: string }> }): Promise<Metadata> {
  const { pda } = await params;
  const rec = db.market(pda);
  const title = rec ? rec.claim.question : "Callout market";
  const img = `/api/og/${pda}`;
  return {
    title: `${title} · Callout`,
    description: rec?.author ? `@${rec.author.handle} called it. Bet YES or NO, settles on Pyth.` : "Bet YES or NO, settles on Pyth.",
    openGraph: { title, images: [img] }, twitter: { card: "summary_large_image", title, images: [img] },
    other: { "dscvr:canvas:version": "vNext" },
  };
}
export default async function Page({ params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  return <MarketClient pda={pda} />;
}
