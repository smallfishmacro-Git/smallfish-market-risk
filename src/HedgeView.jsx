import { useEffect, useMemo, useState } from "react";
import { TF_LIST, sliceByTf } from "./logic.js";
import { day } from "./taillight/tokens.js";
import { Bar, KV, Range, Section, Segmented, Signal, Stat, Stats } from "./taillight/ui.jsx";
import { Key, TimeChart, stretches } from "./taillight/chart.jsx";

// ═══════════════════════════════════════════════════════════════
// The Market Risk Score and the Hedge Opportunity Score: parts used by several tabs (27 December 2026)
// Data: data/datasets/market_risk_model.json (market-dashboard, compute_market_risk_model_json.py)
// `study` holds the fixed results of the research, everything else is computed again on every run.
// ═══════════════════════════════════════════════════════════════
const HORIZONS = [["21", "1 month"], ["42", "2 months"], ["63", "3 months"]];
const FALL = { 21: "5%", 42: "7.5%", 63: "10%" };
const REGIMES = ["Low", "Moderate", "Elevated", "High", "Extreme"], CUTS = ["0 to 20", "20 to 50", "50 to 80", "80 to 90", "90 to 100"];

const dash = "—", minus = (s) => s.replace("-", "−");
export const num = (v, d = 0) => v == null ? dash : minus((Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
/** Percent from a share (0.05), signed. */
export const pct = (v, d = 1) => v == null ? dash : `${v > 0 ? "+" : ""}${num(v * 100, d)}%`;
/** Percent from a number that is in percent already. */
export const pc = (v, d = 1) => v == null ? dash : `${num(v, d)}%`;
export const signed = (v, d = 1) => v == null ? dash : `${v > 0 ? "+" : ""}${pc(v, d)}`;
export const tone = (v) => v == null ? "dim" : v >= 0 ? "up" : "down";
export const share = (v) => `${Math.round(v * 100)}%`;

/** On a phone the answer comes before the chart. */
export function useNarrow(limit = 700) {
  const [narrow, setNarrow] = useState(window.innerWidth < limit);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < limit);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [limit]);
  return narrow;
}

