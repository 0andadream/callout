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
        <p className="lede">Real CT posts, read by hand, checked against real prices. See who’s actually right — then bet with them, or against them.</p>
        <div className="mono" style={{ color: "var(--mute)", fontSize: 12, marginTop: 12 }}>{r.method}</div>
      </section>
      <div className="grid" style={{ marginTop: 24 }}>
        {callers.map((c: any, i: number) => {
          const rate = c.scored ? Math.round((c.hits / c.scored) * 100) : null;
          const cls = rate === null ? "" : rate >= 50 ? "hit" : "miss";
          return (
            <div className="rc" key={c.handle}>
              <div className={"badge " + cls}>{rate === null ? "—" : rate + "%"}</div>
              <div style={{ fontSize: 11, color: "var(--faint)" }}>#{String(i + 1).padStart(2, "0")}</div>
              <h4>@{c.handle}</h4>
              <div style={{ fontSize: 12, color: "var(--mute)", marginTop: 4 }}>{c.hits}/{c.scored} hit{c.pending ? ` · ${c.pending} open` : ""}{c.followers ? ` · ${(c.followers / 1000).toFixed(0)}k` : ""}</div>
              <div className="hr" />
              {c.calls.slice(0, 6).map((k: any) => (
                <div className="line" key={k.id}>
                  <a href={k.url} target="_blank" title={k.quote}>{k.date} {k.asset} {k.direction === "above" ? ">" : "<"} {k.strikeText}</a>
                  <span className={k.result === "hit" ? "hitc" : k.result === "miss" ? "missc" : ""}>{k.result === "hit" ? "HIT" : k.result === "miss" ? "MISS" : "OPEN"}{k.closePrice ? ` $${k.closePrice < 10 ? k.closePrice.toFixed(3) : Math.round(k.closePrice).toLocaleString("en-US")}` : ""}</span>
                </div>
              ))}
              <div className="hr" />
              {c.openCall ? (
                <div>
                  <div style={{ fontSize: 12, color: "var(--mute)", marginBottom: 10 }}>Open: {c.openCall.question}</div>
                  {c.openCall.market ? (
                    <a className="btn sm" href={`/b/${c.openCall.market}`}>Copy-bet @{c.handle}</a>
                  ) : (
                    <a className="btn sm ghost" href={`/?u=${encodeURIComponent(c.openCall.url)}&asset=${c.openCall.asset}&dir=${c.openCall.direction}&strike=${c.openCall.strike}&deadline=${c.openCall.deadline}`}>Open a market</a>
                  )}
                </div>
              ) : <div style={{ fontSize: 12, color: "var(--faint)" }}>No open call right now</div>}
            </div>
          );
        })}
      </div>
      {quiet.length > 0 && <div style={{ color: "var(--mute)", fontSize: 13, marginTop: 28, lineHeight: 1.6 }}>Also scanned, no dated price target in the window: {quiet.map((h: string) => "@" + h).join(", ")}. Analysis without a number and a direction isn’t a call, so it isn’t scored.</div>}
    </main>
  );
}
