import { useMemo, useState } from "react";
import { sliceByTf } from "../logic.js";
import { num, share, useNarrow } from "../HedgeView.jsx";
import { day, dayShort } from "../taillight/tokens.js";
import { Lamp, Range, Section } from "../taillight/ui.jsx";
import { TimeChart, stretches } from "../taillight/chart.jsx";
import { sessionsOld } from "../center/data.js";
import { Ready } from "../center/ui.jsx";
import { Meter, Steps } from "./visuals.jsx";

// ═══════════════════════════════════════════════════════════════
// TODAY (28 December 2026): the position, its history, and the rules that move it. Nothing is decided here: the action comes
// from market_risk_center.json, the levels below are those of market_risk_strategy.py and compute_short_the_rally_json.py.
// ═══════════════════════════════════════════════════════════════
const p = share;
/** One decimal, never rounded up: 69.8 must not read as 70 next to a rule that needs 70. */
const points = (v) => num(Math.floor(v * 10 + 1e-6) / 10, 1);
/** The action as an order. */
export function order(a) {
  const f = p(a.futures), left = p(a.stocks);
  const text = { OPEN: `Open a ${f} hedge`, RAISE: `Raise the hedge to ${f}`, KEEP: `Keep the ${f} hedge`, REDUCE: `Reduce the hedge to ${f}`, CLOSE: "Close the hedge", EXHAUSTED: "No new hedge", PREPARE: "No hedge yet. One more close needed", LESS: `Cut stocks to ${left}, no hedge` }[a.code] || "No hedge";
  if (!(a.cut >= 0.05) || a.code === "LESS") return text;
  return a.futures > 0 ? `${text}, move ${p(a.cut)} into bonds` : `${text}, cut stocks to ${left}`;
}

function Exposure({ a }) {
  const parts = [[a.stocks, "Stocks", "s"], [a.futures, "Hedged", "h"], [a.cut, "In bonds", "c"]].filter(([v]) => v >= 0.005);
  return <div className="sm-split" role="img" aria-label={parts.map(([v, n]) => `${n} ${p(v)}`).join(", ")}>{parts.map(([v, n, c]) => <span key={n} className={c} style={{ flexGrow: v }}><b>{p(v)}</b>{v >= 0.12 && n}</span>)}</div>;
}

/** What the next close can change, when the first of two closes is in. */
export function nextClose(r) {
  if (r.H >= 70 && r.tier < 1) return `Hedge score ${points(r.H)}: first close at 70 or more. A second one in a row ${r.tactical > 0 ? "raises the hedge to 100%" : "opens a 100% hedge"}.`;
  if (r.H >= 50 && r.tactical === 0) return `Hedge score ${points(r.H)}: first close at 50 or more. A second one in a row opens a 50% hedge.`;
  if (r.rallyReady && r.tactical === 0) return "Rally hedge: first close with all conditions met. A second one in a row opens a 50% hedge.";
  return null;
}

/** The hedge rules and the volatility rule, each as today's reading against its level. */
function Rules({ d, m }) {
  const r = d.readings, a = d.action, corr = m?.now.corr, below = r.b200 < 0, push = Math.max(r.rates, r.defensive) * 100, tier = r.tier > 0, alert = r.alert > 0, rally = r.rally > 0, brake = r.brake >= 0.05 ? r.brake : 0;
  const close = [
    tier && <Meter key="w" name="Breadth weakness" value={r.W * 100} text={num(r.W * 100)} marks={[{ at: 50, label: "closes below 50" }]} />,
    <Meter key="r" name="RSI, 14 days" value={r.rsi} text={num(r.rsi)} marks={[{ at: 30, label: "closes below 30" }]} />,
    tier && <Meter key="t" name="Sessions, score hedge" value={r.heldTier} max={70} text={`${r.heldTier} of 63`} marks={[{ at: 63, label: "closes at 63" }]} />,
    alert && <Meter key="a" name="Sessions, correlation alert" value={r.heldAlert} max={23} text={`${r.heldAlert} of 21`} marks={[{ at: 21, label: "closes at 21" }]} />,
    rally && <Meter key="p" name="Pressure, rally hedge" value={push} text={num(push)} marks={[{ at: 50, label: "closes below 50" }]} sub="Also closes when the S&P 500 is back above its 200-day average" />,
  ].filter(Boolean);
  return (
    <>
      <Section title="Opens a hedge" sub="Any one of three">
        <Meter name="Hedge score" lit={tier} value={r.H} text={`${points(r.H)} points`} marks={[{ at: 50, label: "50" }, { at: 70, label: "70" }]}>
          <Steps rows={[{ name: "50% hedge", need: "two closes at 50 or more", done: r.tier >= 0.5 ? 2 : r.H >= 50 ? 1 : 0, now: r.tier === 0.5 }, { name: "100% hedge", need: "two closes at 70 or more", done: r.tier >= 1 ? 2 : r.H >= 70 ? 1 : 0, now: r.tier >= 1 }]} />
        </Meter>
        <Meter name="Rally hedge" lit={rally} value={push} text={`${points(push)} points`} marks={[{ at: 65, label: "65" }]} sub={`Pressure from yields and sectors. S&P 500 ${num(Math.abs(r.b200) * 100, 1)}% ${below ? "below" : "above"} its 200-day average, must be below`}>
          <Steps rows={[{ name: "50% hedge", need: "two closes at 65 or more", done: rally ? 2 : r.rallyReady ? 1 : 0, now: rally }]} />
        </Meter>
        <Meter name="Correlation alert" lit={alert} text={alert ? "On" : "Off"} sub={corr ? `S&P 500 with VIX ${num(corr.vix, 2)}, VVIX ${num(corr.vvix, 2)}, gold ${num(corr.gold, 2)}. One close opens a 50% hedge` : "One close opens a 50% hedge"} />
      </Section>
      {a.futures > 0 && <Section title="Closes it" sub="Any one of these. Until then it is not reduced">{close}</Section>}
      <Section title="Volatility rule" sub="Lowers stock exposure">
        <Meter name="S&P 500 volatility, 1 month" value={r.rv21} max={60} text={`${num(r.rv21)}%`} marks={[{ at: 15, label: "cuts above 15%" }]} />
        <div className="sm-larger">
          <Meter name="Hedge" lit={a.futures > 0 && a.futures >= brake} value={a.futures * 100} text={p(a.futures)} />
          <Meter name="Volatility rule" lit={brake > a.futures} value={brake * 100} text={p(brake)} />
        </div>
        <p className="sm-line">{a.futures > 0 || brake > 0 ? <>The larger of the two sets the protection: <b>{p(a.total)}</b>.</> : "Neither is active."}</p>
      </Section>
    </>
  );
}

