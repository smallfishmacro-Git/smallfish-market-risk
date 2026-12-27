import { useState } from "react";
import { num, share, Table } from "../HedgeView.jsx";
import { Note, Section, Segmented } from "../taillight/ui.jsx";
import { scenario, step } from "./calc.js";
import { SPAN, STATE, chance, stateName } from "./CommandCenter.jsx";

const PRESETS = [
  ["VIX up 20%", (a) => ({ spx: a.spx.indexOf(0), vix: a.vix.indexOf(0.2), internals: 2, credit: a.credit.indexOf(0) })],
  ["Index falls 3%", (a, u) => ({ spx: a.spx.indexOf(-0.03), vix: u[a.spx.indexOf(-0.03)], internals: 2, credit: a.credit.indexOf(0) })],
  ["Breadth gets much worse", (a) => ({ spx: a.spx.indexOf(0), vix: a.vix.indexOf(0), internals: 4, credit: a.credit.indexOf(0) })],
  ["Credit spreads widen", (a) => ({ spx: a.spx.indexOf(0), vix: a.vix.indexOf(0), internals: 2, credit: a.credit.indexOf(150) })],
  ["Everything turns bad", (a) => ({ spx: a.spx.indexOf(-0.05), vix: a.vix.indexOf(0.5), internals: 4, credit: a.credit.indexOf(150) })],
  ["The market recovers", (a) => ({ spx: a.spx.indexOf(0.05), vix: a.vix.indexOf(-0.2), internals: 0, credit: a.credit.indexOf(-50) })],
];
const move = (v) => (v === 0 ? "Unchanged" : `${v > 0 ? "+" : "−"}${num(Math.abs(v) * 100)}%`);
export default function Scenarios({ d }) {
  const s = d.scenarios, a = s.axes, start = PRESETS[1][1](a, s.usual), [at, setAt] = useState(start), set = (k) => (v) => setAt({ ...at, [k]: v });
  const r = scenario(s, at.spx, at.vix, at.internals, at.credit), n = d.readings, h = (x) => d.horizons.find((q) => q.h === x), m = step(r, d.action), seen = s.seen[at.spx][at.vix];
  const same = (p) => Object.keys(p).every((k) => p[k] === at[k]);
  const rows = [["Market Risk Score, 1 month", h(21).score, r.m21, num], ["Market Risk Score, 2 months", h(42).score, r.m42, num], ["Market Risk Score, 3 months", h(63).score, r.m63, num], ["Hedge Opportunity Score", n.H, r.H, num],
    ...[[10, "p10"], [21, "p21"], [42, "p42"], [63, "p63"]].map(([q, k]) => [`Chance of a ${num(h(q).fall * 100)}% fall within ${SPAN[q]}`, h(q).prob, r[k], chance]),
    ["Hedge with futures", d.action.futures, r.futures, share], ["Moved into Treasuries", d.action.cut, r.cut, share]];
  const change = (x, y, f) => { const v = f === num ? Math.round(y) - Math.round(x) : Math.round((y - x) * 100); return v === 0 ? "—" : `${v > 0 ? "+" : "−"}${Math.abs(v)}`; };
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1.1fr)" }}>
      <div className="tl-stack">
        <Section title="What if, over the next two weeks" note={<>The model adds {s.steps} sessions to the real history and calculates everything again. The daily swings of the index are set to fit the VIX you choose.</>}>
          <div className="tl-bar" style={{ paddingTop: 0 }}>{PRESETS.map(([t, f]) => { const p = f(a, s.usual); return <button key={t} type="button" className="tl-btn" aria-pressed={same(p)} style={same(p) ? { background: "var(--tl-raised)" } : undefined} onClick={() => setAt(p)}>{t}</button>; })}</div>
          <div className="mr-knobs">
            <Segmented label="S&P 500" options={a.spx.map((v, i) => [i, move(v)])} value={at.spx} onChange={set("spx")} />
            <Segmented label="VIX" options={a.vix.map((v, i) => [i, `${move(v)} (${num(n.vix * (1 + v))})`])} value={at.vix} onChange={set("vix")} />
            <Segmented label="Market internals" options={["Much better", "Better", "Unchanged", "Worse", "Much worse"].map((t, i) => [i, t])} value={at.internals} onChange={set("internals")} />
            <Segmented label="High-yield spread" options={a.credit.map((v, i) => [i, v === 0 ? "Unchanged" : `${v > 0 ? "+" : "−"}${Math.abs(v / 100).toFixed(1)} pt`])} value={at.credit} onChange={set("credit")} />
          </div>
        </Section>
        <Section title="Is this combination realistic?">
          <p className="tl-body">{seen === 0 ? <><b className="tl-text">It has not happened since 1990.</b> Read the result as a stress test only.</> : <>Since 1990, <b className="tl-text">{num(seen)} of {num(s.windows)}</b> two-week windows had an index move and a VIX move closest to these ({seen / s.windows < 0.005 ? "very rare" : seen / s.windows < 0.05 ? "uncommon" : "common"}). Windows overlap.</>}{at.vix !== s.usual[at.spx] && ` The usual VIX change with this index move is ${move(a.vix[s.usual[at.spx]]).toLowerCase()}.`}</p>
        </Section>
      </div>
      <Section title="What the model would do" sub="Today against the scenario">
        <div className="mr-do" style={{ marginBottom: 14, padding: "14px 18px" }}><h2 style={{ fontSize: 22, color: "var(--tl-light)" }}>{m.text}</h2><p>{stateName(r.state, r.dd)}. {STATE[r.state][1]}.{r.rsi < 30 ? ` The RSI would be ${num(r.rsi)}, so selling counts as exhausted.` : ""}{r.W < 0.5 && d.action.futures > 0 ? " Market internals would have recovered." : ""}</p></div>
        <Table names={["", "Today", "Then", "Change"]}>{rows.map(([t, x, y, f]) => <tr key={t}><th scope="row" style={{ whiteSpace: "normal" }}>{t}</th><td className="r dim">{f(x)}</td><td className="r"><b>{f(y)}</b></td><td className="r">{change(x, y, f)}</td></tr>)}</Table>
        <Note><b>Not a forecast.</b> The table shows how the formulas react. It does not say that the scenario is likely, and the model has no information about what comes next beyond the chances shown. Credit is only one of eight inputs of the internals, so it moves the result little. Internals shift every breadth reading by 15 or 30 points of its five-year ranking. Yields and defensive sectors stay as they are today, and the correlation alert is left out.</Note>
      </Section>
    </div>
  );
}
