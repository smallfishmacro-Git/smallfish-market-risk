import { useState, useMemo } from "react";
import { TF_LIST, alignTwo, dv, normTo100, sliceByTf } from "./logic.js";
import { EquityCurveChart, ProbabilityChart, SimpleChart } from "./charts.jsx";
import { TL, day } from "./taillight/tokens.js";
import { Failure, Loading, Pill, Range, Section, Signal, Stat, Stats } from "./taillight/ui.jsx";

// Volatility signals: Part 3 combined rule and ML logistic regression.
// Not on a tab at the moment; kept ready, in the same design as the pages that are.

const riskKind = (sig) => (sig === "RISK-ON" ? "on" : "ring");
const riskName = (sig) => (sig === "RISK-ON" ? "Risk on" : sig === "RISK-OFF" ? "Risk off" : sig || "—");

function Performance({ perf: p, bhPerf: bh }) {
  return (
    <Stats min={110} style={{ marginTop: 16 }}>
      <Stat label="CAGR" value={`${p.cagr?.toFixed(1)}%`} tone="lit" />
      <Stat label="Sharpe" value={p.sharpe?.toFixed(2)} />
      <Stat label="Max drawdown" value={`${p.max_drawdown?.toFixed(1)}%`} />
      <Stat label="Buy and hold CAGR" value={`${bh.cagr?.toFixed(1)}%`} />
    </Stats>
  );
}

