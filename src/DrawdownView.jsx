import { useMemo, useState } from "react";
import { TF_LIST, sliceByTf } from "./logic.js";
import { Table, num, pc, pct, share, signed, tone, useNarrow } from "./HedgeView.jsx";
import { TL, day, slate } from "./taillight/tokens.js";
import { Failure, KV, Loading, Range, Section, Segmented, Signal, Stat, Stats, Steps } from "./taillight/ui.jsx";
import { Scatter, TimeChart, stretches, useWidth } from "./taillight/chart.jsx";

// ═══════════════════════════════════════════════════════════════
// DRAWDOWN PROBABILITIES & HEDGE STRATEGIES (27 December 2026)
// Data: data/datasets/drawdown_probabilities.json (market-dashboard, compute_drawdown_probabilities_json.py)
// `study` holds the fixed results of the research, everything else is computed again on every run.
// ═══════════════════════════════════════════════════════════════
const VIEWS = [["TODAY", "Today"], ["STRATEGIES", "Strategies"], ["SIMILAR", "Similar forecasts"], ["CONFIDENCE", "Can I trust it?"]];
const SPAN = { 10: "2 weeks", 21: "1 month", 42: "2 months", 63: "3 months", 126: "6 months" };
const SHOW = [["prob", "Chance now"], ["base", "Usual"], ["diff", "Difference"], ["week", "Change in a week"], ["trust", "Confidence"]];
const usd = (v, d = 0) => `$${num(v, d)}`;
const points = (v) => v == null ? "—" : `${v > 0 ? "+" : ""}${num(v * 100, Math.abs(v) < 0.0995 ? 1 : 0)}`;
const chance = (v) => v == null ? "—" : `${num(v * 100, v < 0.0995 ? 1 : 0)}%`;

/** What each state means and what the study found to work in it. */
const STATE = {
  Attractive: { name: "Attractive moment to hedge", short: "The index is near its high, but fewer stocks and countries carry it" },
  Normal: { name: "Normal", short: "Nothing unusual. Protection has been a steady cost" },
  Elevated: { name: "Higher risk, but no hedge", short: "Falls are more likely than usual, yet stocks still paid well on average" },
  "Late stage": { name: "Late stage, protection is dear", short: "Swings are large and options already price them. Hold less stock instead of buying protection" },
  Exhaustion: { name: "Selling is exhausted", short: "Another fall is likely, but so is a rebound. Too late for a new hedge" },
};
const FIRST = ["Attractive", "Normal", "Elevated", "Late stage", "Exhaustion"];

function headline(d) {
  const a = d.action, s = d.state;
  if (a.tactical > 0 && s.name === "Exhaustion") return { head: `Keep the open hedge at ${share(a.size)}, add nothing`, text: "Selling looks exhausted. The open hedge ends by its own rules, below. New protection is dear and late." };
  if (a.tactical > 0) return { head: `Hedge ${share(a.size)} with short index futures`, text: `A tactical hedge is on. In this state the S&P 500 lost ${num(Math.abs(d.study.states[0].market), 1)}% a month on average from 2008 to 2025, so protection was close to free. In every other state a short future cost 1.2% to 2.3% of the hedged amount a month.` };
  if (s.name === "Exhaustion") return { head: a.size > 0.005 ? `No new hedge, hold ${share(1 - a.size)} of the usual stocks` : "No new hedge", text: "The chance of a further fall is high, but the average return from here was good. New protection is dear and late." };
  if (a.size > 0.005) return { head: `Hold ${share(1 - a.size)} of the usual stocks, buy no protection`, text: "Swings are above 15% a year. Move the difference into Treasury bills or a Treasury fund until they calm down." };
  return { head: "No hedge", text: "No trigger is active. Protection bought in this state lost money on average, whatever the instrument." };
}

// ---------- the matrix ----------
function Matrix({ data, view }) {
  const trust = Object.fromEntries(data.study.confidence.map((c) => [`${c.h}|${c.x}`, c]));
  const text = (c, f) => view === "prob" ? chance(c.prob) : view === "base" ? chance(c.base) : view === "diff" ? points(c.prob - c.base) : view === "week" ? points(c.prob - c.week) : trust[`${c.h}|${f}`].label;
  const depth = (c, f) => view === "prob" ? c.prob * 1.05 : view === "base" ? c.base * 1.05 : view === "diff" ? Math.max(0, c.prob - c.base) * 4 : view === "week" ? Math.max(0, c.prob - c.week) * 4 : { Good: 0.6, Fair: 0.3, Weak: 0.04 }[trust[`${c.h}|${f}`].label];
  return (
    <div className="tl-scroll">
      <table className="tl-table" style={{ borderCollapse: "separate", borderSpacing: 3, tableLayout: "fixed", minWidth: 330 }}>
        <thead><tr><th scope="col" style={{ width: "22%" }}>Falls by</th>{data.horizons.map((h) => <th key={h} scope="col" className="c">{SPAN[h]}</th>)}</tr></thead>
        <tbody>{data.matrix.map((r) => (
          <tr key={r.fall}>
            <th scope="row" style={{ border: 0, verticalAlign: "middle" }}>{share(r.fall)} or more</th>
            {r.cells.map((c) => (
              <td key={c.h} title={`Now ${chance(c.prob)}, usually ${chance(c.base)}, a week ago ${chance(c.week)}`} style={{ textAlign: "center", padding: "10px 4px", border: 0, borderRadius: 5, background: slate(Math.max(0.02, Math.min(0.72, depth(c, r.fall)))), color: TL.text, fontSize: 17, fontWeight: 720 }}>{text(c, r.fall)}</td>))}
          </tr>))}</tbody>
      </table>
    </div>
  );
}

