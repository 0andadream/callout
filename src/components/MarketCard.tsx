export function timeLeft(s: number) {
  if (s <= 0) return "closed";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h left` : h ? `${h}h ${m}m left` : `${m}m ${Math.floor(s % 60)}s left`;
}
export default function MarketCard({ m }: { m: any }) {
  const yes = Math.round(m.yesPrice * 100);
  return (
    <a className="card mk" href={`/m/${m.pda}`}>
      <div className="who">{m.author ? `@${m.author.handle} called it` : "manual call"}{m.caller ? ` · called out by @${m.caller}` : ""}</div>
      <div className="qq">{m.question}</div>
      {m.resolution ? (
        <div className={m.resolution.side === "yes" ? "ok" : "err"} style={{ fontFamily: "Unbounded" }}>SETTLED {m.resolution.side.toUpperCase()} · {m.claim.asset} ${Number(m.resolution.price).toFixed(2)}</div>
      ) : (
        <div className="mini"><i style={{ width: `${yes}%` }} /></div>
      )}
      <div className="meta"><span>YES {yes}% · NO {100 - yes}%</span><span>{m.resolution ? "resolved" : timeLeft(m.secondsLeft)}</span></div>
    </a>
  );
}
