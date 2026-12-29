import { TL } from "../taillight/tokens.js";
import { TONE, Tip, niceTicks, textWidth, useReading, useWidth } from "../taillight/chart.jsx";

/** One reading on a scale, with the levels that matter. marks: [{ at, label }]. */
export function Meter({ name, value, text, max = 100, marks = [], lit, sub, children }) {
  const at = (v) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className={`sm-meter${lit ? " lit" : ""}`}>
      <div className="sm-meter-head"><span>{name}</span><b>{text}</b></div>
      {value != null && <div className="sm-track" aria-hidden="true"><i style={{ width: at(value) }} />{marks.map((m) => <s key={m.at} style={{ left: at(m.at) }} />)}</div>}
      {value != null && marks.length > 0 && <div className="sm-marks">{marks.map((m) => <span key={m.at} style={{ left: at(m.at) }} className={m.at / max > 0.8 ? "end" : m.at / max < 0.15 ? "start" : undefined}>{m.label}</span>)}</div>}
      {children}
      {sub && <div className="sm-sub">{sub}</div>}
    </div>
  );
}

/** Closes in a row that a hedge size still needs: one dot each, two in all. now: this size is the one in force. */
export function Steps({ rows }) {
  return (
    <div className="sm-steps">{rows.map((r) => (
      <div key={r.name} className={r.now ? "now" : undefined}><b>{r.name}</b><span>{r.need}</span>
        <span className="sm-dots" aria-hidden="true"><i className={r.done > 0 ? "on" : undefined} /><i className={r.done > 1 ? "on" : undefined} /></span><em>{r.now ? "In force" : r.done > 1 ? "Reached" : `${r.done} of 2`}</em>
      </div>))}
    </div>
  );
}

/** Two values per row on one scale: the lit bar and the grey one to compare it with. rows: [{ name, a, b }]; a null value leaves a gap. sign: draw bars only for gains (1) or losses (-1). */
export function Pairs({ rows, format, names, max, sign = 0 }) {
  const top = max || Math.max(...rows.flatMap((r) => [Math.abs(r.a ?? 0), Math.abs(r.b ?? 0)])) || 1, w = (v) => (v * sign < 0 ? 0 : Math.abs(v ?? 0) / top);
  return (
    <div>
      <div className="tl-key">{names.map((n, i) => <span key={n} className="tl-key-item"><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" rx="2" fill={i ? TL.g3 : TL.light} /></svg>{n}</span>)}</div>
      <div className="sm-pairs">{rows.map((r) => (
        <div key={r.name} className="sm-pair"><span className="sm-pair-name">{r.name}</span>
          <span className="sm-pair-bars">{[r.a, r.b].map((v, i) => <span key={i} className={i ? "b" : "a"}><i style={{ width: `calc((100% - 58px) * ${w(v)})` }} /><em>{v == null ? "—" : format(v)}</em></span>)}</span>
        </div>))}
      </div>
    </div>
  );
}

/** Profit and loss against the move of the index. lines: [{ name, tone, at(move) }], from and to in shares. */
export function Payoff({ lines, from = -0.25, to = 0.15, height = 320, format }) {
  const [ref, W] = useWidth(), n = 81, xs = Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1)), data = lines.map((l) => xs.map(l.at)), all = data.flat();
  const lo = Math.min(...all), hi = Math.max(...all), ticks = niceTicks(lo, hi, 5), x0 = Math.ceil(Math.max(...ticks.map((t) => textWidth(format(t))))) + 12, x1 = W - 8, top = 10, bottom = height - 28;
  const X = (m) => x0 + ((m - from) / (to - from)) * (x1 - x0), Y = (v) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top), [i, on, box] = useReading(n, x0, x1), name = (m) => `${m > 0 ? "+" : m < 0 ? "−" : ""}${Math.abs(Math.round(m * 1000) / 10)}%`;
  return (
    <div>
      <div className="tl-key">{lines.map((l) => <span key={l.name} className="tl-key-item"><svg width="18" height="10" aria-hidden="true"><path d="M1 5H17" stroke={TONE[l.tone]} strokeWidth="3" strokeLinecap="round" /></svg>{l.name}</span>)}</div>
      <div className="tl-chart" ref={ref}>
        <svg width={W} height={height} aria-hidden="true">
          {ticks.map((t) => <g key={t}><line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? TL.base : TL.grid} strokeWidth={t === 0 ? 1.5 : 1} /><text className="tl-ax" x={x0 - 9} y={Y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
          {[-0.2, -0.1, 0, 0.1].map((m) => <g key={m}><line x1={X(m)} x2={X(m)} y1={top} y2={bottom} stroke={m === 0 ? TL.base : TL.grid} /><text className="tl-ax" x={X(m)} y={height - 8} textAnchor="middle">{m === 0 ? "S&P today" : name(m)}</text></g>)}
          {data.map((v, k) => <path key={k} d={v.map((y, j) => `${j ? "L" : "M"}${X(xs[j]).toFixed(1)} ${Y(y).toFixed(1)}`).join("")} fill="none" stroke={TONE[lines[k].tone]} strokeWidth={lines[k].tone === "light" ? 3 : 2} strokeLinejoin="round" />)}
        </svg>
        <div className="tl-hit" ref={box} tabIndex={0} role="group" aria-label="Profit and loss of the portfolio. Arrow keys read the values." {...on}>
          {i != null && <><svg width={W} height={height} aria-hidden="true"><line x1={X(xs[i])} x2={X(xs[i])} y1={top} y2={bottom} stroke={TL.quiet} opacity="0.7" />{data.map((v, k) => <circle key={k} cx={X(xs[i])} cy={Y(v[i])} r="4.2" fill={TONE[lines[k].tone]} stroke={TL.page} strokeWidth="2" />)}</svg>
            <Tip x={X(xs[i])} W={W} top={top} head={`S&P 500 ${name(xs[i])}`} rows={lines.map((l, k) => [l.name, format(data[k][i]), l.tone === "light"])} /></>}
        </div>
      </div>
    </div>
  );
}
