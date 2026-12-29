import { useMemo, useState } from "react";
import { num, pc, pct, signed, useNarrow } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Section, Segmented, Stat, Stats } from "../taillight/ui.jsx";
import { TimeChart } from "../taillight/chart.jsx";
import { Pairs } from "./visuals.jsx";

// ═══════════════════════════════════════════════════════════════
// RESULTS: the model against buy and hold, simulated again every night (market_risk_evidence.json)
// ═══════════════════════════════════════════════════════════════
const WHY = { Score: "Hedge score", Alert: "Correlation alert", Rally: "Rally hedge" };
export function Record({ e, m }) {
  const list = e.tables.filter((t) => t.key !== "live" && t.rows?.some((r) => r?.key === "dynamic")), [per, setPer] = useState(list[0].key), narrow = useNarrow(), t = list.find((x) => x.key === per), row = (k) => t.rows.find((r) => r?.key === k), a = row("dynamic"), b = row("hold"), closed = m?.hedges.filter((h) => h.end && h.start >= t.start) || [], won = closed.filter((h) => h.result > 0).length;
  const c = useMemo(() => {
    const v = e.curve, i = Math.max(v.dates.findIndex((x) => x >= t.start), v.dynamic.findIndex((x) => x != null)), cut = (s) => s.slice(i).map((x) => (x / s[i]) * 100), low = (s) => { let m = 0; return s.map((x) => { m = Math.max(m, x); return (x / m - 1) * 100; }); }, A = cut(v.dynamic), B = cut(v.hold);
    return { dates: v.dates.slice(i), A, B, a: low(A), b: low(B) };
  }, [e, t]);
  const all = [...c.A, ...c.B].filter((x) => x > 0), storms = e.periods.filter((p) => p.kind === "storm" && p.rows.dynamic != null).slice().reverse();
  return (
    <>
      <div className="tl-bar"><Segmented ariaLabel="Period" options={list.map((x) => [x.key, x.name.split(",")[0]])} value={per} onChange={setPer} /></div>
      <Stats min={150}>
        <Stat label="Return a year" value={pc(a.cagr)} tone="lit" size="big" sub={`Buy and hold ${pc(b.cagr)}`} />
        <Stat label="Worst fall" value={pc(a.fall, 0)} size="big" sub={`Buy and hold ${pc(b.fall, 0)}`} />
        <Stat label="Return per unit of risk" value={num(a.sharpe, 2)} size="big" sub={`Buy and hold ${num(b.sharpe, 2)}`} />
        {closed.length > 0 && <Stat label="Hedges that made money" value={`${won} of ${closed.length}`} size="big" sub="Closed futures hedges" />}
      </Stats>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.75fr) minmax(0, 1fr)", marginTop: 26 }}>
        <Section title="Growth of 100" note="Simulated, not live. The rules were built with these years in view, so expect less.">
          <TimeChart dates={c.dates} height={narrow ? 400 : 480} label="The model against buy and hold" keyItems={[{ name: "Model", tone: "light" }, { name: "Buy and hold", tone: "g2" }]}
            panels={[{ title: "Value, log scale", share: 1.6, scale: "log", domain: [Math.min(...all) * 0.96, Math.max(...all) * 1.05], format: (v) => num(v), lines: [{ values: c.B, tone: "g2", end: "" }, { values: c.A, tone: "light", fish: true, end: "" }] }, { title: "Below the last peak", share: 1, domain: [Math.min(...c.a, ...c.b) - 2, 0], format: (v) => `${num(v)}%`, lines: [{ values: c.b, tone: "g2", area: 0.16 }, { values: c.a, tone: "light" }] }]}
            tip={(i) => ({ head: day(c.dates[i]), rows: [["Model", num(c.A[i]), true], ["Buy and hold", num(c.B[i])], ["Model, below its peak", pc(c.a[i], 0), true], ["Buy and hold, below its peak", pc(c.b[i], 0)]] })} />
        </Section>
        <Section title="In every large fall" sub="Result from top to bottom"><Pairs sign={-1} names={["Model", "Buy and hold"]} format={(v) => (v > 0.5 ? `+${pc(v, 0)}` : pc(v, 0))} rows={storms.map((p) => ({ name: `${p.name.replace("US downgrade, euro crisis", "Euro crisis").replace("Inflation and rate rises", "Rate rises").replace("Flash crash and Greece", "Flash crash")} ${p.start.slice(0, 4)}`, a: p.rows.dynamic, b: p.rows.hold }))} /></Section>
      </div>
    </>
  );
}

export function EveryHedge({ m }) {
  const [from, setFrom] = useState("2011"), narrow = useNarrow(), rows = m.hedges.filter((h) => h.start >= from), v = rows.map((h) => (h.result ?? 0) * 100), shut = rows.filter((h) => h.end && h.result != null).map((h) => h.result * 100), mean = (s) => s.reduce((t, x) => t + x, 0) / s.length, up = shut.filter((x) => x > 0), down = shut.filter((x) => x <= 0);
  return (
    <div style={{ marginTop: 34 }}>
      <Section title="Every hedge" sub="Added to the portfolio, percent" aside={<Segmented ariaLabel="From" options={[["2020", "Since 2020"], ["2011", "Since 2011"], ["1900", "All"]]} value={from} onChange={setFrom} />} note={up.length && down.length ? `${up.length} closed hedges gained ${pc(mean(up))} on average, ${down.length} lost ${pc(-mean(down))}.` : undefined}>
        <TimeChart time={false} dates={rows.map((h) => h.start)} height={narrow ? 250 : 290} label="Result of every hedge" panels={[{ share: 1, domain: [Math.min(...v, 0) - 1, Math.max(...v, 0) + 1], format: (x) => `${num(x)}%`, bars: [{ values: v, base: 0, tone: (x) => (x > 0 ? "light" : "g3") }] }]}
          tip={(i) => { const h = rows[i]; return { head: `${day(h.start)} to ${h.end ? day(h.end) : "today"}`, rows: [["Result", pct(h.result), h.result > 0], ["S&P 500", pct(h.move)], ["Opened by", WHY[h.why] || h.why], ["Size", signed(h.size * 100, 0).replace("+", "")]] }; }} />
      </Section>
    </div>
  );
}
