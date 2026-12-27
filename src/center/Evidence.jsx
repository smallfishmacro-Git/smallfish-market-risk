import { useMemo, useState } from "react";
import { num, pc, pct, share, signed, Table, tone, useNarrow } from "../HedgeView.jsx";
import { day, month } from "../taillight/tokens.js";
import { Empty, KV, Section, Segmented, Stat, Stats } from "../taillight/ui.jsx";
import { TimeChart } from "../taillight/chart.jsx";
import { SPAN, STATE, chance } from "./CommandCenter.jsx";
import { Term } from "./ui.jsx";

// ═══════════════════════════════════════════════════════════════
// EVIDENCE: backtests that the nightly job runs again on every update (compute_market_risk_center_json.py)
// ═══════════════════════════════════════════════════════════════
export const RULE = {
  hold: ["Buy and hold", "The S&P 500 with dividends", "No rule"],
  vixy: ["VIXY model", "The existing model of this site, in its version with the best return per risk", "Settings chosen with these years in view"],
  trend: ["Trend rule", "Fully hedged after two closes below the 200-day average", "Textbook rule, not fitted here"],
  risk: ["Market Risk Score", "Half hedged after two closes at 80 or more, one month", "Walk-forward score, threshold seen"],
  opportunity: ["Hedge Opportunity Score", "Half from 50, full from 70", "Rule built with these years in view"],
  chance: ["Chance of a fall", "Half hedged after two closes at 25% or more for a 5% fall in one month", "Walk-forward chance, threshold seen"],
  rally: ["Rally hedge alone", "Half hedged on a bounce below the 200-day average, with pressure from yields or defensive sectors", "Rule built with these years in view"],
  system: ["All signals with futures", "Score, alert, rally hedge and brake, everything with futures", "Rules built with these years in view"],
  one: ["Command center before 2.0", "Without the rally hedge, as it was until 27 December 2026", "Rules built with these years in view"],
  dynamic: ["Command center", "Version 2.0: futures for the signals, Treasuries when swings are large", "Rules built with these years in view"],
};
const N = (v, d = 0) => (v == null ? "—" : num(v, d)), P = (v, d = 0) => (v == null ? "—" : pc(v, d));
const COLS = {
  main: ["Main", [["A year", (r) => pc(r.cagr)], ["Worst fall", (r) => pc(r.fall, 0)], [<Term key="s">Sharpe</Term>, (r) => num(r.sharpe, 2)], [<Term key="u">Upside kept</Term>, (r) => P(r.up)], [<Term key="d">Downside kept</Term>, (r) => P(r.down)], ["Worst fall avoided", (r) => P(r.avoided)]]],
  risk: ["Risk", [["Swings a year", (r) => pc(r.vol)], ["Worst fall", (r) => pc(r.fall)], [<Term key="s">Sharpe</Term>, (r) => num(r.sharpe, 2)], [<Term key="o">Sortino</Term>, (r) => num(r.sortino, 2)], [<Term key="c">Calmar</Term>, (r) => num(r.calmar, 2)]]],
  hedge: ["Hedges", [["Average hedge", (r) => (r.key === "hold" ? "—" : pc(r.size, 0))], ["Hedge result a year", (r) => (r.cost == null ? "—" : signed(r.cost)), (r) => (r.cost == null ? "dim" : tone(r.cost))], ["Trades", (r) => N(r.trades)], ["Sessions each", (r) => N(r.days)], ["Won", (r) => P(r.win)], ["Average gain", (r) => (r.gain == null ? "—" : signed(r.gain))], ["Average loss", (r) => (r.loss == null ? "—" : signed(r.loss))]]],
  fixed: ["Against a fixed hedge", [["A year", (r) => pc(r.cagr)], ["Fixed hedge of the same size", (r) => P(r.fixed, 1)], ["Difference", (r) => (r.fixed == null ? "—" : signed(r.cagr - r.fixed)), (r) => (r.fixed == null ? "dim" : tone(r.cagr - r.fixed))], ["Worst fall", (r) => pc(r.fall, 0)], ["With the fixed hedge", (r) => P(r.fixedFall)]]],
};
const NOTES = {
  main: "Upside and downside kept compare the average rising and falling month with the S&P 500. Worst fall avoided is the part of the worst fall of the index that the strategy spared you.",
  risk: "All three ratios relate return to risk, and higher is better. Sharpe and Sortino use the return above Treasury bills.",
  hedge: "Hedge result: what the hedge itself added to or took from the portfolio each year. Below zero is the price of the protection. A trade lasts from the first to the last session with a hedge on.",
  fixed: "The fairest test: the same average hedge, but always on. A positive difference means that the timing was worth something.",
};

