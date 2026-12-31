import { useEffect, useMemo, useState } from "react";
import { BT_HORIZONS, TF_LIST, alignIndicatorToDaily, computeBacktest, computeRiskRegime, sliceByTf } from "./logic.js";
import { EquityCurveChart, PairChart, RegimeChart, SimpleChart } from "./charts.jsx";
import { useLatest } from "./taillight/latest.js";
import { day } from "./taillight/tokens.js";
import { Failure, Footer, Header, Item, KV, Lamp, Loading, Pill, Range, Section, Segmented, Signal, Stat, Stats } from "./taillight/ui.jsx";
import { Key } from "./taillight/chart.jsx";
import { PastHedges, RiskDrivers, ScoreParts, SimilarDays, Tests } from "./HedgeView.jsx";
import { Chances, Compare, Confidence, SimilarForecasts } from "./DrawdownView.jsx";
import CommandCenter from "./center/CommandCenter.jsx";
import Strategies from "./center/Strategies.jsx";
import Playbook from "./center/Playbook.jsx";
import Scenarios from "./center/Scenarios.jsx";
import { Backtests, TimeMachine } from "./center/Evidence.jsx";
import { Components, FromIndicators } from "./center/Indicators.jsx";
import { RallyRecord, RallyStudy, RallyToday } from "./center/ShortTheRally.jsx";
import { getCenter, getDrawdown, getEvidence, getModel, getParts, getRally, getRisk, getVixy } from "./center/data.js";
import { Ready } from "./center/ui.jsx";
import Today from "./simple/Today.jsx";
import Hedge from "./simple/Hedge.jsx";
import { Drivers, Outlook } from "./simple/Risk.jsx";
import Model from "./simple/Model.jsx";
import Health from "./simple/Health.jsx";
import { EveryHedge, Record } from "./simple/Results.jsx";

// ═══════════════════════════════════════════════════════════════
// API
// ═══════════════════════════════════════════════════════════════
const API = "/api/data";
async function getJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}
// force: Refresh, and the reload on return. /api/data then goes past the copy of the CDN.
const getData = (force) => (force ? getJson(`${API}?force=true`, { cache: "no-store" }) : getJson(API));

