import { useMemo, useState } from "react";
import { TF_LIST, sliceByTf } from "../logic.js";
import { num, pc, share, signed, Table, tone, useNarrow } from "../HedgeView.jsx";
import { day, month } from "../taillight/tokens.js";
import { KV, Range, Section, Segmented, Signal, Stat, Stats } from "../taillight/ui.jsx";
import { TimeChart, stretches } from "../taillight/chart.jsx";
import { Term } from "./ui.jsx";

// ═══════════════════════════════════════════════════════════════
// SHORT THE RALLY 2.0: the hedge that the Command center follows since 27 December 2026. Version 1.0, without the rule for
// bounces in a falling market, is kept for comparison (compute_short_the_rally_json.py in market-dashboard).
// ═══════════════════════════════════════════════════════════════
const NAME = { index: "Buy and hold", one: "Version 1.0", two: "Version 2.0" };
const around = (...a) => { const v = a.flat().filter((x) => x > 0); return [Math.min(...v) * 0.96, Math.max(...v) * 1.04]; }; // room for a log scale
const fallTone = (a, b) => (a > b + 0.05 ? "up" : a < b - 0.05 ? "down" : "dim");

/** What version 2.0 says today, in one or two sentences. */
function say(n) {
  if (n.rally > 0) return n.two > n.one
    ? ["Hedge the bounce", `The S&P 500 is below its 200-day average, it has bounced, and pressure is high. Version 2.0 hedges ${share(n.two)} of the stocks, version 1.0 only ${share(n.one)}.`]
    : ["The rally hedge is on, the size stays the same", `Version 1.0 already hedges ${share(n.one)}, so the rally hedge adds nothing today.`];
  const why = !n.below ? `The S&P 500 is ${pc(n.gap)} above its 200-day average, and the rally hedge only works below it.` : n.pressure < 65 ? "The S&P 500 is below its 200-day average, but pressure is not high enough." : "The conditions have not held on two closes yet.";
  return ["Both versions agree", `${n.two > 0 ? `Both hedge ${share(n.two)} of the stocks.` : "Neither of them hedges."} ${why}`];
}

function History({ s }) {
  const [tf, setTf] = useState("5Y"), narrow = useNarrow();
  const c = useMemo(() => { const k = ["spx", "average", "rates", "defensive", "one", "two", "rally"], { dates, arrays } = sliceByTf(s.dates, k.map((x) => s[x]), tf); return { dates, ...Object.fromEntries(k.map((x, i) => [x, arrays[i]])) }; }, [s, tf]);
  const [lo, hi] = around(c.spx, c.average), bands = stretches(c.rally, (v) => v > 0).map(([from, to]) => ({ from, to })), pressed = (i) => Math.max(c.rates[i], c.defensive[i]);
  return (
    <Section title="When does the rally hedge switch on?" sub="Shaded where it is on" aside={<Range options={TF_LIST.filter((t) => !["1M", "3M", "15Y"].includes(t))} value={tf} onChange={setTf} />}
      note="Pressure runs from 0 to 100. It compares the latest moves with those of the last five years. The rally hedge needs one of the two lines at 65 or more on two closes.">
      <TimeChart dates={c.dates} height={narrow ? 520 : 600} bands={bands} label="S&P 500, pressure and the size of the hedge"
        keyItems={[{ name: "Rates pressure", tone: "light" }, { name: "Defensive pressure", tone: "g1" }, { name: "Rally hedge on", shape: "band" }]}
        panels={[
          { title: "S&P 500 and its 200-day average, log scale", share: 1.5, scale: "log", domain: [lo, hi], format: (v) => num(v), lines: [{ values: c.average, tone: "g2" }, { values: c.spx, tone: "text", end: "" }] },
          { title: "Pressure, 0 to 100", share: 1, domain: [0, 100], ticks: [0, 50, 100], rules: [{ y: 65, label: "65" }], lines: [{ values: c.defensive, tone: "g1" }, { values: c.rates, tone: "light" }] },
          { title: "Hedge: 2.0 lit, 1.0 grey", share: 0.8, domain: [0, 100], ticks: [0, 50, 100], format: (v) => `${num(v)}%`, lines: [{ values: c.two.map((v) => v * 100), tone: "light", step: true, area: true }, { values: c.one.map((v) => v * 100), tone: "g2", step: true }] },
        ]}
        tip={(i) => ({ head: day(c.dates[i]), rows: [["S&P 500", num(c.spx[i])], ["Rates pressure", num(c.rates[i]), c.rates[i] === pressed(i)], ["Defensive pressure", num(c.defensive[i]), c.defensive[i] === pressed(i)], ["Hedge, version 1.0", share(c.one[i])], ["Hedge, version 2.0", share(c.two[i]), c.two[i] > c.one[i]]] })} />
    </Section>
  );
}

