import { useMemo, useState } from "react";
import { computeBacktest, sliceByTf } from "../logic.js";
import { num, pc, useNarrow } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Range, Section, Segmented, Signal, Stat, Stats } from "../taillight/ui.jsx";
import { Key } from "../taillight/chart.jsx";
import { EquityCurveChart, RegimeChart } from "../charts.jsx";
import { Pairs } from "./visuals.jsx";

// ═══════════════════════════════════════════════════════════════
// TREND HEALTH: the score against the S&P 500, and its backtest (market_risk.json, calculated here by computeBacktest)
// ═══════════════════════════════════════════════════════════════
const TF = ["1Y", "2Y", "5Y", "10Y", "ALL"], LEVELS = [45, 50, 55, 60, 70].map((v) => [v, `${v}%`]);
const p100 = (v, d = 1) => (v == null ? "—" : pc(v * 100, d)), plus = (v) => `${v > 0 ? "+" : ""}${p100(v)}`;

export default function Health({ data }) {
  const [tf, setTf] = useState("5Y"), [span, setSpan] = useState("ALL"), [level, setLevel] = useState(55), narrow = useNarrow(), m = data.metrics || {}, t = data.thm;
  const c = useMemo(() => { const { dates, arrays } = sliceByTf(t.dates, [t.spx, t.trend, t.composite], tf); return { dates, spx: arrays[0], trend: arrays[1], score: arrays[2] }; }, [t, tf]);
  const b = useMemo(() => computeBacktest(data, "THM", level, span), [data, level, span]), s = b?.stats;
  return (
    <>
      <div className="tl-first">
        <Section title="Trend Health" sub={<Signal kind={m.thmBull ? "on" : "ring"}>{m.thmScore}% {m.thmBull ? "BULL" : "BEAR"}{m.thmRegimeDate ? ` since ${day(m.thmRegimeDate)}` : ""}</Signal>} aside={<Range label="" options={TF} value={tf} onChange={setTf} />} note={<>Share of its indicators that are bullish. Above 55% is BULL. <a href="#earlier">See each indicator</a></>}>
          <Key style={{ margin: "0 0 6px" }} items={[{ name: "BULL", shape: "bar", tone: "light" }, { name: "BEAR", shape: "band" }]} />
          <RegimeChart dates={c.dates} spx={c.spx} trend={c.trend} indicator={c.score} indLabel="Trend Health, %" indFormat={(v) => `${v.toFixed(0)}%`} height={narrow ? 400 : 470} />
        </Section>
      </div>
      {s && <div style={{ marginTop: 34 }}>
        <Section title="Backtest" sub="Stocks while BULL, cash while BEAR" aside={<Range label="" options={TF} value={span} onChange={setSpan} />}>
          <div className="tl-bar" style={{ marginTop: 4 }}><Segmented label="BULL above" options={LEVELS} value={level} onChange={setLevel} /></div>
          <Stats min={150}>
            <Stat label="Return a year" value={p100(s.cagr ?? s.totalReturn)} tone="lit" size="big" sub={`Buy and hold ${p100(s.bhCagr ?? s.bhReturn)}`} />
            <Stat label="Worst fall" value={p100(-s.maxDD, 0)} size="big" sub={`Buy and hold ${p100(-s.bhMaxDD, 0)}`} />
            <Stat label="Return per unit of risk" value={s.sharpe == null ? "—" : num(s.sharpe, 2)} size="big" sub={`Buy and hold ${num(s.bhSharpe, 2)}`} />
            <Stat label="Total return" value={p100(s.totalReturn, 0)} size="big" sub={`Buy and hold ${p100(s.bhReturn, 0)}`} />
            <Stat label="Time in stocks" value={p100(s.bullDays / (s.bullDays + s.bearDays), 0)} size="big" sub={`${num(s.entries)} BULL signals`} />
          </Stats>
          <div className="tl-cols" style={{ "--cols": "minmax(0, 1.75fr) minmax(0, 1fr)", marginTop: 26 }}>
            <Section title="Growth of 100" note="Simulated on closing prices, without dividends, interest or costs. Later revisions of economic data make the past look better than it was.">
              <EquityCurveChart dates={b.equity.dates} strategy={b.equity.strategy} buyHold={b.equity.buyHold} height={narrow ? 380 : 470} />
            </Section>
            <div className="tl-stack">
              <Section title="S&P 500 after a BULL signal" sub="Average return">
                <Pairs sign={1} names={["After a signal", "Any day"]} format={plus} rows={b.horizonStats.filter((h) => h.count).map((h) => ({ name: SPAN[h.key], a: h.avg, b: h.allDayAvg }))} />
              </Section>
              <Section title="How often it was higher" note={<a href="#earlier/backtest">Every signal and the long-term model</a>}>
                <Pairs max={1} names={["After a signal", "Any day"]} format={(v) => p100(v, 0)} rows={b.horizonStats.filter((h) => h.count).map((h) => ({ name: SPAN[h.key], a: h.winRate, b: h.allDayWin }))} />
              </Section>
            </div>
          </div>
        </Section>
      </div>}
    </>
  );
}
const SPAN = { "1M": "1 month", "3M": "3 months", "6M": "6 months", "1Y": "1 year", "3Y": "3 years" };