/** Range of outcomes at each horizon: nine in ten and half of the cases. */
function Fan({ fan }) {
  const [ref, W] = useWidth(), H = 250, x0 = 46, y0 = 12, y1 = H - 28, lo = Math.min(-0.12, ...fan.map((f) => f.low5pct)) - 0.01, hi = Math.max(0.1, ...fan.map((f) => f.q95)) + 0.01;
  const Y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0), step = (W - x0 - 10) / fan.length, bw = Math.min(56, step * 0.4), ticks = [-0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].filter((t) => t > lo && t < hi);
  return (
    <div className="tl-chart" ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Range of S&P 500 outcomes at each horizon">
        {ticks.map((t) => <g key={t}><line x1={x0} x2={W} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? TL.base : TL.grid} strokeWidth={t === 0 ? 1.5 : 1} /><text className="tl-ax" x={x0 - 8} y={Y(t) + 4} textAnchor="end">{pct(t, 0)}</text></g>)}
        {fan.map((f, i) => { const x = x0 + step * (i + 0.5); return (
          <g key={f.h}>
            <rect x={x - bw / 2} width={bw} y={Y(f.q95)} height={Y(f.q5) - Y(f.q95)} rx="4" fill={TL.g3} opacity="0.55" />
            <rect x={x - bw / 2} width={bw} y={Y(f.q75)} height={Y(f.q25) - Y(f.q75)} rx="3" fill={TL.g2} />
            <line x1={x - bw / 2} x2={x + bw / 2} y1={Y(f.q50)} y2={Y(f.q50)} stroke={TL.text} strokeWidth="2" />
            <line x1={x - bw / 2 - 5} x2={x + bw / 2 + 5} y1={Y(f.low5pct)} y2={Y(f.low5pct)} stroke={TL.light} strokeWidth="2.5" strokeLinecap="round" />
            <text className="tl-ax" x={x} y={H - 6} textAnchor="middle">{SPAN[f.h]}</text>
          </g>); })}
      </svg>
    </div>
  );
}

// ---------- the trade ----------
function Trade({ data }) {
  const [size, setSize] = useState("100000"), a = data.action, o = data.option, cover = a.tactical * +size, exact = cover / data.future.micro, n = Math.round(exact), live = o.kind === "quote";
  if (!(a.tactical > 0)) return (
    <Section title="The trade" sub="No tactical hedge at the moment" note="A trade example appears here when a tactical hedge is on. This is general information, not advice.">
      <KV label="Preferred" sub={a.cut > 0.005 ? "Sell part of the stocks, hold Treasury bills or a 7 to 10 year Treasury fund" : "Protection cost money on average in this state"}>{a.cut > 0.005 ? `Hold ${share(1 - a.cut)}` : "Nothing"}</KV>
      <KV label="Opens a hedge" sub="Two closes in a row at 50 on the Hedge Opportunity Score, or the correlation alert near the high">Score {num(data.state.H)}</KV>
    </Section>
  );
  return (
    <Section title="The trade" sub={`${share(a.tactical)} of the stocks`} aside={<Segmented ariaLabel="Stocks held" options={[["100000", "$100k"], ["250000", "$250k"], ["1000000", "$1m"]]} value={size} onChange={setSize} />}
      note={<>Entry: the next close after the signal. {live ? <>Option prices: {o.source}, {day(o.quoted)}. </> : <><b>The option prices are an estimate from the VIX, not quotes.</b> In 2023 to 2025 such estimates missed the real premium by 8% on average. Check your broker. </>}<b>This is an example calculation, not advice.</b> Futures can lose more than the margin paid.</>}>
      <KV label="Preferred: sell Micro E-mini S&P 500 futures (MES)" sub={`$5 times the index, ${usd(data.future.micro)} each. ${num(exact, 2)} contracts would be exact`}><b>{n < 1 ? "Less than one" : `Sell ${n}`}</b></KV>
      <KV label="What it covers" sub={n < 1 ? "One contract would hedge more than the model wants. Sell stocks instead" : `Of ${usd(+size)} in stocks. A 5% fall adds about ${usd(n * data.future.micro * 0.05)}, a 5% rise costs the same`}>{n < 1 ? "—" : share(n * data.future.micro / +size)}</KV>
      <KV label="No futures account" sub="Sell the same share of the stocks and hold Treasury bills. Same result, no margin">{usd(cover)}</KV>
      <KV label={live ? "If the loss must be limited: SPY put spread" : "If the loss must be limited: SPY put spread, estimated price"} sub={`Buy the ${num(o.legs[0].strike)} put, sell the ${num(o.legs[1].strike)} put, ${live ? `expiry ${day(o.expiry)}, ${o.days} days` : `about ${o.days} days to expiry`}. One spread insures ${usd(100 * o.spy)}`}><b>{live ? "" : "About "}{usd(100 * o.cost)} each</b></KV>
      <KV label="Most it can lose and make" sub={`Break-even at expiry ${num(o.breakeven, 2)} on SPY, ${pct(o.breakevenPct)} from here`}>{usd(100 * o.cost)} / {usd(100 * o.most)}</KV>
      <KV label="Price check" sub="Average payout at expiry in past markets, scaled to today's expected swings, for each dollar of premium. Below $1 is the usual price of insurance">{usd(o.value, 2)}</KV>
      <KV label="When to close the spread" sub="When the hedge signal ends, or after 21 sessions, then buy a new one if the signal is still on. A stop at half the premium made results worse">With the signal</KV>
    </Section>
  );
}

