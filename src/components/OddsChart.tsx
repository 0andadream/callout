"use client";

export default function OddsChart({
  open, now, createdAt, deadline, points,
}: { open: number; now: number; createdAt: number; deadline?: number; points?: { t: number; yes: number }[] }) {
  const end = Date.now();
  const pts = [...(points && points.length ? points : [{ t: createdAt, yes: open }])];
  if (!pts.length || Math.abs(pts[pts.length - 1].yes - now) > 0.001 || end - pts[pts.length - 1].t > 1000) {
    pts.push({ t: end, yes: now });
  }
  const t0 = pts[0].t;
  const lastT = Math.max(end, ...pts.map((p) => p.t));
  // Scale to the observed window (not the deadline) so early trading isn't a thin spike.
  const t1 = lastT + Math.max(60_000, (lastT - t0) * 0.08);
  const span = Math.max(1, t1 - t0);
  const W = 640, H = 200, padL = 8, padR = 48, padT = 16, padB = 20;
  const x = (t: number) => padL + ((t - t0) / span) * (W - padL - padR);
  const y = (v: number) => padT + (1 - v) * (H - padT - padB);
  const line = pts.map((p, i) => `${i ? "L" : "M"} ${x(p.t).toFixed(1)} ${y(p.yes).toFixed(1)}`).join(" ");
  const area = `${line} L ${x(pts[pts.length - 1].t).toFixed(1)} ${y(0)} L ${x(pts[0].t).toFixed(1)} ${y(0)} Z`;
  const last = pts[pts.length - 1];
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`YES odds ${Math.round(now * 100)}%`}>
        <line x1={padL} x2={W - padR} y1={y(0.5)} y2={y(0.5)} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
        <path d={area} fill="rgba(198,255,61,0.12)" />
        <path d={line} fill="none" stroke="#c6ff3d" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last.t)} cy={y(last.yes)} r="3.5" fill="#c6ff3d" />
        <text x={W - padR + 8} y={y(last.yes) + 4} fill="#c6ff3d" fontSize="12" fontFamily="DM Sans, sans-serif" fontWeight="600">{Math.round(now * 100)}%</text>
        <text x={padL} y={H - 4} fill="#6a6a74" fontSize="10" fontFamily="DM Sans, sans-serif">open</text>
        <text x={W - padR - 24} y={H - 4} fill="#6a6a74" fontSize="10" fontFamily="DM Sans, sans-serif">now</text>
      </svg>
    </div>
  );
}