const pct = (v) => v == null ? "—" : `${(v * 100) >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
const tone = (v) => v == null ? "dim" : v >= 0 ? "up" : "down";
const whole = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
/** BULL is lit, BEAR is a ring. */
const Regime = ({ bull, children }) => <Signal kind={bull ? "on" : "ring"}>{children ? <>{children} </> : null}{bull ? "BULL" : "BEAR"}</Signal>;

// ═══════════════════════════════════════════════════════════════
// IndicatorRow: opens to the S&P 500 with the periods of the indicator
// ═══════════════════════════════════════════════════════════════
function IndicatorRow({ ind, index, dailyDates, dailySpx }) {
  const [expanded, setExpanded] = useState(false);
  const [tf, setTf] = useState("2Y");
  const hasDates = ind.dates && ind.dates.length > 1;

  // Align indicator's sparse trend to full daily SPX data
  const aligned = useMemo(() => {
    if (!hasDates || !dailyDates?.length) return null;
    return alignIndicatorToDaily(dailyDates, dailySpx, ind.dates, ind.trend);
  }, [ind, hasDates, dailyDates, dailySpx]);

  const sliced = useMemo(() => {
    if (!aligned) return null;
    return sliceByTf(aligned.dates, [aligned.spx, aligned.trend], tf);
  }, [aligned, tf]);

  return (
    <Item wide no={index} name={ind.name} open={expanded} onToggle={() => setExpanded(!expanded)}
      aside={<>{ind.lastChange && <span>{day(ind.lastChange)}</span>}<span style={{ minWidth: 56 }}>{ind.status === 1 ? <Signal kind="on">Long</Signal> : ind.status === 0 ? <Signal kind="ring">Short</Signal> : <Signal kind="off">—</Signal>}</span></>}>
      {aligned && sliced ? (
        <>
          <div style={{ marginBottom: 12 }}><Range options={TF_LIST} value={tf} onChange={setTf} /></div>
          <RegimeChart dates={sliced.dates} spx={sliced.arrays[0]} trend={sliced.arrays[1]} height={280} />
        </>
      ) : <p className="tl-sub">No history for this indicator.</p>}
    </Item>
  );
}

// ═══════════════════════════════════════════════════════════════
// CompositeSignalView
// ═══════════════════════════════════════════════════════════════
function CompositeSignalView({ data }) {
  const [thmTf, setThmTf] = useState("5Y");
  const [ltTf, setLtTf] = useState("ALL");

  const thmSliced = useMemo(() => {
    if (!data?.thm) return null;
    return sliceByTf(data.thm.dates, [data.thm.spx, data.thm.trend, data.thm.composite], thmTf);
  }, [data, thmTf]);

  const ltSliced = useMemo(() => {
    if (!data?.lt) return null;
    return sliceByTf(data.lt.dates, [data.lt.spx, data.lt.trend, data.lt.composite], ltTf);
  }, [data, ltTf]);

  const m = data?.metrics || {};
  const ltInds = data?.indicators?.filter((i) => i.group === "lt") || [];
  const thmInds = data?.indicators?.filter((i) => i.group === "thm") || [];
  const key = <Key style={{ margin: "0 0 6px" }} items={[{ name: "BULL, strip under the S&P 500", shape: "bar", tone: "light" }, { name: "BEAR, stronger when the reading is more extreme", shape: "band" }]} />;

  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.4fr) minmax(0, 1fr)" }}>
      <div className="tl-stack">
        <Section title="Trend Health Model" sub={<Regime bull={m.thmBull}>{m.thmScore}%</Regime>} aside={<Range options={TF_LIST} value={thmTf} onChange={setThmTf} />} note={<>
          <b>How to read it.</b> The Trend Health Model combines 20 indicators across macro, breadth, volatility, momentum and sentiment.
          The score (0 to 100%) is the share of indicators that are bullish. Above 55% the regime is <b>BULL</b>, otherwise <b>BEAR</b>.
        </>}>
          {key}
          {thmSliced && <RegimeChart dates={thmSliced.dates} spx={thmSliced.arrays[0]} trend={thmSliced.arrays[1]} indicator={thmSliced.arrays[2]} indLabel="Health score, %" indFormat={(v) => `${v.toFixed(1)}%`} height={400} />}
        </Section>

        <Section title="Long term composite" sub={<Regime bull={m.ltBull}>{m.ltScore}/{m.ltTotal}</Regime>} aside={<Range options={TF_LIST} value={ltTf} onChange={setLtTf} />} note={<>
          <b>How to read it.</b> The long term composite follows three slow macro indicators: OECD CLI, Nasdaq 100 Hi-Lo breadth and credit spreads.
          With at least two of three bullish the model says <b>BULL</b>. It captures structural shifts of the economic regime and rarely changes, which suits strategic allocation.
        </>}>
          {ltSliced && <RegimeChart dates={ltSliced.dates} spx={ltSliced.arrays[0]} trend={ltSliced.arrays[1]} indicator={ltSliced.arrays[2]} indLabel="Composite score" indFormat={(v) => `${v.toFixed(0)}/${m.ltTotal ?? 3}`} step height={360} bandMin={0} bandMax={3} />}
        </Section>
      </div>

      <Section title="Indicators" sub={`${m.bullishCount}/${m.totalCount} bullish`} aside={<span className="tl-sub">Open a row for its history</span>} note={<>
        <b>Long</b> is bullish, risk on. <b>Short</b> is bearish, risk off. The date is the last change. An open row shows the S&P 500 with the bull and bear periods of that indicator.
      </>}>
        <h3 className="tl-h3" style={{ margin: "4px 0 2px" }}>Long term</h3>
        <div>{ltInds.map((ind, i) => <IndicatorRow key={ind.col} ind={ind} index={i + 1} dailyDates={data?.lt?.dates} dailySpx={data?.lt?.spx} />)}</div>
        <h3 className="tl-h3" style={{ margin: "18px 0 2px" }}>Health model</h3>
        <div>{thmInds.map((ind, i) => <IndicatorRow key={ind.col} ind={ind} index={i + 4} dailyDates={data?.thm?.dates} dailySpx={data?.thm?.spx} />)}</div>
      </Section>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// BacktestView
// ═══════════════════════════════════════════════════════════════
function BacktestView({ data }) {
  const [model, setModel] = useState("THM");
  const [threshold, setThreshold] = useState(55);
  const [dateRange, setDateRange] = useState("ALL");

  const thmOpts = [
    { value: 45, label: ">45%" }, { value: 50, label: ">50%" },
    { value: 55, label: ">55%" }, { value: 60, label: ">60%" }, { value: 70, label: ">70%" },
  ];
  const ltOpts = [
    { value: 1, label: "≥1" }, { value: 2, label: "≥2" }, { value: 3, label: "=3" },
  ];

  // Reset threshold when model changes
  const handleModelChange = (m) => { setModel(m); setThreshold(m === "THM" ? 55 : 2); };

  const bt = useMemo(
    () => computeBacktest(data, model, threshold, dateRange),
    [data, model, threshold, dateRange]
  );

  if (!bt) return null;
  const s = bt.stats;

  return (
    <>
      <div className="tl-bar">
        <Segmented label="Model" options={[{ value: "THM", label: "Health" }, { value: "LT", label: "Long term" }]} value={model} onChange={handleModelChange} />
        <Segmented label="Threshold" options={model === "THM" ? thmOpts : ltOpts} value={threshold} onChange={setThreshold} />
        <Range options={TF_LIST} value={dateRange} onChange={setDateRange} className="tl-bar-end" />
      </div>

      <div className="tl-cols">
        <Section title="Equity curve" sub="Growth of 100" note={<>
          <b>How to read it.</b> The lit line is long the S&P 500 only while the regime is BULL and in cash while it is BEAR.
          The grey line is buy and hold. Both start at 100. The lower chart is the fall of each from its last peak.
        </>}>
          <EquityCurveChart dates={bt.equity.dates} strategy={bt.equity.strategy} buyHold={bt.equity.buyHold} height={470} />
        </Section>

        <div className="tl-stack">
          <Section title="Summary" note="Long the S&P 500 in bull regimes, in cash in bear regimes. Bull and bear days show how the time was split. Max drawdown is the worst fall of the strategy from a peak.">
            <Stats min={120}>
              <Stat label="Strategy return" value={pct(s.totalReturn)} tone="lit" />
              <Stat label="Buy and hold" value={pct(s.bhReturn)} />
              <Stat label="Max drawdown" value={`-${(s.maxDD * 100).toFixed(1)}%`} />
              <Stat label="Regime entries" value={s.entries} />
              <Stat label="Bull days" value={s.bullDays.toLocaleString("en-US")} />
              <Stat label="Bear days" value={s.bearDays.toLocaleString("en-US")} />
            </Stats>
          </Section>

          <Section title="Forward returns after a bull entry" sub="S&P 500" note={<><b>After a signal</b> is the average S&P 500 return after each change from bear to bull. <b>Any day</b> is the average from any day, the baseline. A signal that keeps beating it captures real regime shifts.</>}>
            <div className="tl-scroll"><table className="tl-table">
              <thead><tr><th scope="col">Horizon</th><th scope="col" className="r">After a signal</th><th scope="col" className="r">Win rate</th><th scope="col" className="r">Entries</th><th scope="col" className="r">Any day</th><th scope="col" className="r">Win rate</th><th scope="col" className="r">Days</th></tr></thead>
              <tbody>
                {bt.horizonStats.map((h) => (
                  <tr key={h.key}>
                    <th scope="row">{h.key}</th>
                    <td className="r lit">{pct(h.avg)}</td>
                    <td className="r up">{(h.winRate * 100).toFixed(0)}%</td>
                    <td className="r">{h.count}</td>
                    <td className="r dim">{pct(h.allDayAvg)}</td>
                    <td className="r dim">{(h.allDayWin * 100).toFixed(0)}%</td>
                    <td className="r dim">{h.allDayCount.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </Section>
        </div>
      </div>

      <Section title="Regime entries" sub={`${bt.trades.length} bull entries, S&P 500 return after each`} style={{ marginTop: 30 }}>
        <div className="tl-scroll" style={{ maxHeight: 420 }} tabIndex={0} role="group" aria-label="Regime entries">
          <table className="tl-table stick tight">
            <thead><tr><th scope="col">Date</th><th scope="col" className="r">S&P 500</th>{BT_HORIZONS.map((h) => <th key={h.key} scope="col" className="r">{h.key}</th>)}</tr></thead>
            <tbody>
              {bt.trades.slice().reverse().map((t) => (
                <tr key={t.date}>
                  <th scope="row">{day(t.date)}</th>
                  <td className="r">{whole(t.entry)}</td>
                  {BT_HORIZONS.map((h) => <td key={h.key} className={`r ${tone(t.fwd[h.key])}`}>{pct(t.fwd[h.key])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// VIXY Model: Quantpedia tail-hedge strategy
// ═══════════════════════════════════════════════════════════════
const VIXY_STRATS = [
  // Article baselines (eVRP + VIX3M)
  { key: "Sizing eVRP(5D)+VIX3M", label: "Sized 5D + VIX3M" },
  { key: "Fixed eVRP(5D)+VIX3M", label: "Fixed 5D + VIX3M" },
  { key: "Sizing eVRP(10D)+VIX3M", label: "Sized 10D + VIX3M" },
  { key: "Fixed eVRP(10D)+VIX3M", label: "Fixed 10D + VIX3M" },
  // Sensitivity variants (eVRP + MA30)
  { key: "Sizing eVRP(5D)+MA30", label: "Sized 5D + MA" },
  { key: "Fixed eVRP(5D)+MA30", label: "Fixed 5D + MA" },
  { key: "Sizing eVRP(10D)+MA30", label: "Sized 10D + MA" },
  { key: "Fixed eVRP(10D)+MA30", label: "Fixed 10D + MA" },
  // eVRP-only and benchmark
  { key: "Sizing eVRP(10D)", label: "Sized 10D" },
  { key: "Fixed eVRP(10D)", label: "Fixed 10D" },
  { key: "Benchmark VIX>VIX3M", label: "VIX > 3M" },
];

function VixyModelView({ data, loading, error, onRetry }) {
  const [selStrat, setSelStrat] = useState("Sizing eVRP(5D)+VIX3M");
  const [tf, setTf] = useState("ALL");
  const [execMode, setExecMode] = useState("REALISTIC");
  const [instrument, setInstrument] = useState("VIXY");

  if (loading) return <Loading>Reading the hedge model and its price history</Loading>;
  if (error) return <Failure onRetry={onRetry}>The data service answered: {error}</Failure>;

  const instData = instrument === "SDS" ? data?.sds : instrument === "TZA" ? data?.tza : data?.vixy;
  if (!instData?.strategies) return null;

  const stratSource = execMode === "C2C" ? (instData.strategies_c2c || instData.strategies) : instData.strategies;
  const strat = stratSource[selStrat];
  const spy = stratSource["100% SPY"];
  if (!strat || !spy) return null;

  // Apply timeframe filter
  const { dates, arrays } = sliceByTf(
    instData.dates,
    [strat.equity, spy.equity, strat.hedge_weight, strat.vixy_sleeve_equity],
    tf
  );
  const [sEq, spyEq, hw, slEq] = arrays;

  // Normalize equity to start at 100 from visible window
  const norm = (arr) => { const b = arr[0] || 1; return arr.map(v => v / b * 100); };
  const nStrat = norm(sEq);
  const nSpy = norm(spyEq);

  const cs = data.current_signals || {};
  const latestWeight = hw.length > 0 ? hw[hw.length - 1] : 0;
  const hedgeOn =
    selStrat.includes("Benchmark") ? cs.benchmark_on :
    // Article baselines: eVRP + VIX3M
    selStrat.includes("5D") && selStrat.includes("VIX3M") ? cs.e5_vix3m_on :
    selStrat.includes("10D") && selStrat.includes("VIX3M") ? cs.e10_vix3m_on :
    // Sensitivity: eVRP + MA30
    selStrat.includes("5D") && selStrat.includes("MA30") ? cs.e5_ma30_on :
    selStrat.includes("10D") && selStrat.includes("MA30") ? cs.evrp10_ma30_on :
    // eVRP-only
    cs.evrp10_on;

  // Hedge on/off transitions of the last two years
  const cutoff2y = new Date();
  cutoff2y.setFullYear(cutoff2y.getFullYear() - 2);
  const cutStr = cutoff2y.toISOString().split("T")[0];
  const fullDates = instData.dates;
  const fullHw = strat.hedge_weight;
  const txns = [];
  const useOpen = execMode !== "C2C";
  for (let i = 1; i < fullDates.length; i++) {
    if (fullDates[i] < cutStr) continue;
    const prev = fullHw[i - 1] > 0;
    const curr = fullHw[i] > 0;
    if (curr && !prev) txns.push({ date: fullDates[i], action: "ENTER", weight: fullHw[i], spy: useOpen ? instData.spy_open?.[i] : instData.spy_price?.[i], hedge: useOpen ? instData.hedge_open?.[i] : instData.hedge_price?.[i] });
    else if (!curr && prev) txns.push({ date: fullDates[i], action: "EXIT", weight: 0, spy: useOpen ? instData.spy_open?.[i] : instData.spy_price?.[i], hedge: useOpen ? instData.hedge_open?.[i] : instData.hedge_price?.[i] });
  }
  const at = useOpen ? "open" : "close";

  return (
    <>
      <div className="tl-bar">
        <Segmented label="Strategy" options={VIXY_STRATS.map((s) => ({ value: s.key, label: s.label }))} value={selStrat} onChange={setSelStrat} />
        <Segmented label="Hedge" options={["VIXY", "SDS", "TZA"]} value={instrument} onChange={setInstrument} />
        <Segmented label="Execution" options={[{ value: "REALISTIC", label: "Realistic" }, { value: "C2C", label: "Close to close" }]} value={execMode} onChange={setExecMode} />
        <Range options={TF_LIST} value={tf} onChange={setTf} className="tl-bar-end" />
      </div>

      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
        <div className="tl-stack">
          <Section title="Strategy equity curve" sub="Growth of 100" note={<>
            <b>How to read it.</b> The lit line is 80% SPY plus the dynamic {instrument} hedge. The grey line is 100% SPY, bought and held.
            Strategy from <a href="https://quantpedia.com/hedging-tail-risk-with-robust-vixy-models/" target="_blank" rel="noreferrer">Quantpedia</a>.
          </>}>
            <EquityCurveChart dates={dates} strategy={nStrat} buyHold={nSpy} height={410} />
          </Section>

          <Section title={`Daily ${instrument} allocation`} note={<>
            <b>How to read it.</b> Recommended portfolio weight in {instrument}. Sized: the weight is VIX/100 while the signal is active.
            Fixed: 20% while the signal is active. The hedge is on wherever the area rises from zero.
          </>}>
            <SimpleChart dates={dates} values={hw} label={`${instrument} weight`} yFormat={(v) => `${(v * 100).toFixed(1)}%`} height={210} areaFill areaBase={0} />
          </Section>

          <Section title={`${instrument} sleeve equity`} note={<><b>How to read it.</b> Growth of $1 invested in the {instrument} hedge alone. It separates what the tail hedge adds from the SPY core.</>}>
            <SimpleChart dates={dates} values={slEq} label="Sleeve" yFormat={(v) => `$${v.toFixed(3)}`} height={210} />
          </Section>
        </div>

        <div className="tl-stack">
          <Section title="Current signals" sub={day(cs.date)}>
            <Stats min={104}>
              <Stat label="Hedge" value={hedgeOn ? "On" : "Off"} tone={hedgeOn ? "lit" : undefined} sub={VIXY_STRATS.find((s) => s.key === selStrat)?.label} />
              <Stat label="Recommended weight" value={`${(latestWeight * 100).toFixed(1)}%`} />
              <Stat label="VIX" value={cs.vix} />
              <Stat label="VIX3M" value={cs.vix3m} />
              <Stat label="eVRP 5D" value={cs.evrp_5d} sub={cs.evrp_5d != null && cs.evrp_5d <= 0 ? "Fires at 0 or less" : undefined} />
              <Stat label="eVRP 10D" value={cs.evrp_10d} sub={cs.evrp_10d != null && cs.evrp_10d <= 0 ? "Fires at 0 or less" : undefined} />
              <Stat label="VIX MA30" value={cs.vix_ma30} />
            </Stats>
          </Section>

          <Section title="Strategy comparison" sub="Pick a row to change the charts" note={<>
            <b>eVRP</b> is implied minus realised volatility (log returns); the signal fires at 0 or less.
            <b> VIX3M</b> filter: VIX above CBOE VIX3M, the baseline of the article. <b>MA</b> filter: VIX above its 30-day average. <b>Sized</b>: weight VIX/100 instead of a fixed 20%.
          </>}>
            <div className="tl-scroll"><table className="tl-table tight">
              <thead><tr>{["Strategy", "CAGR", "Volatility", "Sharpe", "Max drawdown"].map((h, i) => <th key={h} scope="col" className={i ? "r" : undefined}>{h}</th>)}</tr></thead>
              <tbody>
                {[{ key: "100% SPY", label: "100% SPY" }, ...VIXY_STRATS].map(({ key, label }) => {
                  const st = stratSource[key]?.stats;
                  if (!st) return null;
                  const pick = key !== "100% SPY";
                  return (
                    <tr key={key} className={`${pick ? "pick" : ""}${key === selStrat ? " lit" : ""}`} onClick={() => pick && setSelStrat(key)}>
                      <th scope="row">{pick ? <button type="button" aria-pressed={key === selStrat}>{label}</button> : label}</th>
                      <td className={`r ${tone(st.cagr)}`}>{st.cagr.toFixed(1)}%</td>
                      <td className="r">{st.vol.toFixed(1)}%</td>
                      <td className={`r ${st.sharpe >= 0.5 ? "up" : ""}`}>{st.sharpe.toFixed(2)}</td>
                      <td className="r">-{st.max_dd.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          </Section>

          <Section title="Transaction history" sub="Last two years" note={<><b>Enter</b>: the signal turned on, buy {instrument} at the {at}. <b>Exit</b>: the signal turned off, sell {instrument} at the {at}.</>}>
            <div className="tl-scroll" style={{ maxHeight: 330 }} tabIndex={0} role="group" aria-label="Transaction history">
              <table className="tl-table stick tight">
                <thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col" className="r">{instrument} weight</th><th scope="col" className="r">SPY {at}</th><th scope="col" className="r">{instrument} {at}</th></tr></thead>
                <tbody>
                  {txns.reverse().map((t) => (
                    <tr key={`${t.date}${t.action}`}>
                      <th scope="row">{day(t.date)}</th>
                      <td><Signal kind={t.action === "ENTER" ? "on" : "ring"}>{t.action === "ENTER" ? "Enter" : "Exit"}</Signal></td>
                      <td className="r">{(t.weight * 100).toFixed(1)}%</td>
                      <td className="r">{t.spy}</td>
                      <td className="r">{t.hedge}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// Risk regime: growth and inflation, from the 5-year real yield and the 10-year breakeven
// ═══════════════════════════════════════════════════════════════
const REGIMES = { GOLDILOCKS: "Goldilocks", REFLATION: "Reflation", DEFLATION: "Deflation", STAGFLATION: "Stagflation" };
const lower = (s) => s ? s[0] + s.slice(1).toLowerCase() : "—";
const ordinal = (n) => n == null ? "—" : `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;