export function RallyToday({ d }) {
  const n = d.now, [head, why] = say(n), move = (v) => `${v > 0 ? "+" : ""}${num(v)} bp`;
  return (
    <div className="tl-stack tl-first">
      <div className="mr-do" style={{ marginBottom: 4 }}>
        <div className="mr-ask">What does version 2.0 say?</div>
        <h2 style={{ color: "var(--tl-light)" }}>{head}</h2>
        <p>{why}</p>
        {n.double && <p><b>Double pressure.</b> Yields are rising fast and defensive sectors lead, close to the high. On such days since 1968 the next month lost 1.8% on average, and a fall of 5% followed in 36% of cases instead of 16%. This is a warning, not a rule.</p>}
        <p className="tl-sub">The Command center follows version 2.0. Version 1.0 is the same hedge without the rally rule and is kept for comparison.</p>
      </div>
      <Stats min={160}>
        <Stat label="Hedge, version 2.0" value={share(n.two)} tone="lit" sub={`Version 1.0 ${share(n.one)}`} />
        <Stat label="Rates pressure" value={num(n.rates)} sub={`${num(n.week.rates)} a week ago`} />
        <Stat label="Defensive pressure" value={num(n.defensive)} sub={`${num(n.week.defensive)} a week ago`} />
        <Stat label="Against the 200-day average" value={signed(n.gap)} sub={`Average ${num(n.average)}`} />
        <Stat label="RSI, 14 days" value={num(n.rsi)} sub="Bounce above 40" />
      </Stats>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.6fr) minmax(0, 1fr)" }}>
        <History s={d.series} />
        <div className="tl-stack">
          <Section title={n.rally > 0 ? "What closes the rally hedge?" : "What opens the rally hedge?"} sub={n.rally > 0 ? "One is enough" : "All three on two closes"}>
            {n.steps.map((s) => <KV key={s.text} label={s.text}><Signal kind={s.met ? "on" : "ring"}>{s.met ? "Yes" : "No"}</Signal></KV>)}
          </Section>
          <Section title="Rates pressure" sub="How fast do yields rise?" note="Mean rank of the change over 2 weeks, 1, 3 and 6 months. The height of the yield does not count: in the study it carried no information.">
            <Table tight names={["Yield", "Pressure", "1 month", "6 months"]}>{n.parts.map((p) => <tr key={p.name}><th scope="row">{p.name}</th><td className="r">{num(p.value)}</td><td className="r">{move(p.month)}</td><td className="r">{move(p.half)}</td></tr>)}</Table>
          </Section>
          <Section title="Defensive pressure" sub="Where does the money hide?" note="Return of utilities, staples and health care minus the return of five cyclical sectors. Above zero, investors prefer safety.">
            <Table tight names={["Over", "Defensive minus cyclical"]}>{n.sectors.map((s) => <tr key={s.days}><th scope="row">{s.days} sessions</th><td className={`r ${s.gap > 0 ? "" : "dim"}`}>{signed(s.gap)}</td></tr>)}</Table>
          </Section>
        </div>
      </div>
    </div>
  );
}