export function Table({ names, left = [], tight, children }) {
  return (
    <div className="tl-scroll"><table className={`tl-table${tight ? " tight" : ""}`}>
      <thead><tr>{names.map((h, i) => <th key={h} scope="col" className={i === 0 || left.includes(h) ? undefined : "r"}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table></div>
  );
}

// ---------- the two scores over time ----------
const bucketOf = (h) => h <= 0 ? 0 : h < 50 ? 1 : h < 70 ? 2 : 3;

export function ScoreChart({ data }) {
  const [tf, setTf] = useState("2Y"), [h, setH] = useState("21");
  const s = useMemo(() => {
    const c = data.series, on = c.dates.map((_, i) => Math.max(c.tier[i], c.alert[i], c.rally?.[i] || 0));
    const { dates, arrays: [spx, H, risk, hedge] } = sliceByTf(c.dates, [c.spx, c.H, c[`m${h}`], on], tf);
    return { dates, spx, H, risk, hedge };
  }, [data, tf, h]);
  const lo = Math.min(...s.spx.filter(Boolean)), hi = Math.max(...s.spx.filter(Boolean));
  return (
          <Section title="S&P 500 and the two scores" aside={<Range options={TF_LIST} value={tf} onChange={setTf} />} note={<>
            <b>How to read it.</b> The bands are the times with a tactical hedge. Below the 200-day average it is the rally hedge, which does not depend on the two scores. The lit line asks whether protection is worth buying now, the grey line how rough the market could get.
            High risk alone is no reason to open a hedge: after such days the market rose as much as after any other.
          </>}>
            <div style={{ marginBottom: 10 }}><Segmented label="Risk for" options={HORIZONS} value={h} onChange={setH} /></div>
            <TimeChart dates={s.dates} height={470} label="S&P 500 with tactical hedges, the Hedge Opportunity Score and the Market Risk Score" keyItems={[{ name: "Hedge opportunity", tone: "light" }, { name: `Market risk, ${HORIZONS.find((o) => o[0] === h)[1]}`, tone: "g1" }, { name: "Tactical hedge on", shape: "band" }]}
              panels={[
                { title: "S&P 500, log scale", share: 1.5, scale: "log", domain: [lo * 0.97, hi * 1.03], format: (x) => num(x), bands: stretches(s.hedge, (x) => x > 0).map(([from, to]) => ({ from, to })), lines: [{ name: "S&P 500", values: s.spx, tone: "soft", end: true }] },
                { title: "Scores, 0 to 100", share: 1, domain: [0, 100], ticks: [0, 50, 70, 100], lines: [{ values: s.risk, tone: "g2" }, { values: s.H, tone: "light", fish: true, end: "" }] },
              ]}
              tip={(i) => ({ head: day(s.dates[i]), rows: [["S&P 500", num(s.spx[i], 1)], ["Hedge opportunity", num(s.H[i]), s.H[i] >= 50], ["Market risk", num(s.risk[i])], ["Tactical hedge", s.hedge[i] ? share(s.hedge[i]) : "None", s.hedge[i] > 0]] })} />
          </Section>
  );
}

/** The three parts of the Hedge Opportunity Score and the correlation alert. */
export function ScoreParts({ data }) {
  const n = data.now, corr = n.corr, yes = (on, a = "Yes", b = "No") => <Signal kind={on ? "on" : "off"}>{on ? a : b}</Signal>;
  return (
    <>
          <Section title="Is it a good moment to hedge?" sub={`Score ${num(n.H)}`} note="The three parts are multiplied. If one is at zero, the score is zero.">
            <KV label="Near the high" sub={`${pct(n.dd)} from ${num(n.high)}. Full marks within 3%, none beyond 10%`}>{share(n.parts.near)}</KV>
            <KV label="Weak underneath" sub={`Internals at ${num(n.W, 2)}, from 0 strong to 1 weak. Starts at 0.40, full marks at 0.80`}>{share(n.parts.weak)}</KV>
            <KV label="Selling not exhausted" sub={`RSI (14 days) ${num(n.rsi)}. None at 30, full marks at 40`}>{share(n.parts.fresh)}</KV>
          </Section>
          <Section title="Correlation alert" sub={n.alertFires ? "Fires" : "Silent"} note="It fires when the S&P 500 moves with gold and with at least one of the two volatility indexes. Its edge is recent: it comes from 2019 and later.">
            <KV label={`With VIX, 7 days: ${num(corr.vix, 2)}`} sub="Above 0">{yes(corr.vix > 0)}</KV>
            <KV label={`With VVIX, 7 days: ${num(corr.vvix, 2)}`} sub="Above 0">{yes(corr.vvix > 0)}</KV>
            <KV label={`With gold, 50 days: ${num(corr.gold, 2)}`} sub="Above 0.65">{yes(corr.gold > 0.65)}</KV>
          </Section>
    </>
  );
}

export function AfterScore({ data }) {
  const st = data.study, now = bucketOf(data.now.H);
  return (
          <Section title="What followed at each hedge opportunity" sub="S&P 500 since 1968, without dividends. Seen while the model was built" note="The last column counts how often the market closed at least 10% lower at some point within three months. The marked row is where the score stands now.">
            <Table names={["Score", ...HORIZONS.map(([, x]) => x), "Lower after 2 months", "10% fall in 3 months"]}>
              {st.opportunity.map((r, i) => (
                <tr key={r.name} className={i === now ? "lit" : undefined}>
                  <th scope="row">{r.name}{i === now ? ", now" : ""}</th>
                  {HORIZONS.map(([k]) => <td key={k} className={`r ${tone(r[k].ret)}`}>{signed(r[k].ret)}</td>)}
                  <td className="r">{pc(r["42"].neg, 0)}</td><td className="r">{pc(r["63"].p10, 0)}</td>
                </tr>))}
              <tr><th scope="row" className="dim">Any day</th>{HORIZONS.map(([k]) => <td key={k} className="r">{signed(st.all[k].ret)}</td>)}<td className="r">{pc(st.all["42"].neg, 0)}</td><td className="r">{pc(st.all["63"].p10, 0)}</td></tr>
            </Table>
          </Section>
  );
}

// ---------- what the scores are made of ----------
export function RiskDrivers({ data }) {
  const [h, setH] = useState("63");
  const n = data.now, reg = data.study.regimes[h], r = n.risk[h], most = Math.max(...HORIZONS.flatMap(([k]) => Object.values(n.risk[k].drive).map(Math.abs)), 0.3);
  const group = (side, title, value) => (
    <Section title={title} sub={`${num(value, 2)} from 0 strong to 1 weak`} aside={<span className="tl-sub">Weakness today, a week ago</span>}>
      {n.components.filter((c) => c.side === side).map((c) => (
        <KV key={c.name} label={c.name}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 120, height: 7, borderRadius: 4, background: "var(--tl-grid)", overflow: "hidden", display: "block" }}><span style={{ display: "block", height: "100%", width: share(c.value ?? 0), background: c.value >= 0.8 ? "var(--tl-light)" : "var(--tl-g2)" }} /></span>
            <b className="tl-num" style={{ minWidth: 34, textAlign: "right" }}>{num(c.value * 100)}</b><span className="tl-quiet tl-num" style={{ minWidth: 26, textAlign: "right" }}>{num(c.week * 100)}</span>
          </span>
        </KV>))}
    </Section>
  );
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1fr)" }}>
      <div className="tl-stack">
        {group("US", "Market internals, United States", n.wUS)}
        {group("World", "Market internals, 15 countries", n.wWorld)}
        <p className="tl-note">Each reading is ranked against its own last five years: 90 means weaker than on 90% of those days. The Hedge Opportunity Score uses the average of the two groups. For the high-yield spread, a fast widening is weak.</p>
      </div>
      <div className="tl-stack">
        <Section title="What drives the risk score" aside={<Segmented ariaLabel="Horizon" options={HORIZONS} value={h} onChange={setH} />} note="Bars to the right push the risk above an average day, bars to the left pull it below.">
          {Object.entries(r.drive).map(([k, x]) => <KV key={k} label={k} sub={{ Volatility: "Size of recent swings, and the VIX", Trend: "Momentum, distance from the 200-day average and from the high", Breadth: "Advancing against declining stocks" }[k]}><span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}><Bar value={x} max={most} lit={x > 0} /><b className="tl-num" style={{ minWidth: 44, textAlign: "right" }}>{x > 0 ? "+" : ""}{num(x, 2)}</b></span></KV>)}
        </Section>
        <Section title="Risk regimes" sub={`${HORIZONS.find((o) => o[0] === h)[1]}, 1981 to 2026`} note="Each year was scored by a model that had seen only earlier years. The score separates calm from rough periods. It says little about the direction.">
          <Table names={["Regime", "Score", `${FALL[h]} fall followed`, "Average return", "Share of days"]} left={["Score"]}>
            {REGIMES.map((g, i) => <tr key={g} className={g === r.regime ? "lit" : undefined}><th scope="row">{g}{g === r.regime ? ", now" : ""}</th><td>{CUTS[i]}</td><td className="r">{pc(reg.freq[i], 0)}</td><td className={`r ${tone(reg.ret[i])}`}>{signed(reg.ret[i])}</td><td className="r">{pc(reg.share[i], 0)}</td></tr>)}
          </Table>
        </Section>
        <Section title="Risk and opportunity together">
          <KV label="Low risk, opportunity below 50" sub="Many stocks take part in the rise">No hedge</KV>
          <KV label="Any risk, opportunity 50 to 69" sub="Near the high, but fewer stocks carry it">Half hedge</KV>
          <KV label="Any risk, opportunity 70 or more" sub="Near the high, weak at home and abroad">Full hedge</KV>
          <KV label="High risk, opportunity below 50" sub="Already well below the high, large swings">Brake only, do not chase</KV>
          <KV label="Extreme risk, RSI below 30" sub="Selling is exhausted">Close the tactical hedge, look at Buy the dip</KV>
        </Section>
      </div>
    </div>
  );
}