/** Growth up or down, inflation falling or rising: the box we are in is lit. */
function RegimeMap({ regime }) {
  const cell = (k) => <div className={`regime-cell${k === regime ? " on" : ""}`} aria-current={k === regime || undefined}><Lamp kind={k === regime ? "on" : "off"} />{REGIMES[k]}</div>;
  return (
    <div className="regime-map" role="group" aria-label="The four regimes">
      <span /><span className="tl-sub">Inflation falling</span><span className="tl-sub">Inflation rising</span>
      <span className="tl-sub">Growth up</span>{cell("GOLDILOCKS")}{cell("REFLATION")}
      <span className="tl-sub">Growth down</span>{cell("DEFLATION")}{cell("STAGFLATION")}
    </div>
  );
}

function RiskRegimeView({ data, loading, error, onRetry }) {
  const [lookback, setLookback] = useState(60);
  const [inputLb, setInputLb] = useState("60");
  const R = useMemo(() => (data ? computeRiskRegime(data, lookback) : null), [data, lookback]);
  if (loading) return <Loading>Reading yields, breakevens and credit spreads</Loading>;
  if (error) return <Failure onRetry={onRetry}>The data service answered: {error}</Failure>;
  if (!data || !R) return <Failure title="No data">There is no reading for the risk regime yet.</Failure>;
  const Ln = data.dates.length; const win = Math.min(Ln, 520); const s = Ln - win;
  const slc = (arr) => arr.slice(s); const dts = data.dates.slice(s);
  const lt = R.latest;
  const f2 = (v) => v == null ? "—" : v.toFixed(2); const sgn = (v) => v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(2);
  const applyLb = () => { const v = parseInt(inputLb, 10); if (v >= 5 && v <= 252) setLookback(v); };
  const percent = (v) => v.toFixed(2) + "%", bps = (v) => Math.round(v) + " bps";
  return (
    <>
      <form className="tl-bar" onSubmit={(e) => { e.preventDefault(); applyLb(); }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 540, color: "var(--tl-quiet)" }}>Lookback, 5 to 252 days
          <input className="tl-input tl-num" inputMode="numeric" value={inputLb} onChange={(e) => setInputLb(e.target.value)} style={{ width: 72, textAlign: "center" }} />
        </label>
        <span style={{ display: "inline-flex", gap: 8 }}>
          <button type="submit" className="tl-btn primary">Apply</button>
          <button type="button" className="tl-btn" onClick={() => { setInputLb("60"); setLookback(60); }}>Reset</button>
        </span>
        <span className="tl-bar-end"><Pill kind="on">{lower(lt.intensity)} {(REGIMES[lt.regime] || "—").toLowerCase()}</Pill></span>
      </form>

      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.7fr) minmax(0, 1fr)" }}>
        <div className="tl-stack">
          <Section title="Breakeven inflation" sub="5-year and 10-year">
            <PairChart dates={dts} height={260} a={{ values: slc(data.be5), label: "5Y BE", fmt: percent }} b={{ values: slc(data.be10), label: "10Y BE", fmt: percent }} />
          </Section>
          <Section title="Credit spreads" sub="High yield and investment grade, option adjusted">
            <PairChart dates={dts} height={340} apart a={{ values: slc(data.hy_oas), label: "HY OAS", name: "High yield", fmt: bps }} b={{ values: slc(data.ig_oas), label: "IG OAS", name: "Investment grade", fmt: bps }} />
          </Section>
        </div>
        <div className="tl-stack">
          <Section title="Regime"><RegimeMap regime={lt.regime} /></Section>
          <Section title="Latest">
            <KV label="HY OAS">{bps(lt.hyOas)}</KV>
            <KV label="IG OAS">{bps(lt.igOas)}</KV>
            <KV label="5Y BE">{f2(lt.be5)}%</KV>
            <KV label="10Y BE">{f2(lt.be10)}%</KV>
          </Section>
          <Section title="Diagnostics" sub={`Lookback ${lookback} days, reference 504 days`}>
            <KV label="Growth, z of the change" sub="5-year real yield">{sgn(lt.growthZ)} sd</KV>
            <KV label="Inflation, z of the change" sub="10-year breakeven">{sgn(lt.inflZ)} sd</KV>
            <KV label="Intensity">{lower(lt.intensity)}</KV>
            <KV label="5Y real yield">{f2(lt.real5)}%</KV>
            <KV label="10Y BE">{f2(lt.be10)}%</KV>
            <KV label="5Y5Y forward inflation">{f2(lt.fwd5y5y)}%</KV>
            <KV label="Breakeven slope, 5Y minus 10Y">{sgn(lt.beSlope)}%</KV>
            <KV label="HY OAS">{ordinal(lt.hyPctile)} percentile</KV>
            <KV label="IG OAS">{ordinal(lt.igPctile)} percentile</KV>
            <KV label={`Day ${R.curRun} of ${R.avgRun} on average`}>{R.extended ? "Extended" : "Early"}</KV>
            {R.nextLikely && <KV label="Next, most often" sub={`${R.nextLikely.prob}% of ${R.nextLikely.n} past changes`}>{REGIMES[R.nextLikely.regime]}</KV>}
          </Section>
        </div>
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// Main App. Each tab has an address, such as /#hedges, and reads only the files it needs.
// ═══════════════════════════════════════════════════════════════
const TABS = [["NOW", "Today"], ["MODEL", "Model"], ["RISK", "Risk"], ["HEALTH", "Trend Health"], ["HEDGE", "Hedge"], ["RESULTS", "Results"]];
// Everything else keeps its address and is reached from the link at the foot of the page.
const PAGES = [
  ["Part of today's model", [["RALLY", "Short the Rally", "How the rally hedge was tested, and version 2.0 against 1.0"], ["EVIDENCE", "Backtests and tests", "Every rule in every period, every past hedge, and the limits"], ["HEDGES", "Hedging instruments", "Futures, inverse fund, puts and Treasuries compared"], ["SCENARIOS", "Scenarios", "What the model would say after a rise or a fall"]]],
  ["Shown for information, not used for the hedge", [["CHANCES", "Chances of a fall", "The forecast behind the page Risk, and how far to trust it"], ["INDICATORS", "All indicators", "Used and unused, with their rank against the past"]]],
  ["Earlier models", [["EARLIER", "Trend Health and long-term composite", "All 20 indicators, each with its history"], ["EARLIER/BACKTEST", "Their backtest", "Every signal and the returns after it"], ["EARLIER/VIXY", "VIXY model", "Buys a VIX fund for a few days"], ["EARLIER/REGIME", "Growth and inflation regime", "Real yields, breakevens and credit spreads. Gives no hedge signal"]]],
  ["Older explanations", [["CENTER", "Reasons for today's decision", "Arguments for and against"], ["PLAYBOOK", "Strategy playbook", "Each instrument in words"]]],
];
const DETAILS = [["DETAILS"], ...PAGES.flatMap(([, l]) => l)].map(([k]) => k).filter((k) => !k.includes("/"));
const VIEWS = {
  CHANCES: [["TODAY", "Today"], ["SIMILAR", "Similar forecasts"], ["TRUST", "Can I trust it?"]],
  HEDGES: [["CHOOSE", "What to buy or sell"], ["COMPARE", "Compare instruments"]],
  RALLY: [["TODAY", "Today"], ["RECORD", "Against version 1.0"], ["STUDY", "What was tested"]],
  EVIDENCE: [["BACKTESTS", "Backtests"], ["TIME", "Any day in the past"], ["HEDGES", "Every hedge"], ["SIMILAR", "Days like today"], ["TESTS", "Tests and limits"]],
  EARLIER: [["COMPOSITE", "Composite signal"], ["BACKTEST", "Backtest"], ["VIXY", "VIXY model"], ["REGIME", "Risk regime"]],
};
const fromHash = () => { const [t, v] = window.location.hash.slice(1).toUpperCase().split("/"), tab = (TABS.some(([k]) => k === t) || DETAILS.includes(t)) ? t : "NOW"; return { tab, view: VIEWS[tab]?.some(([k]) => k === v) ? v : VIEWS[tab]?.[0][0] }; };