export function RallyRecord({ d }) {
  const [per, setPer] = useState("all"), [all, setAll] = useState(false), t = d.tables.find((x) => x.key === per), two = t.rows.find((r) => r.key === "two"), one = t.rows.find((r) => r.key === "one"), c = d.curve;
  const from = Math.max(0, c.dates.findIndex((x) => x >= t.start)), end = t.end ? c.dates.findIndex((x) => x > t.end) : c.dates.length, cut = (v) => { const z = v.slice(from, end); return z.map((x) => (x / z[0]) * 100); };
  const line = useMemo(() => ({ dates: c.dates.slice(from, end), index: cut(c.index), one: cut(c.one), two: cut(c.two) }), [d, per]);
  const [lo, hi] = around(line.index, line.one, line.two), trades = [...d.rallies].reverse(), shown = all ? trades : trades.slice(0, 12), won = d.rallies.filter((r) => r.result > 0).length;
  return (
    <div className="tl-stack tl-first">
      <Section title="Is version 2.0 better?" sub={`${t.name}, to ${day(t.end || d.asOf)}`} aside={<Segmented ariaLabel="Period" options={d.tables.map((x) => [x.key, x.name])} value={per} onChange={setPer} />}
        note={<>Everything with futures. The Command center uses Treasuries for a part, its results are in the tab Evidence. Decided at the close, traded at the next, with dividends, interest and 0.03% a trade. Upside and downside kept compare the average rising and falling month with the S&amp;P 500. Simulated: the rule was fixed on {day(d.frozen)} with these years in view.</>}>
        <Table names={["Strategy", "A year", "Worst fall", <Term key="s">Sharpe</Term>, <Term key="o">Sortino</Term>, <Term key="c">Calmar</Term>, "Upside kept", "Downside kept", "Average hedge", "Hedge result a year"]}>
          {t.rows.map((r) => <tr key={r.key} className={r.key === "two" ? "lit" : undefined}><th scope="row">{NAME[r.key]}</th><td className="r">{pc(r.cagr)}</td><td className="r">{pc(r.fall, 0)}</td><td className="r">{num(r.sharpe, 2)}</td><td className="r">{num(r.sortino, 2)}</td><td className="r">{num(r.calmar, 2)}</td><td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td><td className="r">{r.key === "index" ? "—" : pc(r.size, 0)}</td><td className={`r ${r.cost == null ? "dim" : tone(r.cost)}`}>{r.cost == null ? "—" : signed(r.cost)}</td></tr>)}
        </Table>
        <p className="tl-body" style={{ marginTop: 12 }}>{two.sharpe > one.sharpe ? `Version 2.0 earned ${signed(two.cagr - one.cagr)} a year more than version 1.0, and its worst fall was ${num(Math.abs(two.fall))}% instead of ${num(Math.abs(one.fall))}%.` : "Version 2.0 was no better than version 1.0 in this period."}{per === "recent" ? " That is a small gain. Long falls, where the rule helps most, have been rare since 2012." : ""}</p>
      </Section>
      <Section title="Growth of 100" sub="Log scale, one point a week">
        <TimeChart dates={line.dates} height={360} label="Growth of 100" keyItems={[{ name: NAME.two, tone: "light" }, { name: NAME.one, tone: "g1" }, { name: NAME.index, tone: "g3" }]}
          panels={[{ share: 1, scale: "log", domain: [lo, hi], format: (v) => num(v), lines: [{ values: line.index, tone: "g3", end: "" }, { values: line.one, tone: "g1", end: "" }, { values: line.two, tone: "light", fish: true, end: "" }] }]}
          tip={(i) => ({ head: day(line.dates[i]), rows: [[NAME.two, num(line.two[i]), true], [NAME.one, num(line.one[i])], [NAME.index, num(line.index[i])]] })} />
      </Section>
      <Section title="What happened in every large fall?" sub="All falls of 10% or more since 1968, from the peak to the low" note="Average hedge is the mean size of the hedge between the peak and the low. The rule cannot help at the top itself, because it needs a price below the 200-day average. That is why fast crashes such as 2020 look the same in both versions.">
        <Table names={["Peak", "Low", "Sessions", "Index", "With 1.0", "With 2.0", "Hedge 1.0", "Hedge 2.0"]} left={["Low"]}>
          {d.falls.map((f) => <tr key={f.peak}><th scope="row">{month(f.peak)}</th><td>{month(f.low)}</td><td className="r">{num(f.days)}</td><td className="r">{pc(f.index)}</td><td className="r">{pc(f.one)}</td><td className={`r ${fallTone(f.two, f.one)}`}>{pc(f.two)}</td><td className="r dim">{pc(f.hedgeOne, 0)}</td><td className="r dim">{pc(f.hedgeTwo, 0)}</td></tr>)}
        </Table>
      </Section>
      <Section title="Every rally hedge" sub={`${d.rallies.length} since 1968, ${won} made money`} aside={<button type="button" className="tl-btn" onClick={() => setAll(!all)}>{all ? "Show the last 12" : "Show all"}</button>} note="Result is what the rally hedge earned on its own, for 50% of the stocks. Most of them lose a little. The gain comes from a few long falls.">
        <Table names={["Opened", "Closed", "Sessions", "Reason", "Index", "Result"]} left={["Closed", "Reason"]}>
          {shown.map((r) => <tr key={r.start}><th scope="row">{day(r.start)}</th><td>{r.end ? day(r.end) : "Still on"}</td><td className="r">{num(r.days)}</td><td>{r.why === "Rates" ? "Rates" : "Defensive sectors"}</td><td className="r">{r.move == null ? "—" : signed(r.move)}</td><td className={`r ${tone(r.result)}`}>{r.result == null ? "—" : signed(r.result)}</td></tr>)}
        </Table>
      </Section>
    </div>
  );
}