export function Backtests({ e }) {
  const [per, setPer] = useState(e.tables[0].key), [view, setView] = useState("main"), t = e.tables.find((x) => x.key === per), [pick, setPick] = useState("dynamic"), cols = COLS[view][1], live = e.tables.find((x) => x.key === "live");
  const row = (k) => t.rows?.find((r) => r.key === k), best = row(pick) || t.rows?.[t.rows.length - 1], base = row("hold");
  const line = useMemo(() => {
    const c = e.curve, from = t.start && per !== "live" ? c.dates.findIndex((x) => x >= t.start) : 0, a = Math.max(0, from), b = c[pick], first = Math.max(a, b.findIndex((v) => v != null)), n = (v) => v.slice(first).map((x) => (x == null ? null : (x / v[first]) * 100));
    const A = n(b), B = n(c.hold), fall = (v) => { let m = 0; return v.map((x) => { m = Math.max(m, x); return (x / m - 1) * 100; }); };
    return { dates: c.dates.slice(first), A, B, fa: fall(A), fb: fall(B) };
  }, [e, t, per, pick]);
  const all = [...line.A, ...line.B].filter(Number.isFinite), names = Object.keys(RULE).filter((k) => k !== "hold" && e.curve[k]);
  return (
    <div className="tl-stack tl-first">
      {best && base && <Stats min={170}>
        <Stat label={`${RULE[best.key][0]}, a year`} value={pc(best.cagr)} tone="lit" sub={`Buy and hold ${pc(base.cagr)}`} />
        <Stat label="Worst fall" value={pc(best.fall, 0)} sub={`Buy and hold ${pc(base.fall, 0)}`} />
        <Stat label="Protection" value={P(100 - best.down)} sub="Of the average falling month spared" />
        <Stat label="Price of it" value={P(100 - best.up)} sub="Of the average rising month given up" />
        <Stat label="Won" value={P(best.win)} sub={`Of ${N(best.trades)} hedges. Most lose a little`} />
      </Stats>}
      <Section title="Ten ways to handle risk" sub={`${t.name}${t.end ? `, ${day(t.start)} to ${day(t.end)}` : ""}`} aside={<Segmented label="Period" options={e.tables.map((x) => [x.key, x.key === "live" ? "Live" : x.name.split(",")[0]])} value={per} onChange={setPer} />}
        note={<>{NOTES[view]} Every figure is calculated again each night from daily data. Decided at the close, traded at the next, with dividends, interest and costs of 0.03% to 0.04% a trade. Past results are simulated, not live performance.</>}>
        {t.rows ? <>
          <div style={{ marginBottom: 8 }}><Segmented ariaLabel="Figures" options={Object.entries(COLS).map(([k, [n]]) => [k, n])} value={view} onChange={setView} /></div>
          <Table names={["Strategy", ...cols.map((c) => c[0]), "What kind of evidence"]} left={["What kind of evidence"]}>
            {t.rows.map((r) => <tr key={r.key} className={`${r.key !== "hold" ? "pick" : ""}${r.key === pick ? " lit" : ""}`} onClick={() => r.key !== "hold" && setPick(r.key)}><th scope="row">{r.key === "hold" ? RULE[r.key][0] : <button type="button" aria-pressed={r.key === pick}>{RULE[r.key][0]}</button>}<span className="tl-kv-sub">{RULE[r.key][1]}</span></th>{cols.map((c, i) => <td key={i} className={`r ${c[2] ? c[2](r) : ""}`}>{c[1](r)}</td>)}<td className="dim">{RULE[r.key][2]}</td></tr>)}
          </Table>
        </> : <Empty title="No live record yet">The rules were fixed on {day(e.frozen)}. {t.days} trading {t.days === 1 ? "day has" : "days have"} passed since. The first figures appear here after 21.</Empty>}
      </Section>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.5fr) minmax(0, 1fr)" }}>
        <Section title="Growth of 100" sub={`${RULE[pick][0]} against buy and hold`} note="One point a week. The table uses daily values, so its worst falls are slightly deeper.">
          <div style={{ marginBottom: 10 }}><Segmented ariaLabel="Strategy" options={names.map((k) => [k, RULE[k][0]])} value={pick} onChange={setPick} /></div>
          <TimeChart dates={line.dates} height={430} label={`${RULE[pick][0]} against buy and hold`} keyItems={[{ name: RULE[pick][0], tone: "light" }, { name: "Buy and hold", tone: "g2" }]}
            panels={[{ title: "Value, log scale", share: 1.6, scale: "log", domain: [Math.min(...all) * 0.96, Math.max(...all) * 1.04], format: (v) => num(v), lines: [{ values: line.B, tone: "g2", end: "" }, { values: line.A, tone: "light", fish: true, end: "" }] },
              { title: "Below the last peak, percent", share: 1, domain: [Math.min(...line.fa, ...line.fb) - 2, 0], format: (v) => `${num(v)}%`, lines: [{ values: line.fb, tone: "g2" }, { values: line.fa, tone: "light" }] }]}
            tip={(i) => ({ head: day(line.dates[i]), rows: [[RULE[pick][0], num(line.A[i]), true], ["Buy and hold", num(line.B[i])], ["Below its peak", pc(line.fa[i], 0), true], ["Index below its peak", pc(line.fb[i], 0)]] })} />
        </Section>
        <div className="tl-stack">
          <Section title="How far can I trust this?">
            <KV label="Seen while building" sub="The rules were written after looking at 1966 to 2026. These results flatter the rules and are not proof">All periods above</KV>
            <KV label="Walk-forward" sub="The risk score and the chances use a model refitted every January on earlier years only">Forecasts</KV>
            <KV label="Never seen before" sub="Rules fixed first, then tested on the US from 1928 to 1965 and on 15 countries. The direction was right in 14 of 15, but the main US test missed its limit (9% chance of luck, limit 5%)">Tests and limits</KV>
            <KV label="Live" sub={`Since ${day(e.frozen)}, with the rules unchanged`}>{live.days} {live.days === 1 ? "day" : "days"}</KV>
          </Section>
          <Section title="Do I have to trade every day?" sub="Command center rule, since 2011" note="Trade the stock part only when it is off by 10 points or more. The futures part always follows the signal.">
            <Table names={["Adjust when off by", "Trades a year", "A year", "Worst fall"]}>{e.rebalancing.map((r) => <tr key={r.band} className={r.band === 0.1 ? "lit" : undefined}><th scope="row">{r.band ? `${num(r.band * 100)} points` : "Any amount"}</th><td className="r">{num(r.changes)}</td><td className="r">{pc(r.cagr)}</td><td className="r">{pc(r.fall, 0)}</td></tr>)}</Table>
          </Section>
        </div>
      </div>
      <AfterSignal e={e} />
    </div>
  );
}