// ---------- every hedge so far ----------
const WHY = { "All hedges": null, "Opportunity score": "Score", "Correlation alert": "Alert", "Rally hedge": "Rally" };
export function PastHedges({ data }) {
  const names = Object.keys(WHY), [only, setOnly] = useState(names[0]), [all, setAll] = useState(false);
  const rows = data.hedges.filter((r) => !WHY[only] || r.why === WHY[only]), done = rows.filter((r) => r.end), won = done.filter((r) => r.result > 0);
  const mean = (a) => a.length ? a.reduce((x, r) => x + r.result, 0) / a.length : null;
  return (
    <div className="tl-stack tl-first">
      <Stats min={170}>
        <Stat label="Finished hedges" value={done.length} sub={`Since ${done[0]?.start.slice(0, 4)}`} />
        <Stat label="Made money" value={done.length ? share(won.length / done.length) : dash} sub="Most hedges lose a little" />
        <Stat label="Average winner" value={pct(mean(won))} tone="lit" sub="Added to the portfolio" />
        <Stat label="Average loser" value={pct(mean(done.filter((r) => r.result <= 0)))} tone="dim" sub="Cost to the portfolio" />
      </Stats>
      <Section title="Large falls since 1966" sub="Every fall of 10% or more from a record high, from top to bottom" note="With dividends and costs, simulated. Fixed results of version 1.0, before the rally hedge was added. The tab Short the Rally shows both versions in every fall. The correlation alert exists only since 2007, the opportunity score since 1968.">
        <Table tight names={["Top", "Bottom", "Signal near the top", "S&P 500", "With the system", "Average hedge"]} left={["Bottom", "Signal near the top"]}>
          {data.study.episodes.slice().reverse().map((e) => <tr key={e.peak} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(e.peak)}</th><td>{day(e.trough)}</td><td>{e.src ? <Signal kind="on">{e.src === "HOS" ? "Score" : "Alert"}, {day(e.first)}</Signal> : <Signal kind="ring">None</Signal>}</td><td className="r down">{pc(e.mkt)}</td><td className={`r ${tone(e.with_final)}`}>{signed(e.with_final)}</td><td className="r">{share(e.avg_hedge)}</td></tr>)}
        </Table>
      </Section>
      <Section title="Every tactical hedge" sub={`${all ? rows.length : Math.min(15, rows.length)} of ${rows.length} shown`} aside={<Segmented ariaLabel="Which hedges" options={names} value={only} onChange={setOnly} />}
        note="Decided at the close and traded at the next one. The last column is what the hedge added to a portfolio of stocks, at the size it had. The volatility brake is not in this list.">
        <Table tight names={["Opened", "Closed", "Opened by", "Largest size", "Sessions", "Below the high", "S&P 500 while on", "Added"]} left={["Closed", "Opened by"]}>
          {rows.slice().reverse().slice(0, all ? undefined : 15).map((r) => <tr key={r.start} className={r.end ? undefined : "lit"} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(r.start)}</th><td>{r.end ? day(r.end) : "Open"}</td><td>{Object.keys(WHY).find((k) => WHY[k] === r.why)}</td><td className="r">{share(r.size)}</td><td className="r">{r.days}</td><td className="r">{pct(r.dd)}</td><td className={`r ${tone(r.move)}`}>{pct(r.move)}</td><td className={`r ${tone(r.result)}`}>{pct(r.result)}</td></tr>)}
        </Table>
        {rows.length > 15 && <button type="button" className="tl-btn" style={{ marginTop: 12 }} onClick={() => setAll(!all)}>{all ? "Show the last 15" : `Show all ${rows.length}`}</button>}
      </Section>
    </div>
  );
}