const MARK = { yes: ["on", "Passed"], partly: ["armed", "Partly"], no: ["ring", "Failed"] };
export function RallyStudy({ d }) {
  const s = d.study;
  return (
    <div className="tl-stack tl-first">
      <Section title="What does each idea add?" sub="1968 to 2026, each one added to version 1.0 as the condition of the rally hedge" note={`Fixed results of the study of ${day(s.date)}. Before and since show the Sharpe ratio, the return per unit of risk, before 2012 and since. The last row was chosen after seeing the result, so its figures would not repeat.`}>
        <Table names={["Version", "A year", "Worst fall", "Sharpe", "Before 2012", "Since 2012", "Upside kept", "Downside kept", "Average hedge"]}>
          {s.ablation.map((r) => <tr key={r.name} className={r.name.endsWith("2.0") ? "lit" : undefined}><th scope="row">{r.name}</th><td className="r">{pc(r.cagr)}</td><td className="r">{pc(r.fall, 0)}</td>{[r.sharpe, r.before, r.since].map((v, i) => <td key={i} className="r">{num(v, 2)}</td>)}<td className="r">{pc(r.up, 0)}</td><td className="r">{pc(r.down, 0)}</td><td className="r">{pc(r.size, 0)}</td></tr>)}
        </Table>
      </Section>
      <div className="tl-pair">
        <Section title="Can I trust it?" sub="Six tests, written down before the first result">{s.tests.map((t) => <KV key={t.name} label={t.name} sub={t.text}><Signal kind={MARK[t.ok][0]}>{MARK[t.ok][1]}</Signal></KV>)}</Section>
        <Section title="What did not work?" sub="Tested and left out">{s.discarded.map((t) => <KV key={t.name} label={t.name} sub={t.text} />)}</Section>
      </div>
      <Section title="What followed in the next month and quarter?" sub="S&P 500, 1968 to 2026, trade at the next close" note="Near the high means within 5% of the highest close of the year. Pressure means 65 or more. Days next to each other share their outcome, so these figures are less certain than the number of days suggests.">
        <Table names={["Situation", "Days", "Next month", "Fell 3%", "Fell 5%", "Lowest point, average", "Next quarter", "Fell 10% in the quarter"]}>
          {s.chances.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td className="r dim">{num(r.days)}</td><td className={`r ${tone(r.month)}`}>{signed(r.month)}</td><td className="r">{pc(r.fall3, 0)}</td><td className="r">{pc(r.fall5, 0)}</td><td className="r">{pc(r.low)}</td><td className={`r ${tone(r.quarter)}`}>{signed(r.quarter)}</td><td className="r">{pc(r.fall10, 0)}</td></tr>)}
        </Table>
      </Section>
    </div>
  );
}