function Diagnostics({ children }) {
  const [open, setOpen] = useState(false);
  return <div style={{ marginTop: 34 }}><button type="button" className="tl-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide the details" : "Show the details behind both scores"}</button>{open && <div style={{ marginTop: 22 }}>{children}</div>}</div>;
}

export default function App() {
  const [{ tab, view }, setPlace] = useState(fromHash);
  useEffect(() => { const f = () => setPlace(fromHash()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  const go = (t, v) => { window.location.hash = (v ? `${t}/${v}` : t).toLowerCase(); window.scrollTo(0, 0); };
  const at = (...t) => t.some((k) => k === tab || k === `${tab}/${view}`);
  const health = useLatest(getData, at("HEALTH", "EARLIER"));
  const center = useLatest(getCenter, at("NOW", "MODEL", "RISK", "HEALTH", "HEDGE", "CENTER", "HEDGES", "PLAYBOOK", "INDICATORS", "SCENARIOS"));
  const model = useLatest(getModel, at("NOW", "RESULTS", "CENTER", "INDICATORS", "EVIDENCE/TIME", "EVIDENCE/HEDGES", "EVIDENCE/SIMILAR", "EVIDENCE/TESTS"));
  const parts = useLatest(getParts, at("MODEL"));
  const chances = useLatest(getDrawdown, at("RISK", "HEDGE", "CHANCES", "HEDGES", "PLAYBOOK", "EVIDENCE/TIME"));
  const evidence = useLatest(getEvidence, at("RISK", "RESULTS", "EVIDENCE/BACKTESTS", "EVIDENCE/TIME", "INDICATORS"));
  const rally = useLatest(getRally, at("RALLY"));
  const vixy = useLatest(getVixy, at("EARLIER/VIXY")), risk = useLatest(getRisk, at("EARLIER/REGIME"));
  const main = { NOW: center, MODEL: parts, DETAILS: center, RISK: chances, HEDGE: center, RESULTS: evidence, CENTER: center, CHANCES: chances, HEDGES: center, PLAYBOOK: center, INDICATORS: center, SCENARIOS: center, RALLY: rally, EVIDENCE: view === "BACKTESTS" || view === "TIME" ? evidence : model }[tab] || health;
  const used = [...[health, center, parts, model, chances, evidence, rally, vixy, risk].filter((x) => x.data || x.error)];
  const detail = DETAILS.includes(tab), m = health.data?.metrics || {}, old = { loading: health.loading, error: health.error };

  const page = {
    NOW: () => <Ready dated of={center} need={(d) => d.action && d.readings} waiting="Reading today's decision">{(d) => <Today d={d} model={model} />}</Ready>,
    MODEL: () => <Ready of={parts} need={(d) => d.dates?.length && d.tables} waiting="Reading every signal since 2000">{(d) => <Model d={d} />}</Ready>,
    DETAILS: () => <div className="sm-pages tl-first">{PAGES.map(([title, list]) => <Section key={title} title={title}>{list.map(([k, name, text]) => <a key={k} className="sm-page" href={`#${k.toLowerCase()}`}><b>{name}</b><span>{text}</span></a>)}</Section>)}</div>,
    RISK: () => <>
      <Ready of={chances} need={(d) => d.matrix && d.series} waiting="Reading the forecasts">{(f) => <Outlook f={f} />}</Ready>
      <Ready of={center} need={(d) => d.components} waiting="Reading the indicators" dated>{(d) => <Drivers d={d} e={evidence.data} />}</Ready>
    </>,
    HEALTH: () => <Ready of={health} need={(d) => d.thm?.dates?.length} waiting="Reading Trend Health">{(d) => <Health data={d} />}</Ready>,
    HEDGE: () => <Ready of={center} need={(d) => d.prices} waiting="Reading prices">{(d) => <Hedge d={d} f={chances.data} />}</Ready>,
    RESULTS: () => <>
      <Ready of={evidence} need={(e) => e.tables && e.curve} waiting="Reading the results">{(e) => <Record e={e} m={model.data} />}</Ready>
      <Ready of={model} need={(d) => d.hedges} waiting="Reading past hedges" dated>{(d) => <EveryHedge m={d} />}</Ready>
    </>,
    CENTER: () => <Ready dated of={center} need={(d) => d.action && d.triggers} waiting="Reading today's decision">{(d) => <CommandCenter d={d} model={model} go={go} />}</Ready>,
    CHANCES: () => <Ready of={chances} need={(d) => d.matrix} waiting="Reading the forecasts">{(d) => view === "SIMILAR" ? <SimilarForecasts data={d} /> : view === "TRUST" ? <Confidence data={d} /> : <Chances data={d} />}</Ready>,
    HEDGES: () => view === "COMPARE" ? <Ready of={chances} need={(d) => d.study} waiting="Reading the tests of the instruments">{(d) => <Compare data={d} />}</Ready> : <Ready of={center} need={(d) => d.instruments} waiting="Reading prices and sizes">{(d) => chances.loading && !chances.data && !chances.error ? <Loading>Reading option prices</Loading> : <Strategies d={d} f={chances.data} />}</Ready>,
    RALLY: () => <Ready of={rally} need={(d) => d.now && d.study?.tests} waiting="Reading Short the Rally 2.0">{(d) => view === "RECORD" ? <RallyRecord d={d} /> : view === "STUDY" ? <RallyStudy d={d} /> : <RallyToday d={d} />}</Ready>,
    EVIDENCE: () => view === "BACKTESTS" ? <Ready of={evidence} need={(e) => e.tables} waiting="Reading the backtests">{(e) => <Backtests e={e} />}</Ready>
      : view === "TIME" ? <Ready of={evidence} need={(e) => e.daily} waiting="Reading the history">{(e) => <Ready of={model} need={(d) => d.series} waiting="Reading the scores">{(d) => <TimeMachine e={e} m={d} f={chances.data} />}</Ready>}</Ready>
      : <Ready of={model} need={(d) => d.study} waiting="Reading past hedges">{(d) => view === "HEDGES" ? <PastHedges data={d} /> : view === "SIMILAR" ? <SimilarDays data={d} /> : <Tests data={d} />}</Ready>,
    PLAYBOOK: () => (center.loading && !center.data) || (chances.loading && !chances.data) ? <Loading>Reading the prices for the examples</Loading> : <Playbook d={center.data} f={chances.data} />,
    INDICATORS: () => <>
      <Ready of={center} need={(d) => d.components} waiting="Reading the indicators">{(d) => <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.5fr) minmax(0, 1fr)" }}><Components d={d} e={evidence.data} /><div className="tl-stack"><FromIndicators />{model.data && <ScoreParts data={model.data} />}</div></div>}</Ready>
      <Ready of={model} need={(d) => d.now} waiting="Reading the scores">{(d) => <Diagnostics><RiskDrivers data={d} /></Diagnostics>}</Ready>
    </>,
    SCENARIOS: () => <Ready of={center} need={(d) => d.scenarios?.rows} waiting="Reading the scenarios">{(d) => <Scenarios d={d} />}</Ready>,
    EARLIER: () => view === "VIXY" ? <VixyModelView data={vixy.data} loading={vixy.loading} error={vixy.error} onRetry={() => vixy.load()} />
      : view === "REGIME" ? <RiskRegimeView data={risk.data} loading={risk.loading} error={risk.error} onRetry={() => risk.load()} />
      : old.loading ? <Loading>Fetching the market risk data</Loading> : old.error ? <Failure onRetry={() => health.load()}>The data service answered: {old.error}</Failure>
      : view === "BACKTEST" ? <BacktestView data={health.data} /> : <CompositeSignalView data={health.data} />,
  }[tab];

  return (
    <div className="tl-app">
      <Header
        title="Market risk"
        state={tab !== "EARLIER" ? center.data && <span>S&P 500 <b className="tl-num">{Math.round(center.data.spx).toLocaleString("en-US")}</b></span> : health.data && <>
          <Pill kind={m.thmBull ? "on" : "ring"}>Trend Health {m.thmBull ? "BULL" : "BEAR"}, {m.thmScore}%</Pill>
          <span>Long term <b>{m.ltScore}/{m.ltTotal}</b></span>
          <span>S&P 500 <b className="tl-num">{m.spxPrice?.toLocaleString("en-US")}</b> <span className="tl-num">{m.spxChg >= 0 ? "+" : ""}{m.spxChg}%</span></span>
        </>}
        tabs={TABS} tab={tab} onTab={(t) => go(t)}
        updated={main.data?.computedAt} onRefresh={() => used.forEach((x) => x.load(true))} refreshing={used.some((x) => x.refreshing)}
      />
      <main className="tl-main">
        {detail && tab !== "DETAILS" && <div className="tl-bar sm-details"><a href="#details">All details and earlier models</a></div>}
        {VIEWS[tab] && <div className="tl-bar"><Segmented ariaLabel="View" options={VIEWS[tab]} value={view} onChange={(v) => go(tab, v)} /></div>}
        {page()}
      </main>
      <Footer links={<>{!detail && <a href="#details">All details and earlier models</a>}<a href="https://smallfish-btd.vercel.app/" target="_blank" rel="noopener noreferrer">Buy the dip</a><a href="https://rates-regime.vercel.app/" target="_blank" rel="noopener noreferrer">Rates regime</a></>}>Data from Barchart, FRED, Yahoo and CNN. Simulated results on past prices. General information, not advice.</Footer>
    </div>
  );
}
