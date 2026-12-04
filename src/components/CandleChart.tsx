"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createChart, CandlestickSeries, HistogramSeries, ColorType, CrosshairMode } from "lightweight-charts";

export type Trade = { t: number; yes: number; amount?: number; side?: string; sig?: string | null };
const TFS = [
  { id: "auto", label: "Auto" },
  { id: "60", label: "1m" },
  { id: "300", label: "5m" },
  { id: "900", label: "15m" },
  { id: "3600", label: "1h" },
] as const;

function pickBucket(t0: number, now: number, nTrades: number) {
  const span = Math.max(1, now - t0);
  if (span <= 6 * 60) return 15; // brand new market: show each bet as its own candle
  if (span <= 40 * 60) return 60;
  if (nTrades < 8 || span <= 3 * 3600) return 300;
  if (span <= 24 * 3600) return 900;
  return 3600;
}

export function buildCandles(seed: Trade, trades: Trade[], now: number, bucket: number, currentYes?: number) {
  const pts: Trade[] = [{ t: seed.t, yes: seed.yes, amount: seed.amount || 0 }, ...trades];
  const last = pts[pts.length - 1];
  const closeNow = typeof currentYes === "number" ? currentYes : last.yes;
  if (now - last.t > 1) pts.push({ t: now, yes: closeNow, amount: 0 });
  const t0 = Math.floor(pts[0].t / bucket) * bucket;
  const tEnd = Math.max(t0, Math.floor(now / bucket) * bucket);
  let i = 0;
  let prev = pts[0].yes;
  const out: { time: number; open: number; high: number; low: number; close: number; volume: number }[] = [];
  for (let t = t0; t <= tEnd; t += bucket) {
    const t1 = t + bucket;
    const inB: Trade[] = [];
    while (i < pts.length && pts[i].t < t1) {
      if (pts[i].t >= t) inB.push(pts[i]);
      i++;
    }
    if (inB.length) {
      const o = prev;
      const prices = [o, ...inB.map((p) => p.yes)];
      const c = inB[inB.length - 1].yes;
      out.push({
        time: t,
        open: o,
        high: Math.max(...prices),
        low: Math.min(...prices),
        close: c,
        volume: inB.reduce((a, p) => a + (p.amount || 0), 0),
      });
      prev = c;
    } else {
      out.push({ time: t, open: prev, high: prev, low: prev, close: prev, volume: 0 });
    }
  }
  // lightweight-charts wants unique ascending times; values as 0-100
  return out.map((c) => ({
    time: c.time as number,
    open: round2(c.open * 100),
    high: round2(c.high * 100),
    low: round2(c.low * 100),
    close: round2(c.close * 100),
    volume: round2(c.volume),
  }));
}
const round2 = (n: number) => Math.round(n * 100) / 100;

function fmtTime(ts: number, bucket: number) {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const mon = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getUTCMonth()];
  if (bucket >= 86400) return `${d.getUTCDate()} ${mon} ${d.getUTCFullYear()}`;
  return `${d.getUTCDate()} ${mon} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${bucket < 60 ? ":" + pad(d.getUTCSeconds()) : ""} UTC`;
}

export default function CandleChart({
  seed, trades, yes, compact,
}: { seed: Trade; trades: Trade[]; yes?: number; compact?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [tf, setTf] = useState("auto");
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(id);
  }, []);
  const bucket = tf === "auto" ? pickBucket(seed.t, now, trades.length) : Number(tf);
  const data = useMemo(() => buildCandles(seed, trades, now, bucket, yes), [seed, trades, now, bucket, yes]);

  useEffect(() => {
    const el = wrap.current;
    if (!el || !data.length) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8e8e98",
        fontFamily: "DM Sans, system-ui, sans-serif",
        fontSize: compact ? 11 : 12,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.05)" },
        horzLines: { color: "rgba(255,255,255,0.05)" },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)", scaleMargins: { top: 0.08, bottom: compact ? 0.18 : 0.24 } },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: bucket < 900, fixLeftEdge: true, rightOffset: 2 },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: "rgba(255,255,255,0.25)", labelBackgroundColor: "#16171c" }, horzLine: { color: "rgba(255,255,255,0.25)", labelBackgroundColor: "#16171c" } },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#c6ff3d",
      downColor: "#ff4d7a",
      borderUpColor: "#c6ff3d",
      borderDownColor: "#ff4d7a",
      wickUpColor: "#c6ff3d",
      wickDownColor: "#ff4d7a",
      priceLineVisible: true,
      priceLineColor: "rgba(198,255,61,0.45)",
      lastValueVisible: true,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });
    candles.setData(data.map((c) => ({ time: c.time as any, open: c.open, high: c.high, low: c.low, close: c.close })));
    const vol = chart.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: compact ? 0.82 : 0.78, bottom: 0 }, borderVisible: false });
    vol.setData(data.map((c) => ({
      time: c.time as any,
      value: c.volume,
      color: c.close >= c.open ? "rgba(198,255,61,0.4)" : "rgba(255,77,122,0.4)",
    })));
    chart.timeScale().fitContent();

    const tipEl = tip.current;
    const onMove = (param: any) => {
      if (!tipEl) return;
      if (!param.time || !param.point || param.point.x < 0 || param.point.y < 0) {
        tipEl.style.display = "none";
        return;
      }
      const v = param.seriesData.get(candles) as any;
      const ev = param.seriesData.get(vol) as any;
      if (!v) { tipEl.style.display = "none"; return; }
      const up = v.close >= v.open;
      const chg = v.open ? ((v.close - v.open) / v.open) * 100 : 0;
      tipEl.style.display = "block";
      const w = el.clientWidth;
      const left = param.point.x + 12 + 180 > w ? param.point.x - 188 : param.point.x + 12;
      tipEl.style.left = Math.max(8, left) + "px";
      tipEl.style.top = Math.max(8, param.point.y - 16) + "px";
      tipEl.innerHTML = `<div class="ct-t">${fmtTime(Number(param.time), bucket)}</div>
        <div class="ct-row"><span>O</span><b>${v.open.toFixed(2)}</b></div>
        <div class="ct-row"><span>H</span><b>${v.high.toFixed(2)}</b></div>
        <div class="ct-row"><span>L</span><b>${v.low.toFixed(2)}</b></div>
        <div class="ct-row"><span>C</span><b style="color:${up ? "var(--yes)" : "var(--no)"}">${v.close.toFixed(2)}</b></div>
        <div class="ct-row"><span>Vol</span><b>${(ev?.value ?? 0).toFixed(2)} mUSDC</b></div>
        <div class="ct-row"><span>Chg</span><b style="color:${chg >= 0 ? "var(--yes)" : "var(--no)"}">${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%</b></div>`;
    };
    chart.subscribeCrosshairMove(onMove);
    return () => { chart.unsubscribeCrosshairMove(onMove); chart.remove(); };
  }, [data, compact, bucket]);

  return (
    <div className={"candle-wrap" + (compact ? " compact" : "")}>
      <div className="candle-bar">
        <span className="candle-label">YES ¢</span>
        <div className="amt candle-tf">
          {TFS.map((t) => (
            <button key={t.id} className={tf === t.id ? "on" : ""} onClick={() => setTf(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="candle-plot">
        <div className="candle-host" ref={wrap} />
        <div className="candle-tip" ref={tip} />
      </div>
    </div>
  );
}
