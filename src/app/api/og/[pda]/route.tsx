import { ImageResponse } from "next/og";
import { db, chain } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const rec = db.market(pda);
  const m = rec ? await chain.fetchMarket(pda).catch(() => null) : null;
  const s = m ? chain.summarize(m) : null;
  const yes = Math.round((s ? s.yesPrice : (rec?.seedBps || 5000) / 10000) * 100);
  const q = rec?.claim?.question || "Callout";
  const who = rec?.author?.handle ? `@${rec.author.handle}` : "a CT caller";
  const res = rec?.resolution;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0b0b0f", color: "#f4f1ea", padding: 56, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, color: "#f4f1ea", letterSpacing: 2 }}>
          <img src={`${process.env.SITE_URL || "http://localhost:3000"}/icon.png`} width={48} height={48} style={{ borderRadius: 12 }} /> CALLOUT
        </div>
        <div style={{ display: "flex", fontSize: 30, marginTop: 34, color: "#9a968c" }}>{who} called it</div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.05, marginTop: 10 }}>{q}</div>
        <div style={{ display: "flex", marginTop: "auto", gap: 18 }}>
          {res ? (
            <div style={{ display: "flex", fontSize: 54, fontWeight: 800, padding: "18px 30px", borderRadius: 18, background: res.side === "yes" ? "#c6ff3d" : "#ff4d6d", color: "#0b0b0f" }}>
              SETTLED {res.side.toUpperCase()} · ${res.price.toFixed(2)}
            </div>
          ) : (
            <>
              <div style={{ display: "flex", fontSize: 54, fontWeight: 800, padding: "18px 30px", borderRadius: 18, background: "#c6ff3d", color: "#0b0b0f" }}>YES {yes}%</div>
              <div style={{ display: "flex", fontSize: 54, fontWeight: 800, padding: "18px 30px", borderRadius: 18, background: "#ff4d6d", color: "#0b0b0f" }}>NO {100 - yes}%</div>
            </>
          )}
          <div style={{ display: "flex", fontSize: 26, color: "#9a968c", marginLeft: "auto", alignSelf: "flex-end" }}>settles on Pyth · pm-AMM · Solana</div>
        </div>
      </div>
    ),
    { width: 1200, height: 1200 * 0.5 + 30 },
  );
}
