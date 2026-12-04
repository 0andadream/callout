import type { Metadata } from "next";
import { db, SITE } from "@/lib/server";
import BlinkClient from "./BlinkClient";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ pda: string }> }): Promise<Metadata> {
  const { pda } = await params;
  const rec = db.market(pda);
  const title = rec ? rec.claim.question : "Callout";
  const desc = rec?.author
    ? `@${rec.author.handle} called it. Bet YES or NO. Settles on Pyth.`
    : "Bet YES or NO on this call. Settles on Pyth, no admin.";
  const img = `${SITE}/api/og/${pda}`;
  return {
    title: `${title} · Callout`,
    description: desc,
    openGraph: { title, description: desc, images: [{ url: img, width: 1200, height: 630, alt: title }], type: "website" },
    twitter: { card: "summary_large_image", title, description: desc, images: [img] },
  };
}

export default async function Page({ params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  return <BlinkClient pda={pda} />;
}