function Today({ data }) {
  const [view, setView] = useState("prob"), [tf, setTf] = useState("2Y"), narrow = useNarrow(), v = headline(data), s = data.state;
  const one = data.matrix.find((r) => r.fall === 0.05).cells.find((c) => c.h === 21), ten = data.matrix.find((r) => r.fall === 0.1).cells.find((c) => c.h === 63), f21 = data.fan.find((f) => f.h === 21);
  const c = useMemo(() => { const q = data.series, { dates, arrays: [spx, p5, base, state] } = sliceByTf(q.dates, [q.spx, q.p5, q.base, q.state], tf); return { dates, spx, p5: p5.map((x) => x * 100), base: base.map((x) => x * 100), state }; }, [data, tf]);
  const at = data.states.indexOf("Attractive"), lo = Math.min(...c.spx.filter(Boolean)), hi = Math.max(...c.spx.filter(Boolean));
  const advice = (
    <Section title="Recommended now" sub={`Close of ${day(data.asOf)}`}>
      <div className="tl-callout" style={{ marginBottom: 6 }}>
        <p style={{ fontSize: 20, lineHeight: 1.2, fontWeight: 780, fontStretch: "108%", letterSpacing: "-0.018em", color: data.action.tactical > 0 ? "var(--tl-light)" : "var(--tl-text)" }}>{v.head}</p>
        <p style={{ marginTop: 5 }}>{v.text}</p>
      </div>
      <KV label="State of the market" sub={STATE[s.name].short}><Signal kind={s.name === "Attractive" ? "on" : "off"}>{STATE[s.name].name}</Signal></KV>
      <KV label="In this state for" sub={`Before: ${STATE[s.before].name.toLowerCase()}`}>{s.days} sessions</KV>
      <KV label="Close or cut the hedge when" sub="Market internals recover (below 0.50), selling is exhausted (RSI below 30), or 63 sessions have passed">Internals {num(s.W, 2)}, RSI {num(s.rsi)}</KV>
      <KV label="Raise it to full size when" sub="Two closes in a row at 70 or more on the Hedge Opportunity Score">Score {num(s.H)}</KV>
      <KV label="Main risk" sub="The market keeps rising. Since 2008 half of these hedges lost money, 2.7% on average at the size used">Missed gains</KV>
    </Section>
  );
  return (
    <>
      <Stats min={160}>
        <Stat label="5% fall within 1 month" value={chance(one.prob)} tone={one.prob >= 1.25 * one.base ? "lit" : undefined} sub={`Usually ${chance(one.base)}. A week ago ${chance(one.week)}`} />
        <Stat label="10% fall within 3 months" value={chance(ten.prob)} sub={`Usually ${chance(ten.base)}. Low confidence`} />
        <Stat label="Expected swings, 1 month" value={pc(f21.vol * 100, 0)} sub={`A year. The VIX says ${num(s.vix, 1)}`} />
        <Stat label="Hedge" value={share(data.action.size)} tone={data.action.tactical > 0 ? "lit" : data.action.size > 0.005 ? undefined : "dim"} sub="Share of the stocks held" />
      </Stats>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.25fr) minmax(0, 1fr)", marginTop: 26 }}>
        <div className="tl-stack">
          {narrow && advice}
          <Section title="How likely is a fall?" sub="S&P 500 closes this far below today's close at some point in the period" note={<>
            <b>In words.</b> Since 1966, a fall of at least 5% within one month followed {pc(one.base * 100)} of all days. Given today&apos;s market the estimate is {pc(one.prob * 100)}. There is no forecast for six months, because none of the models beat the plain frequency there ({chance(data.matrix.find((r) => r.fall === 0.05).base126)} for a 5% fall).
          </>}>
            <div style={{ marginBottom: 10 }}><Segmented ariaLabel="What to show" options={SHOW} value={view} onChange={setView} /></div>
            <Matrix data={data} view={view} />
          </Section>
          <Section title="Chance of a 5% fall within one month" aside={<Range options={TF_LIST} value={tf} onChange={setTf} />} note="The bands are the times when hedging was attractive. They often come while the chance of a fall is still normal: high chances appear mostly after the market has fallen.">
            <TimeChart dates={c.dates} height={400} label="S&P 500 and the chance of a 5% fall within one month" keyItems={[{ name: "Chance of a 5% fall", tone: "light" }, { name: "Usual frequency", tone: "g2" }, { name: "Attractive moment to hedge", shape: "band" }]}
              panels={[
                { title: "S&P 500, log scale", share: 1.2, scale: "log", domain: [lo * 0.97, hi * 1.03], format: (x) => num(x), bands: stretches(c.state, (x) => x === at).map(([from, to]) => ({ from, to })), lines: [{ name: "S&P 500", values: c.spx, tone: "soft", end: true }] },
                { title: "Chance, in percent", share: 1, domain: [0, Math.max(40, ...c.p5.filter(Number.isFinite)) + 3], format: (x) => `${num(x)}%`, lines: [{ values: c.base, tone: "g2" }, { values: c.p5, tone: "light", fish: true, end: "" }] },
              ]}
              tip={(i) => ({ head: day(c.dates[i]), rows: [["S&P 500", num(c.spx[i], 1)], ["Chance", pc(c.p5[i], 0), true], ["Usual", pc(c.base[i], 0)], ["State", STATE[data.states[c.state[i]]]?.name]] })} />
          </Section>
          <Section title="Range of outcomes" sub="From today's expected swings" note="Bright box: half of all cases. Faint box: nine in ten. White line: the middle. Lit line: in one case in twenty the market closes below it at some point.">
            <Fan fan={data.fan} />
          </Section>
        </div>
        <div className="tl-stack">
          {!narrow && advice}
          <Trade data={data} />
          <Section title="Three ways to measure a fall" sub="At least 5% within one month, from expected swings alone" note="The matrix uses the middle one: it is what a hedge can be closed on.">
            <KV label="At the end of the month" sub="Close to close">{chance(f21.end5)}</KV>
            <KV label="At any point in the month" sub="Lowest close against today">{chance(f21.low5)}</KV>
            <KV label="From any later top" sub="Counts falls that start after a further rise. Historical frequency 25%">Not used</KV>
          </Section>
        </div>
      </div>
    </>
  );
}

