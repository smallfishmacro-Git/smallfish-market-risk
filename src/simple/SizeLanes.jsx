import { useRef } from "react";
import { TL, alpha, day } from "../taillight/tokens.js";
import { dateTicks, logTicks, textWidth, useWidth } from "../taillight/chart.jsx";

const r1 = (v) => Math.round(v * 10) / 10;
/**
 * How large each hedge was on every day: one lane per signal or model, from 0 to 100% of the stocks, with the S&P 500 above if spx is given.
 * A tap, a drag or the arrow keys choose the day. rows: [{ name, values (0 to 1), lit, text }]. from, to: the days in view. at: the chosen day.
 */
export function SizeLanes({ dates, spx, rows, from, to, at, onPick, height = 190, label }) {
  const [ref, W] = useWidth(), drag = useRef(false), n = to - from + 1, compact = W < 640, x0 = compact ? 0 : Math.max(...rows.map((o) => textWidth(o.name, 13.5))) + 18, x1 = W - 52, lane = 22, step = compact ? 44 : 34;
  const X = (i) => x0 + ((i - from) / Math.max(1, n - 1)) * (x1 - x0), top = spx ? height + 14 : 0, H = top + rows.length * step + 24, slot = (x1 - x0) / n;
  const view = spx ? spx.slice(from, to + 1).filter((v) => v > 0) : [], lo = Math.min(...view) * 0.98, hi = Math.max(...view) * 1.02, Y = (v) => 18 + (1 - Math.log(v / lo) / Math.log(hi / lo)) * (height - 26);
  const line = () => { let d = "", last = -9; for (let i = from; i <= to; i++) { const x = X(i); if (x - last < 0.7 && i !== to) continue; last = x; d += `${d ? "L" : "M"}${r1(x)} ${r1(Y(spx[i]))}`; } return d; };
  const area = (v, base) => { let d = "", on = null; for (let i = from; i <= to; i++) { const h = v[i] ?? 0; if (h !== on) { d += `${d ? `H${r1(X(i) - slot / 2)}` : `M${r1(X(i))} ${base}`}V${r1(base - h * lane)}`; on = h; } } return `${d}H${r1(X(to) + slot / 2)}V${base}Z`; };
  const pick = (e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; onPick(Math.max(from, Math.min(to, Math.round(from + ((x - x0) / (x1 - x0)) * (n - 1))))); };
  const keys = (e) => { const s = { ArrowLeft: -1, ArrowRight: 1, PageUp: -21, PageDown: 21 }[e.key]; if (s) { e.preventDefault(); onPick(Math.max(0, Math.min(dates.length - 1, at + s))); } };
  const ticks = dateTicks(dates.slice(from, to + 1), x1 - x0, compact ? 56 : 64), px = X(at), seen = at >= from && at <= to, tag = day(dates[at]), tw = textWidth(tag, 12.5) + 14, tx = Math.max(x0, Math.min(x1 - tw, px - tw / 2));
  return (
    <div className="tl-chart sm-lanes" ref={ref}>
      <svg width={W} height={H} role="slider" tabIndex={0} aria-label={`${label}. Arrow keys change the day.`} aria-valuemin={0} aria-valuemax={dates.length - 1} aria-valuenow={at} aria-valuetext={tag} onKeyDown={keys}
        onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); pick(e); }} onPointerMove={(e) => drag.current && pick(e)} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
        <rect width={W} height={H} fill="transparent" />
        {spx && <>
          {logTicks(lo, hi, 4).map((t) => <g key={t}><line x1={x0} x2={x1} y1={r1(Y(t))} y2={r1(Y(t))} stroke={TL.grid} /><text className="tl-ax" x={x1 + 8} y={r1(Y(t)) + 4}>{t.toLocaleString("en-US")}</text></g>)}
          <path d={line()} fill="none" stroke={TL.text} strokeWidth="1.6" strokeLinejoin="round" />
          {!compact && <text x={0} y={34} style={{ fontSize: 13.5, fontWeight: 560, fill: TL.soft }}>S&P 500</text>}
        </>}
        {rows.map((o, k) => { const base = top + k * step + (compact ? 40 : 28), c = o.lit ? TL.light : TL.g2; return (
          <g key={o.name}>
            <line x1={x0} x2={x1} y1={base + 0.5} y2={base + 0.5} stroke={TL.grid} />
            <path d={area(o.values, base)} fill={alpha(c, o.lit ? 0.75 : 0.7)} shapeRendering="crispEdges" />
            <text x={0} y={compact ? base - 27 : base - 6} style={{ fontSize: 13.5, fontWeight: o.lit ? 720 : 560, fill: o.lit ? TL.text : TL.soft }}>{o.name}</text>
            <text x={W} y={base - 5} textAnchor="end" style={{ fontSize: 14, fontWeight: 720, fill: o.lit ? TL.light : o.values[at] > 0 ? TL.text : TL.quiet, fontVariantNumeric: "tabular-nums" }}>{o.text ?? `${Math.round((o.values[at] ?? 0) * 100)}%`}</text>
          </g>); })}
        {ticks.map((t) => { const x = X(from + t.i), w = textWidth(t.label) / 2; return x - w >= 0 && x + w <= W && <text key={t.i} className="tl-ax" x={r1(x)} y={H - 6} textAnchor="middle">{t.label}</text>; })}
        {seen && <g pointerEvents="none">
          <line x1={r1(px)} x2={r1(px)} y1={spx ? 16 : 0} y2={H - 22} stroke={TL.text} strokeWidth="1.5" />
          {spx && <circle cx={r1(px)} cy={r1(Y(spx[at]))} r="5" fill={TL.text} stroke={TL.page} strokeWidth="2" />}
          {spx && <><rect x={r1(tx)} y="0" width={tw} height="20" rx="5" fill={TL.raised} /><text x={r1(tx + tw / 2)} y="14" textAnchor="middle" style={{ fontSize: 12.5, fontWeight: 700, fill: TL.text }}>{tag}</text></>}
        </g>}
      </svg>
    </div>
  );
}
