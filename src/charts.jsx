import { useEffect, useState } from "react";
import { TL, day } from "./taillight/tokens.js";
import { ZoomSlider } from "./taillight/ui.jsx";
import { TimeChart, extent } from "./taillight/chart.jsx";

const whole = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const signed = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
const finite = (a) => a.filter((v) => v != null && isFinite(v));
const None = () => <p className="tl-sub" style={{ padding: "14px 0" }}>No data for this period.</p>;

/** The rows in view, as [first, last + 1]. A new period starts at its full length. */
function useWindow(total) {
  const [zoomStart, setZoomStart] = useState(0);
  const [zoomEnd, setZoomEnd] = useState(total);
  useEffect(() => { setZoomStart(0); setZoomEnd(total); }, [total]);
  const zs = Math.max(0, Math.min(zoomStart, total - 2));
  const ze = Math.max(zs + 2, Math.min(zoomEnd, total));
  const slider = (dates) => total >= 10 && <ZoomSlider totalCount={total} zoomStart={zs} zoomEnd={ze - 1} dates={dates} onChange={(s, e) => { setZoomStart(s); setZoomEnd(e + 1); }} />;
  return { zs, ze, slider };
}

// ═══════════════════════════════════════════════════════════════
// RegimeChart: the S&P 500, shaded while the model is BEAR, a lit strip under it while it is BULL.
// The shade grows with the distance of the composite from the middle of its scale.
// ═══════════════════════════════════════════════════════════════
export function RegimeChart({ dates, spx, trend, indicator, indLabel, indFormat = (v) => v.toFixed(1), step, height = 420, bandMin = 0, bandMax = 100 }) {
  const { zs, ze, slider } = useWindow(dates.length);
  if (dates.length < 2) return <None />;
  const zDates = dates.slice(zs, ze), zSpx = spx.slice(zs, ze), zTrend = trend.slice(zs, ze);
  const zIndicator = indicator ? indicator.slice(zs, ze) : null, n = zDates.length;
  const spxV = zSpx.filter((v) => v > 0);
  if (spxV.length < 1) return <None />;

  const BG_MIN_OP = 0.05, BG_MAX_OP = 0.32, BG_QUANT = 0.02; // near the middle: barely shaded; at the end of the scale: strongest
  const bandCenter = (bandMin + bandMax) / 2, bandHalf = (bandMax - bandMin) / 2 || 1;
  const segOpacity = (v) => {
    let t = (v != null && isFinite(v)) ? Math.abs(v - bandCenter) / bandHalf : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.round((BG_MIN_OP + t * (BG_MAX_OP - BG_MIN_OP)) / BG_QUANT) * BG_QUANT;
  };
  const bands = [], strips = [];
  for (let i = 0; i < n; i++) {
    const bull = zTrend[i] === 1, op = zIndicator ? segOpacity(zIndicator[i]) : 0.14;
    const list = bull ? strips : bands, last = list[list.length - 1];
    if (last && last.to === i - 1 && (bull || last.opacity === op)) last.to = i;
    else list.push(bull ? { from: i, to: i, tone: "light" } : { from: i, to: i, fill: TL.g2, opacity: op });
  }
  // Last regime change, on the full series; drawn only when it is in view
  let lastChgIdx = -1;
  for (let i = trend.length - 1; i > 0; i--) if (trend[i] !== trend[i - 1]) { lastChgIdx = i; break; }
  const local = lastChgIdx - zs, now = trend[trend.length - 1] === 1 ? "BULL" : "BEAR";
  const events = lastChgIdx > 0 && local >= 0 && local < n ? [{ i: local, label: `${now} since ${day(dates[lastChgIdx])}`, low: true }] : [];

  const panels = [{
    title: "S&P 500, log scale", share: 1.5, scale: "log", domain: [Math.exp(Math.log(Math.min(...spxV)) - 0.04), Math.exp(Math.log(Math.max(...spxV)) + 0.04)], format: whole,
    bands, strips, lines: [{ name: "S&P 500", values: zSpx.map((v) => (v > 0 ? v : null)), tone: "soft", end: true }],
  }];
  if (zIndicator) panels.push({ title: indLabel, share: 1, domain: extent([zIndicator], 0.05), format: (v) => String(+v.toFixed(1)), lines: [{ name: now, values: zIndicator, tone: "light", fish: true, step, end: indFormat(zIndicator[n - 1]) }] });
  return (
    <div>
      <TimeChart dates={zDates} height={height} label={`S&P 500 while the model is BULL or BEAR${indLabel ? `, and the ${indLabel}` : ""}`} panels={panels} events={events} keyItems={[]}
        tip={(i) => ({ head: day(zDates[i]), rows: [["S&P 500", zSpx[i]?.toLocaleString("en-US", { maximumFractionDigits: 1 })], ["Model", zTrend[i] === 1 ? "BULL" : "BEAR", zTrend[i] === 1], zIndicator && zIndicator[i] != null && [indLabel, zIndicator[i].toFixed(1)]] })} />
      {slider(dates)}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// EquityCurveChart: strategy against buy and hold, and the fall of each from its peak
// ═══════════════════════════════════════════════════════════════
export function EquityCurveChart({ dates, strategy, buyHold, height = 480 }) {
  const { zs, ze, slider } = useWindow(dates.length);
  if (dates.length < 2) return null;
  const zDates = dates.slice(zs, ze), zStrategy = strategy.slice(zs, ze), zBuyHold = buyHold.slice(zs, ze);
  const allVals = finite([...zStrategy, ...zBuyHold]);
  const computeDD = (vals) => {
    const dd = [];
    let peak = 0;
    for (const v of vals) {
      if (v != null && v > peak) peak = v;
      dd.push(peak > 0 ? (v - peak) / peak : 0);
    }
    return dd;
  };
  const stratDD = computeDD(zStrategy), bhDD = computeDD(zBuyHold);
  const ddMin = Math.min(0, Math.min(...finite([...stratDD, ...bhDD]))) * 1.05;
  const total = (a) => (a.length >= 2 ? (a[a.length - 1] / a[0] - 1) * 100 : 0);
  return (
    <div>
      <TimeChart dates={zDates} height={height} label="Growth of 100 with the strategy and with buy and hold, and the drawdown of each"
        panels={[
          { share: 2, domain: [Math.min(...allVals) * 0.98, Math.max(...allVals) * 1.02], format: whole, count: 5,
            lines: [{ name: "Buy and hold", values: zBuyHold, tone: "g2", end: signed(total(zBuyHold)) }, { name: "Strategy", values: zStrategy, tone: "light", fish: true, end: signed(total(zStrategy)) }] },
          { title: "Drawdown", share: 1, domain: [ddMin || -0.01, 0], format: (v) => `${(v * 100).toFixed(0)}%`, count: 3,
            lines: [{ values: bhDD, tone: "g2", area: 0.14 }, { values: stratDD, tone: "light", area: 0.12 }] },
        ]}
        tip={(i) => ({ head: day(zDates[i]), rows: [["Strategy", zStrategy[i]?.toFixed(1), true], ["Buy and hold", zBuyHold[i]?.toFixed(1)], ["Strategy, from its peak", `${(stratDD[i] * 100).toFixed(1)}%`, true], ["Buy and hold, from its peak", `${(bhDD[i] * 100).toFixed(1)}%`]] })} />
      {slider(dates)}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SimpleChart: one series over time, with an area under it if asked
// ═══════════════════════════════════════════════════════════════
export function SimpleChart({ dates, values, tone = "soft", label = "", yFormat = (v) => v.toFixed(2), height = 220, areaFill = false, areaBase = null, step }) {
  const { zs, ze, slider } = useWindow(dates.length);
  if (dates.length < 2) return <None />;
  const zDates = dates.slice(zs, ze), zVals = values.slice(zs, ze), valid = finite(zVals);
  if (valid.length < 1) return <None />;
  const mn = areaBase != null ? Math.min(areaBase, Math.min(...valid)) : Math.min(...valid) * 0.98, mx = Math.max(...valid) * 1.02;
  return (
    <div>
      <TimeChart dates={zDates} height={height} label={label}
        panels={[{ domain: [mn, mx > mn ? mx : mn + 1], format: yFormat, count: 3, lines: [{ name: "Now", values: zVals, tone, step, area: areaFill ? 0.2 : undefined, from: areaBase ?? undefined, end: true }] }]}
        tip={(i) => ({ head: day(zDates[i]), rows: [[label, zVals[i] == null ? "—" : yFormat(zVals[i])]] })} />
      {slider(dates)}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// PairChart: two series on one scale, or one above the other when their scales differ
// ═══════════════════════════════════════════════════════════════
export function PairChart({ dates, a, b, apart = false, height = 230 }) {
  if (dates.length < 2) return <None />;
  const line = (s, tone) => ({ name: s.label, values: s.values, tone, end: true });
  const panel = (list, extra) => ({ domain: extent(list.map((s) => s.values), 0.08), format: list[0].fmt, count: 4, ...extra });
  return (
    <TimeChart dates={dates} height={height} label={`${a.label} and ${b.label}`} keyItems={apart ? [] : [{ name: a.label, tone: "text" }, { name: b.label, tone: "g2" }]}
      panels={apart
        ? [panel([a], { title: a.name, lines: [line(a, "text")] }), panel([b], { title: b.name, lines: [line(b, "g1")] })]
        : [panel([a, b], { lines: [line(b, "g2"), line(a, "text")] })]}
      tip={(i) => ({ head: day(dates[i]), rows: [a, b].map((s) => [s.label, s.values[i] == null ? "—" : s.fmt(s.values[i])]) })} />
  );
}

// ═══════════════════════════════════════════════════════════════
// ProbabilityChart: a share between 0 and 100% with its threshold
// ═══════════════════════════════════════════════════════════════
export function ProbabilityChart({ dates, values, threshold = 0.40, height = 220 }) {
  const { zs, ze, slider } = useWindow(dates.length);
  if (dates.length < 2) return <None />;
  const zDates = dates.slice(zs, ze), zVals = values.slice(zs, ze), fmt = (v) => `${(v * 100).toFixed(0)}%`;
  return (
    <div>
      <TimeChart dates={zDates} height={height} label="Probability of a drawdown, with its threshold"
        panels={[{ domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], format: fmt, rules: [{ y: threshold, label: `Threshold ${fmt(threshold)}` }], lines: [{ name: "Now", values: zVals, tone: "text", area: 0.1, end: true }] }]}
        tip={(i) => ({ head: day(zDates[i]), rows: zVals[i] == null ? [] : [["P(drawdown)", `${(zVals[i] * 100).toFixed(1)}%`], ["Signal", zVals[i] >= threshold ? "Risk off" : "Risk on", zVals[i] < threshold]] })} />
      {slider(dates)}
    </div>
  );
}