// ---------- instruments ----------
const LEG = [["future", "Short future"], ["inverse", "Inverse fund (SH)"], ["put", "Put"], ["spread", "Put spread"], ["vixy", "VIXY, quarter size"], ["ief", "Stocks to Treasuries"], ["defensive", "Stocks to defensives"]];
const EIGHT = { "Fall probability": "Chance of a 5% fall at 25% or more", "Market Risk Score": "Market Risk Score at 80 or more", "Hedge signal (score and alert)": "Opportunity score and correlation alert", "Dynamic selection": "Futures near the high, Treasuries when volatile" };
const STRUCT = { "Put 40d, 45 days": "Put, delta 0.40, 45 days", "Put 25d, 45 days": "Put, delta 0.25, 45 days", "Put 10d, 45 days": "Put, delta 0.10, 45 days", "Put 40d, 90 days": "Put, delta 0.40, 90 days", "Put spread 40/15, 45 days": "Put spread, 45 days", "Put spread 40/15, 90 days": "Put spread, 90 days", "Put ratio 1x2 40/15, 45 days": "Put ratio spread, buy 1 sell 2", "Put calendar 30/90 days": "Put calendar, 30 and 90 days", "Put diagonal 30/90 days": "Put diagonal, 30 and 90 days", "Collar 25/25, 45 days": "Collar, 45 days" };
const GUIDE = [
  ["Micro E-mini futures (MES)", "First choice when the hedge signal is on", "Cheapest and exact. Needs margin, trades almost around the clock, rolls every quarter. NQ and RTY fall more than the S&P 500, but follow it less closely"],
  ["Fewer stocks, more bills or Treasuries", "First choice when swings are large", "Same protection as futures without margin. May trigger taxes. Treasuries can fall together with stocks, as in 2022"],
  ["Put spread", "Hedge signal on, and a rally must not hurt", "The most you can lose is the premium. Protection ends at the lower strike"],
  ["Inverse funds (SH, PSQ, RWM)", "Small accounts, for days to a few weeks", "They reset every day, so results drift. SDS and QID drift about four times as much"],
  ["VIXY, VIXM", "Only while the hedge signal is on, and small", "In every other state VIXY lost 5% to 8% a month. A few spikes make all the profit"],
];