const AFTER = ["any", "vixy", "trend", "risk", "opportunity", "chance", "rally", "dynamic"];
function AfterSignal({ e }) {
  const [since, setSince] = useState("2011"), [kind, setKind] = useState("all"), rows = e.after.filter((r) => r.since === since), at = (k, h) => rows.find((r) => r.key === k && r.h === h), f = kind === "all" ? "hedge" : "hedgeNew", w = kind === "all" ? "win" : "winNew";
  const cell = (r, i) => <td key={i} className={`r ${r?.[f] == null ? "dim" : tone(r[f])}`} style={{ whiteSpace: "nowrap" }}>{r?.[f] == null ? "—" : <>{signed(r[f])} <span className="tl-quiet">{P(r[w])}</span></>}</td>;
  return (
    <Section title="Does the signal work over two weeks, or three months?" sub="Average result of a full hedge held for exactly that long, and how often it made money" aside={<span style={{ display: "flex", gap: 18, flexWrap: "wrap" }}><Segmented ariaLabel="Days" options={[["all", "All days with the signal on"], ["new", "First day only"]]} value={kind} onChange={setKind} /><Segmented ariaLabel="Years" options={[["2011", "Since 2011"], ["1981", "Since 1981"]]} value={since} onChange={setSince} /></span>}
      note="Measured on the S&P 500 for every rule, whatever it trades itself. The last column shows how often the fall that is watched (3% in two weeks, 5% in one month, 7% in two, 10% in three) followed. A signal can be right about the fall and still lose money, because the rebound comes within the same weeks. Days next to each other share their outcome, and the first-day figures rest on 19 to 140 cases.">
      <Table names={["Signal", ...[10, 21, 42, 63].map((h) => SPAN[h]), "Watched fall came, 1 month", kind === "all" ? "Days" : "Cases"]}>
        {AFTER.filter((k) => at(k, 21) && (kind === "all" || k !== "any")).map((k) => <tr key={k} className={k === "opportunity" ? "lit" : undefined}><th scope="row">{k === "any" ? "Any day" : RULE[k][0]}</th>{[10, 21, 42, 63].map((h) => cell(at(k, h), h))}<td className="r">{P(at(k, 21).fall)}</td><td className="r dim">{N(kind === "all" ? at(k, 21).days : at(k, 21).starts)}</td></tr>)}
      </Table>
    </Section>
  );
}

