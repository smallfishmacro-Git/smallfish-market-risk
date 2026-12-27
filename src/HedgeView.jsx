import { useEffect, useMemo, useState } from "react";
import { TF_LIST, sliceByTf } from "./logic.js";
import { EquityCurveChart } from "./charts.jsx";
import { day } from "./taillight/tokens.js";
import { Bar, Failure, KV, Loading, Range, Section, Segmented, Signal, Stat, Stats } from "./taillight/ui.jsx";
import { Key, TimeChart, stretches } from "./taillight/chart.jsx";

// ═══════════════════════════════════════════════════════════════
// RISK AND HEDGE (27 December 2026): Market Risk Score and Hedge Opportunity Score
// Data: data/datasets/market_risk_model.json (market-dashboard, compute_market_risk_model_json.py)
// `study` holds the fixed results of the research, everything else is computed again on every run.
// ═══════════════════════════════════════════════════════════════
const VIEWS = [["TODAY", "Today"], ["INDICATORS", "Indicators"], ["HISTORY", "Past hedges"], ["SIMILAR", "Similar days"], ["EVIDENCE", "Evidence"]];
const HORIZONS = [["21", "1 month"], ["42", "2 months"], ["63", "3 months"]];
const FALL = { 21: "5%", 42: "7.5%", 63: "10%" };
const REGIMES = ["Low", "Moderate", "Elevated", "High", "Extreme"], CUTS = ["0 to 20", "20 to 50", "50 to 80", "80 to 90", "90 to 100"];