function Strategies({ data }) {
  const s = data.study, [per, setPer] = useState("2008"), dyn = per === "2008" ? s.dynamic : s.dynamic12, o = s.optionData, narrow = useNarrow();
  const pick = { "No hedge": "No hedge", "Futures near the high, IEF when volatile": "Futures, then Treasuries", "Half futures half spread, IEF": "Half futures half put spread, then Treasuries", "Put spread near the high, IEF when volatile": "Put spread, then Treasuries", "40d put near the high, IEF": "Put, then Treasuries", "Fixed 28.8% futures": "The same average hedge, always on" };
  return (
    <div className="tl-stack tl-first">
      <Section title="Protection paid for itself in only one of five states" sub="Average result of one month of each hedge, in percent of the amount hedged, 2008 to 2025" note={<>
        Traded at the next close, held 21 sessions. Option results use real SPY bid and ask prices. <b>The gains in the first row are small and not statistically certain</b> (futures: {signed(s.states[0].ci.future[0])} to {signed(s.states[0].ci.future[1])}). The cost in the other states is much clearer, except when selling is exhausted. The states were defined with these years in view.
      </>}>
        <Table names={["State", "5% fall followed", "S&P 500", ...LEG.map((l) => l[1]), "Days"]}>
          {FIRST.map((k) => s.states.find((r) => r.name === k)).map((r) => (
            <tr key={r.name} className={r.name === data.state.name ? "lit" : undefined}><th scope="row">{STATE[r.name].name}{r.name === data.state.name ? ", now" : ""}</th><td className="r">{share(r.fall5)}</td><td className={`r ${tone(r.market)}`}>{signed(r.market)}</td>{LEG.map(([k]) => <td key={k} className={`r ${tone(r[k])}`}>{signed(r[k], 1)}</td>)}<td className="r dim">{num(r.days)}</td></tr>))}
        </Table>
      </Section>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.15fr) minmax(0, 1fr)" }}>
        <div className="tl-stack">
          <Section title="Eight ways to decide on a hedge" sub="Portfolio of stocks plus a short future, 2008 to 2025" note="With dividends and costs. A high chance of a fall or a high risk score starts the hedge too late: both cost about 2% a year. They still limited the worst fall better than a fixed hedge of the same size.">
            <Table names={["Rule", "A year", "Worst fall", "Return per risk", "Gains kept", "Losses kept", "Hedge a year", "Trades", "Won"]}>
              {s.eight.map((r) => <tr key={r.rule} className={r.rule === "Dynamic selection" ? "lit" : undefined}><th scope="row">{EIGHT[r.rule] || r.rule}</th><td className="r">{pc(r.CAGR)}</td><td className="r">{pc(r.MaxDD, 0)}</td><td className="r">{num(r.Sharpe, 2)}</td><td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td><td className={`r ${tone(r.hedge_pa)}`}>{signed(r.hedge_pa)}</td><td className="r">{r.n || "—"}</td><td className="r">{r.win == null ? "—" : pc(r.win, 0)}</td></tr>)}
            </Table>
          </Section>
          <Section title="Futures or options for the same signals?" aside={<Segmented ariaLabel="Period" options={[["2008", "Since 2008"], ["2012", "Since 2012"]]} value={per} onChange={setPer} />} note="Each row hedges near the high with the first instrument and moves stocks to Treasuries when swings are large. Options kept more of the gains, but cost 1.0% to 1.8% a year more than futures.">
            <Table names={["Instrument", "A year", "Worst fall", "Return per risk", "Gains kept", "Losses kept"]}>
              {Object.entries(pick).map(([k, name]) => [name, dyn.find((r) => r.rule === k)]).map(([name, r]) => <tr key={name} className={name === "Futures, then Treasuries" ? "lit" : undefined}><th scope="row">{name}</th><td className="r">{pc(r.CAGR)}</td><td className="r">{pc(r.MaxDD, 0)}</td><td className="r">{num(r.Sharpe, 2)}</td><td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td></tr>)}
            </Table>
          </Section>
          <Section title="How large should the hedge be?" sub="Opportunity score with futures, 2008 to 2025" note="More hedge helped step by step, with no best size. The model starts at 50% and goes to 100% only after two closes at 70. A smaller size gives up results in proportion, nothing else.">
            <Table names={["Size", "A year", "Return per risk", "Gains kept", "Losses kept", "Hedge a year"]}>{s.sizes.map((r) => <tr key={r.name}><th scope="row">{r.name.replace("HOS futures at ", "")}</th><td className="r">{pc(r.CAGR)}</td><td className="r">{num(r.Sharpe, 2)}</td><td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td><td className={`r ${tone(r.hedge_pa)}`}>{signed(r.hedge_pa)}</td></tr>)}</Table>
          </Section>
          <Section title="How far inverse funds drift" sub="Gap to the exact opposite of the index, since 2008" note="Average and worst case. The drift hurts most in wild markets, which is when they are used.">
            <Table names={["Fund", "Held", "In calm markets", "In wild markets", "Worst"]}>{s.inverse.filter((r) => ["SH", "SDS"].includes(r.fund) && [21, 63, 126].includes(r.days)).map((r) => <tr key={r.fund + r.days}><th scope="row">{r.fund}</th><td className="r">{SPAN[r.days]}</td><td className={`r ${tone(r.calm)}`}>{signed(r.calm)}</td><td className={`r ${tone(r.wild)}`}>{signed(r.wild)}</td><td className="r">{pc(r.worst, 0)}</td></tr>)}</Table>
          </Section>
        </div>
        <div className="tl-stack">
          <Section title="Buying puts when a fall looks likely was the worst moment" sub="Average result of one trade, percent of the insured amount" note={`From ${num(o.trades)} simulated trades at real quotes. A high chance of a fall comes with high option prices, and the prices rise more than the chance does.`}>
            <Table names={["Chance of a 5% fall in a month", "Put", "Put spread", "Days"]}>{s.byChance.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td className={`r ${tone(r.put)}`}>{signed(r.put, 2)}</td><td className={`r ${tone(r.spread)}`}>{signed(r.spread, 2)}</td><td className="r dim">{num(r.days)}</td></tr>)}</Table>
          </Section>
          <Section title="Which option structure?" sub="One trade, percent of the insured amount" note="Always: bought every day. Hedge signal: bought only while the model had a tactical hedge on. The ratio spread and the collar can lose far more than their cost. A stop at half the premium made the put spread worse, so it is held until the signal ends.">
            <Table names={["Structure", "Cost", "Always", "Hedge signal", ...(narrow ? [] : ["Won", "Worst"])]}>{s.structures.filter((r) => STRUCT[r.name]).map((r) => <tr key={r.name}><th scope="row">{STRUCT[r.name]}</th><td className="r">{pc(r.cost, 1)}</td><td className={`r ${tone(r.always)}`}>{signed(r.always, 2)}</td><td className={`r ${tone(r.signal)}`}>{signed(r.signal, 2)}</td>{!narrow && <><td className="r">{share(r.win)}</td><td className="r">{pc(r.worst, 0)}</td></>}</tr>)}</Table>
          </Section>
          <Section title="When to use what" note="General information, not advice.">
            {GUIDE.map(([a, b, c]) => <KV key={a} label={<b>{a}</b>} sub={<>{b}. {c}</>} />)}
          </Section>
        </div>
      </div>
    </div>
  );
}

