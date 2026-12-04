import { ImageResponse } from "next/og";
import { db, chain, SITE } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ pda: string }> }) {
  const { pda } = await params;
  const rec = db.market(pda);
  const m = rec ? await chain.fetchMarket(pda).catch(() => null) : null;
  const s = m ? chain.summarize(m) : null;
  const yes = Math.round((s ? s.yesPrice : (rec?.seedBps || 5000) / 10000) * 100);
  const q = rec?.claim?.question || "Callout";
  const who = rec?.author?.handle ? `@${rec.author.handle} called it` : "A Callout market";
  const res = rec?.resolution;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#09090b", color: "#ececef", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 22, fontWeight: 600, letterSpacing: -0.5 }}>
          <img src={`${SITE}/icon.png`} width={44} height={44} style={{ borderRadius: 10 }} /> Callout
        </div>
        <div style={{ display: "flex", fontSize: 22, marginTop: 36, color: "#8e8e98" }}>{who}</div>
        <div style={{ display: "flex", fontSize: 54, fontWeight: 700, lineHeight: 1.1, marginTop: 8, letterSpacing: -1.5 }}>{q}</div>
        <div style={{ display: "flex", marginTop: "auto", gap: 12, alignItems: "center" }}>
          {res ? (
            <div style={{ display: "flex", fontSize: 32, fontWeight: 700, padding: "12px 20px", borderRadius: 10, background: res.side === "yes" ? "#c6ff3d" : "#ff4d7a", color: "#111" }}>
              Settled {res.side.toUpperCase()} · ${res.price.toFixed(2)}
            </div>
          ) : (
            <>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 700, padding: "12px 20px", borderRadius: 10, background: "#c6ff3d", color: "#111" }}>YES {yes}¢</div>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 700, padding: "12px 20px", borderRadius: 10, background: "#ff4d7a", color: "#14050a" }}>NO {100 - yes}¢</div>
            </>
          )}
          <div style={{ display: "flex", fontSize: 18, color: "#6a6a74", marginLeft: "auto" }}>Settles on Pyth</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