const TF = ["6M", "1Y", "2Y", "5Y", "10Y", "ALL"];
function History({ m }) {
  const [tf, setTf] = useState("2Y"), narrow = useNarrow();
  const c = useMemo(() => {
    const s = m.series, f = s.dates.map((_, i) => Math.max(s.tier[i], s.alert[i], s.rally?.[i] || 0) * 100), t = f.map((v, i) => Math.max(v, s.brake[i] >= 0.05 ? s.brake[i] * 100 : 0));
    const { dates, arrays: [spx, H, hedge, total] } = sliceByTf(s.dates, [s.spx, s.H, f, t], tf); return { dates, spx, H, hedge, total };
  }, [m, tf]);
  const ok = c.spx.filter(Number.isFinite), bands = stretches(c.hedge, (v) => v > 0).map(([from, to]) => ({ from, to }));
  return (
    <Section title="S&P 500 and the hedge" aside={<Range label="" options={TF} value={tf} onChange={setTf} />}>
      <TimeChart dates={c.dates} height={narrow ? 470 : 780} label="S&P 500, hedge score and protection" bands={bands} keyItems={[{ name: "Hedged with futures", shape: "bar", tone: "light" }, { name: "Volatility rule", shape: "bar", tone: "g3" }]}
        panels={[
          { title: "S&P 500", share: 1.7, scale: "log", domain: [Math.min(...ok) * 0.98, Math.max(...ok) * 1.02], format: (v) => num(v), lines: [{ values: c.spx, tone: "text", end: "" }] },
          { title: "Hedge score, points", share: 0.8, domain: [0, 100], ticks: [0, 50, 70, 100], lines: [{ values: c.H, tone: "light", end: "" }] },
          { title: "Protection, share of stocks", share: 0.8, domain: [0, 100], ticks: [0, 50, 100], format: (v) => `${num(v)}%`, lines: [{ values: c.total, tone: "g3", step: true, area: 0.55 }, { values: c.hedge, tone: "light", step: true, area: 0.3, width: 1.6 }] },
        ]}
        tip={(i) => ({ head: day(c.dates[i]), rows: [["S&P 500", num(c.spx[i])], ["Hedge score", num(c.H[i])], ["Hedged with futures", `${num(c.hedge[i])}%`, c.hedge[i] > 0], ["Volatility rule adds", `${num(c.total[i] - c.hedge[i])}%`]] })} />
    </Section>
  );
}

export default function Today({ d, model }) {
  const a = d.action, r = d.readings, next = nextClose(r), old = sessionsOld(d.asOf), start = model.data?.hedges?.findLast((h) => !h.end)?.start;
  const why = [r.tier > 0 && "hedge score", r.alert > 0 && "correlation alert", r.rally > 0 && "rally hedge"].filter(Boolean).join(" and ") || (a.cut > 0 ? "volatility rule" : "");
  return (
    <>
      {old > 2 && <p className="mr-old"><Lamp kind="ring" style={{ alignSelf: "center" }} /><span><b className="tl-text">These readings are {old} trading days old.</b> Do not act on them.</span></p>}
      <div className="sm-answer">
        <div><h2>{order(a)}</h2><p>{[`Close of ${dayShort(d.asOf)}`, why && `Set by the ${why}`, a.futures > 0 && start && `Hedged since ${dayShort(start)}`].filter(Boolean).join(" · ")}</p>{next && old <= 2 && <p className="sm-next">{next}</p>}</div>
        <Exposure a={a} />
      </div>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.75fr) minmax(0, 1fr)", marginTop: 22 }}>
        <Ready of={model} need={(m) => m.series} waiting="Reading the history" dated>{(m) => <History m={m} />}</Ready>
        <div className="tl-stack sm-rules"><Rules d={d} m={model.data} /></div>
      </div>
    </>
  );
}