// ---------- past days with a similar forecast ----------
function Similar({ data }) {
  const m = data.similar, now = data.matrix.find((r) => r.fall === 0.05).cells.find((c) => c.h === 21).prob, st = data.study.firstFall, name = STATE[data.state.name].name.toLowerCase();
  return (
    <div className="tl-stack tl-first">
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1fr)" }}>
        <Section title="The same chance, a different outcome" sub={`Days with a chance within ${num(m.width * 100, 1)} points of today's ${chance(now)}`} note="Days next to each other share their outcomes, so these are far fewer independent cases than days.">
          <Table names={["Since 1980", "5% fall in 1 month", "10% fall in 3 months", "S&P 500, 1 month", "3 months", "Days"]}>
            {[["All such days", m.all], [`In today's state (${name})`, m.same]].map(([k, r], i) => <tr key={k} className={i ? "lit" : undefined}><th scope="row">{k}</th><td className="r">{share(r.hit21)}</td><td className="r">{share(r.hit63)}</td><td className={`r ${tone(r.r21)}`}>{pct(r.r21)}</td><td className={`r ${tone(r.r63)}`}>{pct(r.r63)}</td><td className="r dim">{num(r.days)}</td></tr>)}
          </Table>
        </Section>
        <Section title="Normal correction or something worse?" sub="First close 5% below a record high, since 1980" note="54 cases, 19 of which became falls of 10% or more. Chance: at least 1.5 times its usual frequency on that day. Score: Hedge Opportunity Score at 50 or more in the month before. Found after the fact, so treat it as a second opinion.">
          <Table names={["What the model said", "Cases", "Became 10% or more"]}>{st.map((r) => <tr key={r.name} className={r.name === "Both" ? "lit" : undefined}><th scope="row">{{ Neither: "Neither chance nor score was high", "Opportunity score only": "Only the score", "Chance only": "Only the chance", Both: "Both" }[r.name]}</th><td className="r">{r.n}</td><td className="r">{r.big} ({share(r.big / r.n)})</td></tr>)}</Table>
        </Section>
      </div>
      <Section title="The latest times with a similar chance" sub="At least one quarter apart, only days whose three months are over">
        <Table names={["Date", "Chance then", "State", "Lowest in 1 month", "Lowest in 3 months", "After 1 month", "After 3 months"]} left={["State"]}>
          {m.rows.map((r) => <tr key={r.date} style={{ whiteSpace: "nowrap" }}><th scope="row">{day(r.date)}</th><td className="r">{chance(r.prob)}</td><td>{r.state === "Attractive" ? <Signal kind="on">{STATE[r.state].name}</Signal> : STATE[r.state].name}</td><td className="r">{pct(r.low21)}</td><td className="r">{pct(r.low63)}</td><td className={`r ${tone(r.r21)}`}>{pct(r.r21)}</td><td className={`r ${tone(r.r63)}`}>{pct(r.r63)}</td></tr>)}
        </Table>
      </Section>
    </div>
  );
}