// ---------- one day in the past ----------
const VISITS = [["2000-03-24", "Internet peak"], ["2007-10-09", "Before the crisis"], ["2008-09-15", "Lehman"], ["2015-07-20", "July 2015"], ["2018-01-26", "January 2018"], ["2018-10-03", "October 2018"], ["2020-02-19", "Before Covid"], ["2020-03-23", "Covid low"], ["2022-01-03", "January 2022"], ["2025-02-19", "Before the tariffs"], ["2025-04-08", "Tariff low"]];
export function TimeMachine({ e, m, f }) {
  const [date, setDate] = useState("2018-10-03"), q = m.series, x = e.daily, last = q.dates[q.dates.length - 1], narrow = useNarrow();
  let i = q.dates.findIndex((k) => k >= date); if (i < 0) i = q.dates.length - 1;
  const on = q.dates[i], j = x.dates.indexOf(on), k = f ? f.series.dates.indexOf(on) : -1, s0 = q.spx[i], fut = j >= 0 ? x.futures[j] : null, cut = j >= 0 && x.cut[j] >= 0.05 ? x.cut[j] : 0, state = k >= 0 ? f.states[f.series.state[k]] : null;
  const what = fut == null ? "No reading on this day" : fut > 0 ? `Hedge ${share(fut)} with futures${cut ? ` and move ${share(cut)} of the stocks into Treasuries` : ""}` : cut ? `Hold ${share(1 - cut)} of the usual stocks, no hedge` : "No hedge, stay fully invested";
  const after = [10, 21, 42, 63].map((h) => { const z = q.spx.slice(i + 1, i + h + 1); return z.length < h ? { h } : { h, r: z[h - 1] / s0 - 1, low: Math.min(0, Math.min(...z) / s0 - 1) }; });
  const a = Math.max(0, i - 126), b = Math.min(q.dates.length, i + 127), w = { dates: q.dates.slice(a, b), spx: q.spx.slice(a, b), H: q.H.slice(a, b), m21: q.m21.slice(a, b) }, A = x.dates.indexOf(w.dates[0]), hedge = A >= 0 ? w.dates.map((_, n) => x.futures[A + n]) : [], bands = [];
  hedge.forEach((v, n) => { if (!(v > 0)) return; const l = bands[bands.length - 1]; if (l && l.to === n - 1) l.to = n; else bands.push({ from: n, to: n }); });
  return (
    <div className="tl-stack tl-first">
      <Section title="Go back to any day" sub="What the model says about that close, and what came next" note={<>Rebuilt with today&apos;s rules. The risk score and the chances of each year come from a model that had seen only earlier years, but the rules themselves were made with these years in view. Nobody received this advice at the time.</>}>
        <div className="tl-bar" style={{ paddingTop: 0 }}>
          <label className="mr-field">Day<input className="tl-input" type="date" min={q.dates[0]} max={last} value={date} onChange={(v) => v.target.value && setDate(v.target.value)} style={{ width: 156, colorScheme: "dark" }} /></label>
          <Segmented ariaLabel="Known days" options={VISITS} value={date} onChange={setDate} />
        </div>
        <div className="tl-cols" style={{ "--cols": "minmax(0, 1.4fr) minmax(0, 1fr)" }}>
          <TimeChart dates={w.dates} height={narrow ? 340 : 420} label={`S&P 500 around ${day(on)}`} events={[{ i: i - a, label: day(on) }]} keyItems={[{ name: "Hedge opportunity", tone: "light" }, { name: "Market risk, 1 month", tone: "g1" }, { name: "Futures hedge on", shape: "band" }]}
            panels={[{ title: "S&P 500", share: 1.5, scale: "log", domain: [Math.min(...w.spx) * 0.98, Math.max(...w.spx) * 1.02], format: (v) => num(v), bands, lines: [{ values: w.spx, tone: "soft" }] }, { title: "Scores, 0 to 100", share: 1, domain: [0, 100], ticks: [0, 50, 100], lines: [{ values: w.m21, tone: "g2" }, { values: w.H, tone: "light" }] }]}
            tip={(n) => ({ head: day(w.dates[n]), rows: [["S&P 500", num(w.spx[n], 1)], ["Hedge opportunity", num(w.H[n]), w.H[n] >= 50], ["Market risk", num(w.m21[n])], ["Futures hedge", hedge[n] ? share(hedge[n]) : "None", hedge[n] > 0]] })} />
          <div>
            <div className="mr-do" style={{ padding: "14px 18px", marginBottom: 10 }}><div className="mr-ask">Close of {day(on)}</div><h2 style={{ fontSize: 21 }}>{what}</h2></div>
            {state && <KV label="State of the market">{STATE[state][0]}</KV>}
            <KV label="Market Risk Score, 1, 2 and 3 months">{num(q.m21[i])}, {num(q.m42[i])}, {num(q.m63[i])}</KV>
            <KV label="Hedge Opportunity Score">{num(q.H[i])}</KV>
            {k >= 0 && <KV label="Chance of a 5% fall within one month" sub={`Usual at the time ${chance(f.series.base[k])}`}>{chance(f.series.p5[k])}</KV>}
            <h3 className="tl-h3" style={{ margin: "14px 0 0" }}>What happened next</h3>
            <Table tight names={["Within", "Index at the end", "Lowest close"]}>{after.map((r) => <tr key={r.h}><th scope="row">{SPAN[r.h]}</th><td className={`r ${tone(r.r)}`}>{pct(r.r)}</td><td className="r">{r.low == null ? "Not over" : pct(r.low)}</td></tr>)}</Table>
          </div>
        </div>
      </Section>
      <Periods e={e} />
    </div>
  );
}
const SHOWN = ["hold", "vixy", "trend", "risk", "opportunity", "chance", "one", "dynamic"];
function Periods({ e }) {
  const [kind, setKind] = useState("storm"), list = e.periods.filter((p) => p.kind === kind).slice().reverse();
  return (
    <Section title="Storms and good years" sub="Total return of each strategy" aside={<Segmented ariaLabel="Kind of period" options={[["storm", "Large falls"], ["sun", "Long rises"]]} value={kind} onChange={setKind} />} note={kind === "storm" ? "From the top to the bottom, dates known only afterwards. The Command center needs a Treasury fund and starts in 2003, the VIXY model in 2011. No strategy helped in every fall." : "The price of protection: how much of each long rise a strategy gave up."}>
      <Table names={["Period", "Dates", ...SHOWN.map((k) => RULE[k][0])]} left={["Dates"]}>
        {list.map((p) => <tr key={p.name}><th scope="row">{p.name}</th><td style={{ whiteSpace: "nowrap" }}>{month(p.start.slice(0, 7))} to {month(p.end.slice(0, 7))}</td>{SHOWN.map((k) => { const v = p.rows[k]; return <td key={k} className={`r ${k === "hold" ? "" : v == null ? "dim" : v > p.rows.hold + 0.05 ? "up" : "dim"}`}>{v == null ? "—" : signed(v, Math.abs(v) >= 100 ? 0 : 1)}</td>; })}</tr>)}
      </Table>
    </Section>
  );
}