const dash = "—", minus = (s) => s.replace("-", "−");
const num = (v, d = 0) => v == null ? dash : minus(v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
/** Percent from a share (0.05), signed. */
const pct = (v, d = 1) => v == null ? dash : `${v > 0 ? "+" : ""}${num(v * 100, d)}%`;
/** Percent from a number that is in percent already. */
const pc = (v, d = 1) => v == null ? dash : `${num(v, d)}%`;
const signed = (v, d = 1) => v == null ? dash : `${v > 0 ? "+" : ""}${pc(v, d)}`;
const tone = (v) => v == null ? "dim" : v >= 0 ? "up" : "down";
const share = (v) => `${Math.round(v * 100)}%`;

/** On a phone the answer comes before the chart. */
function useNarrow(limit = 700) {
  const [narrow, setNarrow] = useState(window.innerWidth < limit);
  useEffect(() => {
    const f = () => setNarrow(window.innerWidth < limit);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [limit]);
  return narrow;
}

function Table({ names, left = [], tight, children }) {
  return (
    <div className="tl-scroll"><table className={`tl-table${tight ? " tight" : ""}`}>
      <thead><tr>{names.map((h, i) => <th key={h} scope="col" className={i === 0 || left.includes(h) ? undefined : "r"}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table></div>
  );
}

// ---------- what the model says today ----------
const bucketOf = (h) => h <= 0 ? 0 : h < 50 ? 1 : h < 70 ? 2 : 3;

function stance(n) {
  const size = n.hedge, tactical = Math.max(n.tier, n.alert);
  if (tactical >= 1) return { kind: "on", head: "Full hedge", text: "The Hedge Opportunity Score stayed at 70 or more for two closes. The hedge stays until market internals recover, selling is exhausted, or 63 sessions have passed." };
  if (tactical > 0 && n.H >= 70) return { kind: "on", head: "Half hedge, full after one more close at 70", text: `The score is ${num(n.H)}, its first close at 70 or more. A second one in a row raises the hedge to full size.` };
  if (tactical > 0) return { kind: "on", head: "Half hedge", text: n.tier > 0 ? `Opened by the Hedge Opportunity Score, ${n.held.tier} sessions ago. It stays until market internals recover, selling is exhausted, or 63 sessions have passed.` : `Opened by the correlation alert, ${n.held.alert} sessions ago. It ends after 21 sessions.` };
  if (n.H >= 50) return { kind: "armed", head: "One more close at 50 opens a half hedge", text: `The score is ${num(n.H)}. Two closes in a row at 50 or more are needed.` };
  if (size > 0.005) return { kind: "off", head: `Brake only: hold ${share(1 - size)} of the usual stocks`, text: "There is no attractive moment to open a hedge, but swings are above 15% a year. The brake holds less market exposure until they calm down." };
  return { kind: "off", head: "No hedge", text: "No trigger is active. Protection has been a cost in this state." };
}

function Today({ data }) {
  const [tf, setTf] = useState("2Y"), [h, setH] = useState("63");
  const narrow = useNarrow(), n = data.now, v = stance(n), st = data.study, now = bucketOf(n.H);
  const s = useMemo(() => {
    const c = data.series, on = c.dates.map((_, i) => Math.max(c.tier[i], c.alert[i]));
    const { dates, arrays: [spx, H, risk, hedge] } = sliceByTf(c.dates, [c.spx, c.H, c[`m${h}`], on], tf);
    return { dates, spx, H, risk, hedge };
  }, [data, tf, h]);
  const lo = Math.min(...s.spx.filter(Boolean)), hi = Math.max(...s.spx.filter(Boolean)), corr = n.corr;
  const yes = (on, a = "Yes", b = "No") => <Signal kind={on ? "on" : "off"}>{on ? a : b}</Signal>;
  const today = (
    <Section title="What the model does" sub={`Close of ${day(n.date)}`}>
      <div className="tl-callout" style={{ marginBottom: 6 }}>
        <p style={{ fontSize: 20, lineHeight: 1.2, fontWeight: 780, fontStretch: "108%", letterSpacing: "-0.018em", color: v.kind === "on" ? "var(--tl-light)" : "var(--tl-text)" }}>{v.head}</p>
        <p style={{ marginTop: 5 }}>{v.text}</p>
      </div>
      <KV label="Hedge Opportunity Score" sub="Half at 50, full at 70, each after two closes in a row">{n.tier > 0 ? <Signal kind="on">{share(n.tier)}</Signal> : <Signal>None</Signal>}</KV>
      <KV label="Correlation alert" sub="Half a hedge for 21 sessions, if it fires within 3% of the high">{n.alert > 0 ? <Signal kind="on">{share(n.alert)}</Signal> : <Signal>None</Signal>}</KV>
      <KV label="Volatility brake" sub={`Swings of ${num(n.rv21, 1)}% a year, starts at 15%`}>{n.brake > 0.005 ? <Signal kind="on">{share(n.brake)}</Signal> : <Signal>None</Signal>}</KV>
      <KV label="Model hedge" sub="The largest of the three, not the sum"><b>{share(n.hedge)}</b></KV>
    </Section>
  );
  return (
    <>
      <Stats min={150}>
        {HORIZONS.map(([k, name]) => <Stat key={k} label={`Market risk, ${name}`} value={num(n.risk[k].score)} sub={`${n.risk[k].regime}. A week ago ${num(n.risk[k].week)}`} />)}
        <Stat label="Hedge opportunity" value={num(n.H)} tone={n.H >= 50 ? "lit" : undefined} sub={`Out of 100. A week ago ${num(n.Hweek)}`} />
        <Stat label="Model hedge" value={share(n.hedge)} tone={n.hedge > 0 ? undefined : "dim"} sub="Share of the stocks held" />
      </Stats>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.4fr) minmax(0, 1fr)", marginTop: 26 }}>
        <div className="tl-stack">
          {narrow && today}
          <Section title="S&P 500 and the two scores" aside={<Range options={TF_LIST} value={tf} onChange={setTf} />} note={<>
            <b>How to read it.</b> The bands are the times with a tactical hedge. The lit line asks whether protection is worth buying now, the grey line how rough the market could get.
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
        </div>
        <div className="tl-stack">
          {!narrow && today}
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
          <Section title="With which instrument?" note="The results on this page are for short index futures. This is general information, not advice.">
            <KV label="Short index future or fewer stocks" sub="What was tested. Cheapest, but gives up gains if the market rises">Tested</KV>
            <KV label="Put options" sub="Bought every month they lost 6.8% of the insured amount a year from 1996 to 2026. Bought at 50 or more they roughly broke even from 2012, not before">Costly</KV>
            <KV label="Inverse and VIX funds" sub="They lose value when held for weeks, so results will be worse than shown here">Short holds only</KV>
          </Section>
        </div>
      </div>
    </>
  );
}

// ---------- what the scores are made of ----------
function Indicators({ data }) {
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
          <KV label={`Chance of a ${FALL[h]} fall within ${HORIZONS.find((o) => o[0] === h)[1]}`} sub={`Usual frequency ${pc(reg.base, 0)}`}><b>{share(r.prob)}</b></KV>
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
const WHY = { "All hedges": null, "Opportunity score": "Score", "Correlation alert": "Alert" };
function History({ data }) {
  const names = Object.keys(WHY), [only, setOnly] = useState(names[0]);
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
      <Section title="Large falls since 1966" sub="Every fall of 10% or more from a record high, from top to bottom" note="With dividends and costs, simulated. The correlation alert exists only since 2007, the opportunity score since 1968.">
        <Table tight names={["Top", "Bottom", "Signal near the top", "S&P 500", "With the system", "Average hedge"]} left={["Bottom", "Signal near the top"]}>
          {data.study.episodes.slice().reverse().map((e) => <tr key={e.peak} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(e.peak)}</th><td>{day(e.trough)}</td><td>{e.src ? <Signal kind="on">{e.src === "HOS" ? "Score" : "Alert"}, {day(e.first)}</Signal> : <Signal kind="ring">None</Signal>}</td><td className="r down">{pc(e.mkt)}</td><td className={`r ${tone(e.with_final)}`}>{signed(e.with_final)}</td><td className="r">{share(e.avg_hedge)}</td></tr>)}
        </Table>
      </Section>
      <Section title="Every tactical hedge" sub={`${rows.length} shown`} aside={<Segmented ariaLabel="Which hedges" options={names} value={only} onChange={setOnly} />}
        note="Decided at the close and traded at the next one. The last column is what the hedge added to a portfolio of stocks, at the size it had. The volatility brake is not in this list.">
        <Table tight names={["Opened", "Closed", "Opened by", "Largest size", "Sessions", "Below the high", "S&P 500 while on", "Added"]} left={["Closed", "Opened by"]}>
          {rows.slice().reverse().map((r) => <tr key={r.start} className={r.end ? undefined : "lit"} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(r.start)}</th><td>{r.end ? day(r.end) : "Open"}</td><td>{r.why === "Score" ? "Opportunity score" : "Correlation alert"}</td><td className="r">{share(r.size)}</td><td className="r">{r.days}</td><td className="r">{pct(r.dd)}</td><td className={`r ${tone(r.move)}`}>{pct(r.move)}</td><td className={`r ${tone(r.result)}`}>{pct(r.result)}</td></tr>)}
        </Table>
      </Section>
    </div>
  );
}

// ---------- the most similar days ----------
function Similar({ data }) {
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
function Evidence({ data }) {
  const s = data.study, names = s.backtests.map((b) => b.name), [per, setPer] = useState(names[0]);
  const b = s.backtests.find((x) => x.name === per), vixy = per === names[0] ? s.vixy.filter((r) => VIXY[r.model]).map((r) => ({ ...r, rule: VIXY[r.model] })) : [];
  const eq = useMemo(() => { const c = data.series, i = c.eqModel.findIndex((v) => v != null), n = (a) => a.slice(i).map((v) => v * 100); return { dates: c.dates.slice(i), a: n(c.eqModel), b: n(c.eqIndex) }; }, [data]);
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.25fr) minmax(0, 1fr)" }}>
      <div className="tl-stack">
        <Section title="With and without the system" sub="Growth of 100 since June 2007" note={<>Simulated, with dividends. The hedge is a short index future, traded one session after the signal at 0.03% a side. <b>These years were known when the rules were made.</b> Only days after {day(data.frozen)} are new to the model.</>}>
          <EquityCurveChart dates={eq.dates} strategy={eq.a} buyHold={eq.b} height={400} />
        </Section>
        <Section title="Against the alternatives" sub={b.evidence} aside={<Segmented ariaLabel="Period" options={names} value={per} onChange={setPer} />} note="Return per risk is the Sharpe ratio. Gains and losses kept: share of the market's average up and down month.">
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
          <Table names={["Years", "S&P 500", "With the system"]}>{s.eras.map(([a, z, r]) => <tr key={a}><th scope="row">{a} to {z}</th><td className="r">{num(r.none, 2)}</td><td className={`r ${r.combined >= r.none ? "up" : "down"}`}>{num(r.combined, 2)}</td></tr>)}</Table>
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

export default function HedgeView({ data, loading, error, onRetry }) {
  const [view, setView] = useState("TODAY");
  if (loading) return <Loading>Reading the two scores and their history</Loading>;
  if (error) return <Failure onRetry={onRetry}>The data service answered: {error}</Failure>;
  if (!data?.now) return <Failure title="No data">There is no reading of the model yet.</Failure>;
  const View = { TODAY: Today, INDICATORS: Indicators, HISTORY: History, SIMILAR: Similar, EVIDENCE: Evidence }[view];
  return (
    <>
      <div className="tl-bar"><Segmented ariaLabel="View" options={VIEWS} value={view} onChange={setView} /></div>
      <View data={data} />
    </>
  );
}
