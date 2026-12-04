export function timeLeft(s: number) {
  if (s <= 0) return "closed";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function MarketRow({ m }: { m: any }) {
  const yes = Math.round(m.yesPrice * 100);
  return (
    <a className="mk-row" href={`/m/${m.pda}`}>
      <div>
        <div className="qq">{m.question}</div>
        <div className="who">{m.author ? `@${m.author.handle}` : "manual"}{m.resolution ? " · settled" : ""}</div>
      </div>
      <div className="pct y num">{m.resolution ? (m.resolution.side === "yes" ? "YES" : "NO") : `${yes}¢`}</div>
      <div className="pct n num">{m.resolution ? "" : `${100 - yes}¢`}</div>
      <div className="meta">{m.volume ? `${m.volume} mUSDC` : "—" } · {m.resolution ? "resolved" : timeLeft(m.secondsLeft)}</div>
    </a>
  );
}