// ---------- the most similar days ----------
export function SimilarDays({ data }) {
  const a = data.analogues, k = a.rows.length, avg = (c) => a.rows.reduce((x, r) => x + r[c], 0) / k;
  const cells = (r) => [num(r.m21 * 100), num(r.m63 * 100), num(r.W, 2), pct(r.dd), pct(r.b200), pc(Math.exp(r.vol))];
  return (
    <div className="tl-stack tl-first">
      <Section title="The ten days most like today" sub="At most one in half a year" note={<><b>Context, not a forecast.</b> Ten past days are far too few to predict the next one. Days are compared on the six columns after the date, each in its own usual spread. A smaller distance means more alike. Years overlap with those used to build the model.</>}>
        <Table names={["Date", "Risk 1M", "Risk 3M", "Internals", "From the high", "From 200 days", "Swings a year", "Distance", "After 1M", "After 2M", "After 3M", "Low in 3M"]}>
          <tr className="lit"><th scope="row">{day(data.asOf)}, now</th>{cells(a.now).map((c, i) => <td key={i} className="r">{c}</td>)}{[0, 1, 2, 3, 4].map((i) => <td key={i} className="r">{dash}</td>)}</tr>
          {a.rows.map((r) => <tr key={r.date} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(r.date)}</th>{cells(r).map((c, i) => <td key={i} className="r">{c}</td>)}<td className="r">{num(r.distance, 2)}</td>{["r21", "r42", "r63"].map((c) => <td key={c} className={`r ${tone(r[c])}`}>{pct(r[c])}</td>)}<td className="r down">{pct(r.low63)}</td></tr>)}
          <tr><th scope="row">Average of the ten</th><td colSpan={7} />{["r21", "r42", "r63", "low63"].map((c) => <td key={c} className={`r ${tone(avg(c))}`}>{pct(avg(c))}</td>)}</tr>
          <tr><th scope="row" className="dim">Any day</th><td colSpan={7} />{["21", "42", "63"].map((c) => <td key={c} className="r">{pct(a.base[c])}</td>)}<td /></tr>
        </Table>
      </Section>
    </div>
  );
}

