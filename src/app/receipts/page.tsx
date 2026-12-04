import { receipts } from "@/lib/server";
export const dynamic = "force-dynamic";
export const metadata = { title: "Receipts · who on CT is actually right · Callout" };

export default function Receipts() {
  const r: any = receipts || { callers: [], generatedAt: null, method: "" };
  const quiet = r.callers.filter((c: any) => !c.calls.length).map((c: any) => c.handle);
  const callers = [...r.callers].filter((c: any) => c.calls.length).sort((a: any, b: any) => (b.scored ? b.hits / b.scored : 0) - (a.scored ? a.hits / a.scored : 0) || b.scored - a.scored);
  return (
    <main>
      <section className="hero" style={{ paddingBottom: 10 }}>
        <h1>Receipts.</h1>
        <p>CT makes price calls all day. We pulled real posts, read the call, and checked the price at the deadline. Here’s who’s actually right. Tap a caller’s open call to bet with them, or against them.</p>
        <div className="mono" style={{ color: "var(--mute)", fontSize: 13 }}>{r.method}</div>
      </section>
      <div className="grid" style={{ marginTop: 24 }}>
        {callers.map((c: any, i: number) => {
          const rate = c.scored ? Math.round((c.hits / c.scored) * 100) : null;
          return (
            <div className="rc" key={c.handle}>
              <div className="stamp" style={{ color: rate === null ? "#777" : rate >= 50 ? "#2f7d12" : "#c2183a" }}>{rate === null ? "N/A" : rate + "%"}</div>
              <div style={{ fontSize: 11, opacity: 0.6 }}>RECEIPT #{String(i + 1).padStart(3, "0")}</div>
              <h4>@{c.handle}</h4>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{c.hits}/{c.scored} calls hit{c.pending ? ` · ${c.pending} still open` : ""}{c.followers ? ` · ${(c.followers / 1000).toFixed(0)}k followers` : ""}</div>
              <div className="hr" />
              {c.calls.slice(0, 6).map((k: any) => (
                <div className="line" key={k.id}>
                  <a href={k.url} target="_blank" title={k.quote} style={{ textDecoration: "none", flex: 1 }}>{k.date} {k.asset} {k.direction === "above" ? ">" : "<"} {k.strikeText}</a>
                  <span className={k.result === "hit" ? "hitc" : k.result === "miss" ? "missc" : ""}>{k.result === "hit" ? "HIT" : k.result === "miss" ? "MISS" : "OPEN"}{k.closePrice ? ` $${k.closePrice < 10 ? k.closePrice.toFixed(3) : Math.round(k.closePrice).toLocaleString("en-US")}` : ""}</span>
                </div>
              ))}
              <div className="hr" />
              {c.openCall ? (
                <div>
                  <div style={{ fontSize: 12, marginBottom: 8 }}>OPEN CALL: {c.openCall.question}</div>
                  {c.openCall.market ? (
                    <a className="btn" href={`/m/${c.openCall.market}`} style={{ fontSize: 12 }}>Copy-bet @{c.handle}</a>
                  ) : (
                    <a className="btn" href={`/?u=${encodeURIComponent(c.openCall.url)}&asset=${c.openCall.asset}&dir=${c.openCall.direction}&strike=${c.openCall.strike}&deadline=${c.openCall.deadline}`} style={{ fontSize: 12 }}>Open a market on it</a>
                  )}
                </div>
              ) : <div style={{ fontSize: 12, opacity: 0.6 }}>no open call right now</div>}
            </div>
          );
        })}
      </div>
      {quiet.length > 0 && <div className="mono" style={{ color: "var(--mute)", fontSize: 13, marginTop: 30, lineHeight: 1.6 }}>Also scanned, no dated price target found in their recent posts: {quiet.map((h: string) => "@" + h).join(", ")}. Analysis without a number and a direction isn't a call, so it isn't scored.</div>}
    </main>
  );
}