// ---------- calibration ----------
const CASES = [["10|0.03", "3%, 2 weeks"], ["21|0.05", "5%, 1 month"], ["42|0.07", "7%, 2 months"], ["63|0.1", "10%, 3 months"]];
function Confidence({ data }) {
  const s = data.study, [k, setK] = useState("21|0.05"), [since, setSince] = useState("1980"), [h, x] = k.split("|").map(Number);
  const rel = s.reliability.find((r) => r.h === h && r.x === x && r.since === +since), c = s.confidence.find((r) => r.h === h && r.x === x), t = since === "1980" ? c.all : c.new;
  const top = Math.ceil(Math.max(...rel.rows.flatMap((r) => [r.said, r.came])) * 10 + 0.3) / 10, now = data.matrix.find((r) => r.fall === x).cells.find((q) => q.h === h);
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.1fr) minmax(0, 1fr)" }}>
      <div className="tl-stack">
        <Section title="When the model said 20%, did it happen 20% of the time?" sub="On the dashed line: exactly as often as forecast" aside={<Segmented ariaLabel="Years" options={[["1980", "Since 1980"], ["2012", "Since 2012"]]} value={since} onChange={setSince} />} note={<>Each year was forecast by a model that had seen only earlier years. The fish is today&apos;s forecast. Across all years the model says a little too much: forecasts averaged {pc(t.mean * 100)}, falls came {pc(t.freq * 100)} of the time.</>}>
          <div style={{ marginBottom: 10 }}><Segmented ariaLabel="Which fall" options={CASES} value={k} onChange={setK} /></div>
          <Scatter points={rel.rows.map((r) => ({ x: r.said, y: r.came, on: true, date: data.asOf, n: r.n }))} path={rel.rows.map((r) => ({ x: r.said, y: r.came }))} now={{ x: now.prob, y: now.prob }} xDomain={[0, top]} yDomain={[0, top]} xTitle="Chance the model gave" yTitle="How often the fall came" diagonal r={9} height={400} format={(v) => `${num(v * 100)}%`} label="Forecast chance against what happened" tip={(p) => [["Model said", pc(p.x * 100)], ["Came true", pc(p.y * 100)], ["Days", num(p.n)]]} />
        </Section>
        <Section title="Twelve methods, one choice" sub="Improvement over the plain historical frequency, average of 30 combinations" note="The choice was made on 1980 to 2011 only, by a rule written down first. Zero means no better than always quoting the historical frequency. Since 2012 the average over all horizons is zero, because the long horizons lost what the short ones gained. The logit with the Hedge Opportunity Score did better there, but that score was built with those years in view, so it stays on watch.">
          <Table names={["Method", "1980 to 2011", "2012 to 2026"]}>{s.methods.filter((m) => m.k !== "A").sort((a, b) => b.old - a.old).map((m) => <tr key={m.k} className={m.k === "M" ? "lit" : undefined}><th scope="row">{m.name}{m.k === "M" ? ", chosen" : ""}</th><td className={`r ${tone(m.old)}`}>{signed(m.old)}</td><td className={`r ${tone(m.new)}`}>{signed(m.new)}</td></tr>)}</Table>
        </Section>
        <Section title="Data quality">
          <KV label="Option prices" sub="A free public copy of end-of-day quotes, not an exchange product. Four sessions are missing">SPY, 2008 to 2025</KV>
          <KV label="Check 1: against the VIX" sub="Implied volatility from the quotes, daily">{num(s.optionData.vixCorr, 2)} correlation</KV>
          <KV label="Check 2: against the Cboe put-write index" sub="The same strategy rebuilt from the quotes, monthly">{num(s.optionData.putCorr, 2)} correlation</KV>
          <KV label="Live option prices" sub={data.optionNote || `${data.option.source}, ${day(data.option.quoted)}`}><Signal kind={data.optionNote ? "ring" : "on"}>{data.optionNote ? "Estimated" : "Arrived"}</Signal></KV>
          <KV label="S&P 500 future" sub={data.future.source}>{num(data.future.price, 2)}</KV>
        </Section>
      </div>
      <div className="tl-stack">
        <Section title="What to trust" note={`Improvement in the average squared error (Brier score) against the historical frequency. Each row is the average over all six sizes of fall.`}>
          <Table names={["Horizon", "1980 to 2011", "2012 to 2026", "Verdict"]} left={["Verdict"]}>{s.horizonSkill.map((r) => <tr key={r.h}><th scope="row">{SPAN[r.h]}</th><td className={`r ${tone(r.old)}`}>{signed(r.old)}</td><td className={`r ${tone(r.new)}`}>{signed(r.new)}</td><td>{{ 10: "Useful", 21: "Useful, but modest", 42: "Little beyond the usual frequency", 63: "Read the usual frequency", 126: "Dropped" }[r.h]}</td></tr>)}</Table>
        </Section>
        <Section title={`Numbers for ${CASES.find((q) => q[0] === k)[1].replace(",", " within")}`} sub={since === "1980" ? "1980 to 2026" : "2012 to 2026"}>
          <KV label="Error, model against history" sub="Brier score, lower is better">{num(t.brier, 4)} / {num(t.brierBase, 4)}</KV>
          <KV label="Log loss, model against history" sub="Punishes confident mistakes, lower is better">{num(t.log, 3)} / {num(t.logBase, 3)}</KV>
          <KV label="Improvement" sub={`Range of plausible values ${signed(t.lo * 100)} to ${signed(t.hi * 100)}, resampled in half-year blocks`}><b>{signed(t.skill * 100)}</b></KV>
          <KV label="Against volatility alone" sub="What trend and breadth add">{signed(t.vsVol * 100)}</KV>
          <KV label="Telling risky from calm days" sub="0.5 is a coin toss, 1 is perfect">{num(t.auc, 2)}</KV>
        </Section>
        <Section title="Markets the model had never seen" sub="Volatility part, fixed on US data from 1960 to 2011" note="Compared with a hard benchmark: the true frequency of each market, known only afterwards. The markets move together, so 15 countries are not 15 independent tests.">
          <Table names={["5% fall within", "Said", "Came", "Improvement", "Better in"]}>
            {s.unseen.us.filter((r) => r.x === 0.05).map((r) => <tr key={`u${r.h}`}><th scope="row">US 1928 to 1959, {SPAN[r.h]}</th><td className="r">{share(r.said)}</td><td className="r">{share(r.came)}</td><td className="r">{signed(r.skill)}</td><td className="r dim">—</td></tr>)}
            {s.unseen.countries.filter((r) => r.x === 0.05).map((r) => <tr key={`c${r.h}`}><th scope="row">15 countries, {SPAN[r.h]}</th><td className="r">{share(r.said)}</td><td className="r">{share(r.came)}</td><td className="r">{signed(r.skill)}</td><td className="r">{r.better} of {r.n}</td></tr>)}
          </Table>
        </Section>
        <Section title="Use in SHOL">
          <Steps items={["Do not size the Russell 2000 short by the chance of a fall. In a stand-in for SHOL since 2005 that cut the return from 9.0% to 5.3% a year.", "On 95% of the days with a Trend Health short the chance was above normal anyway. Using both would count the same information twice.", "Open the short on Trend Health or on the hedge signal: 11.8% a year in the same test.", "Use the chance as a second opinion at the first 5% fall, and keep monthly purchases on schedule. Waiting did not pay."]} />
        </Section>
      </div>
    </div>
  );
}

export default function DrawdownView({ data, loading, error, onRetry }) {
  const [view, setView] = useState("TODAY");
  if (loading) return <Loading>Reading the forecasts and the trade</Loading>;
  if (error) return <Failure onRetry={onRetry}>The data service answered: {error}</Failure>;
  if (!data?.matrix) return <Failure title="No data">There is no forecast yet.</Failure>;
  const View = { TODAY: Today, STRATEGIES: Strategies, SIMILAR: Similar, CONFIDENCE: Confidence }[view];
  return (
    <>
      <div className="tl-bar"><Segmented ariaLabel="View" options={VIEWS} value={view} onChange={setView} /></div>
      <View data={data} />
    </>
  );
}