function Transactions({ rows }) {
  return (
    <Section title="Transaction history" sub="Last two years">
      {!rows || rows.length === 0 ? <p className="tl-sub">No transactions.</p> : (
        <div className="tl-scroll" style={{ maxHeight: 300 }}><table className="tl-table stick tight">
          <thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col" className="r">S&P 500</th></tr></thead>
          <tbody>
            {[...rows].reverse().map((t, i) => (
              <tr key={i}>
                <th scope="row">{day(t.date)}</th>
                <td><Signal kind={t.action === "ENTER" ? "on" : "ring"}>{t.action === "ENTER" ? "Enter" : "Exit"}</Signal></td>
                <td className="r">{t.spx?.toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Section>
  );
}

export default function VolatilityView({ data, loading, error, onRetry }) {
  const [p3EqTf, setP3EqTf] = useState("ALL");
  const [p3SigTf, setP3SigTf] = useState("ALL");
  const [mlEqTf, setMlEqTf] = useState("ALL");
  const [mlSigTf, setMlSigTf] = useState("ALL");

  // Memoize all derived data so it only recomputes when `data` changes
  const derived = useMemo(() => {
    if (!data) return null;
    const cs = data.current_signals || {};
    const perf = data.performance || {};
    const ec = data.equity_curves || {};
    const sc = data.signal_charts || {};
    const txns = data.transactions || {};

    const ecSpx = dv(ec.spx);
    return {
      p3: cs.part3_rule || {},
      ml: cs.ml_logreg || {},
      p3Perf: perf.part3_rule || {},
      mlPerf: perf.ml_logreg || {},
      bhPerf: perf.buy_hold || {},
      p3Aligned: alignTwo(dv(ec.part3_rule), ecSpx),
      mlAligned: alignTwo(dv(ec.ml_logreg), ecSpx),
      scP3: dv(sc.part3_rule),
      scMl: dv(sc.ml_probability),
      txns,
    };
  }, [data]);

  if (loading) return <Loading>Fetching the volatility signals</Loading>;
  if (error) return <Failure onRetry={onRetry}>The data service answered: {error}</Failure>;
  if (!derived) return null;

  const { p3, ml, p3Perf, mlPerf, bhPerf, p3Aligned, mlAligned, scP3, scMl, txns } = derived;
  const p3Signals = p3.individual_signals || {};
  const p3Features = p3.feature_values || {};
  const pair = (a, tf) => { if (!a) return null; const { dates, arrays } = sliceByTf(a.dates, [a.strategy, a.buyHold], tf); return { dates, strategy: normTo100(arrays[0]), buyHold: normTo100(arrays[1]) }; };
  const one = (a, tf) => { if (!a) return null; const { dates, arrays } = sliceByTf(a.dates, [a.vals], tf); return { dates, vals: arrays[0] }; };
  const p3Eq = pair(p3Aligned, p3EqTf), mlEq = pair(mlAligned, mlEqTf), p3Sig = one(scP3, p3SigTf), mlSig = one(scMl, mlSigTf), limit = ml.threshold ?? 0.40;

  return (
    <div className="tl-stack tl-first">
      <div className="tl-cols">
        {p3Eq && <Section title="Part 3 combined rule" sub="Growth of 100" aside={<Range options={TF_LIST} value={p3EqTf} onChange={setP3EqTf} />} note="The lit line is the rule, the grey line the S&P 500, bought and held.">
          <EquityCurveChart dates={p3Eq.dates} strategy={p3Eq.strategy} buyHold={p3Eq.buyHold} height={400} />
          <Performance perf={p3Perf} bhPerf={bhPerf} />
        </Section>}
        <div className="tl-stack">
          <Section title="Signal now" sub={`${p3.signals_on ?? "?"} of ${Object.keys(p3Signals).length || 8} signals on, ${p3.signals_required ?? 4} needed`} aside={<Pill kind={riskKind(p3.signal)}>{riskName(p3.signal)}</Pill>}>
            {Object.entries(p3Signals).map(([name, on]) => {
              const match = Object.entries(p3Features).find(([k]) => name.toLowerCase().includes(k.toLowerCase()));
              return <div key={name} className="tl-kv"><Signal kind={on ? "on" : "ring"}>{name}</Signal><span>{match ? (typeof match[1] === "number" ? match[1].toFixed(2) : match[1]) : ""}</span></div>;
            })}
          </Section>
          {p3Sig && <Section title="Signal history" aside={<Range options={TF_LIST} value={p3SigTf} onChange={setP3SigTf} />} note="1 is risk on, in the market. 0 is risk off, out of the market.">
            <SimpleChart dates={p3Sig.dates} values={p3Sig.vals} step label="Signal" yFormat={(v) => (v >= 0.5 ? "Risk on" : "Risk off")} height={180} areaFill areaBase={0} />
          </Section>}
          <Transactions rows={txns.part3_rule} />
        </div>
      </div>

      <div className="tl-cols">
        {mlEq && <Section title="ML logistic regression" sub="Growth of 100" aside={<Range options={TF_LIST} value={mlEqTf} onChange={setMlEqTf} />} note="The lit line is the model, the grey line the S&P 500, bought and held.">
          <EquityCurveChart dates={mlEq.dates} strategy={mlEq.strategy} buyHold={mlEq.buyHold} height={400} />
          <Performance perf={mlPerf} bhPerf={bhPerf} />
        </Section>}
        <div className="tl-stack">
          <Section title="Probability now" sub={`Threshold ${(limit * 100).toFixed(0)}%`} aside={<Pill kind={riskKind(ml.signal)}>{riskName(ml.signal)}</Pill>} note={ml.target ? `Target: ${ml.target}` : undefined}>
            <Stats><Stat label="P(drawdown)" value={ml.probability != null ? ml.probability.toFixed(2) : "—"} size="big" /></Stats>
            {ml.probability != null && (
              <div style={{ position: "relative", height: 8, marginTop: 14, borderRadius: 4, background: TL.grid }} aria-hidden="true">
                <div style={{ height: "100%", borderRadius: 4, width: `${(ml.probability * 100).toFixed(1)}%`, background: ml.probability >= limit ? TL.g1 : TL.light }} />
                <div style={{ position: "absolute", left: `${(limit * 100).toFixed(1)}%`, top: -4, width: 2, height: 16, background: TL.text }} />
              </div>
            )}
          </Section>
          {mlSig && <Section title="Probability over time" aside={<Range options={TF_LIST} value={mlSigTf} onChange={setMlSigTf} />} note={`Probability of a drawdown of 5% or more within 20 trading days. The dashed line is the ${(limit * 100).toFixed(0)}% threshold.`}>
            <ProbabilityChart dates={mlSig.dates} values={mlSig.vals} threshold={limit} height={220} />
          </Section>}
          <Transactions rows={txns.ml_logreg} />
        </div>
      </div>
    </div>
  );
}