// ---------- evidence and diagnostics ----------
const RULES = { "Buy and hold": "S&P 500", "200-day average": "Hedge below the 200-day average", "Trend Health <=55": "Hedge at Trend Health 55 or less", "Best single: A/D weak near high": "Weak A/D line near the high", "Best single: VIX>VIX3M": "VIX above VIX3M", "Market Risk Score >=90 (1M)": "Hedge at extreme risk", "Hedge Opportunity Score": "Opportunity score only", "HOS + correlation alert": "Score and correlation alert", "Volatility brake": "Volatility brake only", "Combined system": "Full system" };
const VIXY = { "Fixed eVRP(5D)+MA30": "VIXY model, best risk-adjusted", "Sizing eVRP(5D)+MA30": "VIXY model, highest return", "Benchmark VIX>VIX3M": "VIXY model, simplest" };
export function Tests({ data }) {
  const s = data.study, names = s.backtests.map((b) => b.name), [per, setPer] = useState(names[0]);
  const b = s.backtests.find((x) => x.name === per), vixy = per === names[0] ? s.vixy.filter((r) => VIXY[r.model]).map((r) => ({ ...r, rule: VIXY[r.model] })) : [];
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
      <div className="tl-stack">
        <AfterScore data={data} />
        <Section title="More rules that were tested" sub={`Version 1.0, before the rally hedge. ${b.evidence}`} aside={<Segmented ariaLabel="Period" options={names} value={per} onChange={setPer} />} note="The tests of the rally hedge are in the tab Short the Rally. Return per risk is the Sharpe ratio. Gains and losses kept: share of the market's average up and down month.">
          <Table names={["Rule", "A year", "Worst fall", "Return per risk", "Gains kept", "Losses kept", "Average hedge"]}>
            {[...b.rows, ...vixy].map((r) => <tr key={r.rule} className={r.rule === "Combined system" ? "lit" : undefined}><th scope="row">{RULES[r.rule] || r.rule}</th><td className="r">{pc(r.CAGR)}</td><td className="r">{pc(r.MaxDD)}</td><td className="r">{num(r.Sharpe, 2)}</td><td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td><td className="r">{r.avgH == null ? dash : pc(r.avgH, 0)}</td></tr>)}
          </Table>
        </Section>
      </div>
      <div className="tl-stack">
        <Section title="Tests on data never used before" sub={`${s.unseen.filter((u) => u[2]).length} of ${s.unseen.length} passed`} note="The rules were written down before these data were opened. The fifteen markets move together, so they are far fewer than fifteen independent tests.">
          {s.unseen.map(([a, t, ok]) => <KV key={a} label={a} sub={t}><Signal kind={ok ? "on" : "ring"}>{ok ? "Passed" : "Missed"}</Signal></KV>)}
        </Section>
        <Section title="Return per risk by period">
          <Table names={["Years", "S&P 500", "Version 1.0"]}>{s.eras.map(([a, z, r]) => <tr key={a}><th scope="row">{a} to {z}</th><td className="r">{num(r.none, 2)}</td><td className={`r ${r.combined >= r.none ? "up" : "down"}`}>{num(r.combined, 2)}</td></tr>)}</Table>
        </Section>
        <Section title="Known weaknesses">
          <KV label="Few events" sub="67 score hedges and about 20 large falls since 1968" />
          <KV label="Most of the edge is recent" sub="Score hedges lost about 0.9% a year from 1990 to 2011" />
          <KV label="False alarms are normal" sub="A trigger was active in 54% of random ten-week windows since 2007" />
          <KV label="Sudden shocks" sub="News that hits a healthy market gives breadth nothing to see" />
          <KV label="Stop rule" sub="Review the model if ten score hedges in a row, at full size, lose more than 26% together" />
        </Section>
        <Section title="Age of the data" sub={`Computed for ${day(data.asOf)}`}>
          {Object.entries(data.inputs).map(([k, d]) => <KV key={k} label={k}>{d < data.asOf ? <Signal kind="ring">{day(d)}</Signal> : day(d)}</KV>)}
        </Section>
      </div>
    </div>
  );
}
