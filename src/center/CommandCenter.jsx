import { useMemo, useState } from "react";
import { Table, num, pc, pct, share, tone, useNarrow } from "../HedgeView.jsx";
import { ScoreChart } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { KV, Lamp, Section, Segmented, Signal, Stat, Stats } from "../taillight/ui.jsx";
import { scenario, sizeOf, step } from "./calc.js";
import { sessionsOld } from "./data.js";
import { Ready, Term, Track } from "./ui.jsx";

// ═══════════════════════════════════════════════════════════════
// COMMAND CENTER (27 December 2026): what to do now, and what would change it
// The action, its reasons and its triggers come from market_risk_center.json (market_risk_strategy.py). This file only shows them.
// ═══════════════════════════════════════════════════════════════
export const SPAN = { 10: "2 weeks", 21: "1 month", 42: "2 months", 63: "3 months" };
export const STATE = {
  Attractive: ["Near the high, weak underneath", "Protection has been close to free in this state"], Normal: ["Normal", "Protection has cost money in this state"], Elevated: ["Falls more likely than usual", "Stocks still paid well on average"],
  "Late stage": ["Large swings", "Options are expensive, holding less works better"], Rally: ["Bounce in a falling market", "The rally hedge is on"], Exhaustion: ["Selling is exhausted", "Too late for a new hedge"],
};
/** The name of a state. A hedge that is still on counts as this state even after the index has left its high. */
export const stateName = (state, dd) => state === "Attractive" && dd < -0.1 ? "Weak underneath, hedge still on" : STATE[state][0];
const usd = (v) => `$${num(v)}`;
export const chance = (v) => v == null ? "—" : `${num(v * 100, v < 0.0995 ? 1 : 0)}%`;
const points = (v) => `${v > 0 ? "+" : ""}${num(v * 100)}`;

/** The first order in words: what to trade for each $100,000 of stocks. */
function Order({ d }) {
  const a = d.action, mes = d.prices.list.find((x) => x.code === "MES"), parts = [];
  if (a.futures > 0) {
    const x = mes && sizeOf(mes, 100000, a.futures, d.prices.spxVol);
    parts.push(x ? <>For each $100,000 of stocks, be short <b>{x.n} Micro E-mini S&P 500 {x.n === 1 ? "contract" : "contracts"} (MES)</b>. That hedges {share(x.gross)}, because contracts come whole.</> : <>The price of the future did not arrive, so there is no number of contracts today. The size is <b>{share(a.futures)}</b> of your stocks.</>);
    parts.push(<> No futures account: hold <b>{usd(100000 * a.futures)}</b> less in stocks and keep it in Treasury bills.</>);
  }
  if (a.cut > 0) parts.push(<> For each $100,000 you usually hold in stocks, move <b>{usd(100000 * a.cut)}</b> into Treasury bills or a 7 to 10 year Treasury fund (IEF).</>);
  return parts.length ? <p>{parts.map((p, i) => <span key={i}>{p}</span>)}</p> : null;
}

function Now({ d }) {
  const a = d.action, l = d.late, e = d.evidence, act = a.total > 0;
  const list = (items) => items.map((i) => <KV key={i.name} label={i.name} sub={i.text}>{i.used ? "" : <span className="tl-quiet">Not in the model</span>}</KV>);
  const forNow = act ? e.protect : e.wait, against = act ? e.wait : e.protect;
  return (
    <>
      <div className="mr-do">
        <div className="mr-ask">What should I do now?</div>
        <h2 style={{ color: "var(--tl-light)" }}>{a.head}</h2>
        <p>{a.why}</p>
        <Order d={d} />
        {l && <p><b>Not hedged yet?</b> The model opened this hedge {l.sessions} sessions ago, on {day(l.start)}. {l.cases} past hedges lasted this long. From here they added {pct(l.mean)} on average and {share(l.win)} of them made money{l.mean > 0 ? ", so joining late has been cheap insurance rather than a source of profit." : ", so joining late has cost money on average."}</p>}
      </div>
      <div className="tl-pair" style={{ marginTop: 26 }}>
        <Section title="What supports this">{forNow.length ? list(forNow) : <p className="tl-body">Nothing stands out.</p>}</Section>
        <Section title="What speaks against it">{against.length ? list(against) : <p className="tl-body">Nothing stands out.</p>}</Section>
      </div>
    </>
  );
}

const HEAD = { RAISE: "Raise protection when", OPEN: "Open protection when", CLOSE: "Close protection when", CUT: "Volatility rule: lower stock exposure when" };
function Triggers({ d }) {
  const t = d.triggers, on = d.action.futures > 0, order = on ? ["RAISE", "CLOSE", "CUT", "OPEN"] : ["OPEN", "CUT", "CLOSE", "RAISE"];
  return (
    <Section title="What changes the plan" sub="Today's reading on the right" note={<>Check once a day after the close. {on ? "Keep the hedge as long as no condition for closing is met. " : ""}The rules decide at the close and trade at the next one.</>}>
      {order.filter((k) => t.some((i) => i.kind === k)).map((k) => (
        <div key={k} style={{ marginBottom: 10 }}>
          <h3 className="tl-h3" style={{ margin: "8px 0 0" }}>{HEAD[k]}</h3>
          {t.filter((i) => i.kind === k).map((i) => <KV key={i.rule} label={i.rule} sub={i.note ? `${i.then}. ${i.note}` : i.then}><Signal kind={i.met ? "on" : /one close/.test(i.now) ? "armed" : "off"}>{i.now}</Signal></KV>)}
        </div>))}
    </Section>
  );
}

const INNER = [["same", "Stay as they are"], ["better", "Recover"], ["worse", "Weaken"]], AT = { better: 0, same: 2, worse: 4 };
function Next({ d }) {
  const [inner, setInner] = useState("same"), s = d.scenarios, a = s.axes, zero = a.credit.indexOf(0);
  const rows = a.spx.map((x, i) => ({ x, r: scenario(s, i, s.usual[i], AT[inner], zero), vix: a.vix[s.usual[i]] })).reverse();
  return (
    <Section title="What should I do next?" sub="If the S&P 500 makes this move over the next two weeks" aside={<Segmented label="Market internals" options={INNER} value={inner} onChange={setInner} />}
      note={<>Calculated by the model for ten more sessions, with the change in the VIX that usually came with such a move. <b>It says how the model would react, not what will happen.</b> Yields and sector pressure stay as they are today. The correlation alert cannot be simulated and could open a hedge on its own. More combinations are in the tab Scenarios.</>}>
      <Table names={["S&P 500", "Do this", "Hedge opportunity", "Market risk, 1 month", "5% fall in the next month", "State of the market"]} left={["Do this", "State of the market"]}>
        {rows.map(({ x, r }) => { const m = step(r, d.action); return <tr key={x} className={m.move === "same" ? undefined : "lit"}><th scope="row" style={{ whiteSpace: "nowrap" }}>{x === 0 ? "Unchanged" : `${x > 0 ? "Up" : "Down"} ${num(Math.abs(x) * 100)}%`}</th><td style={{ minWidth: 170 }}>{m.text}{r.futures === 0 && d.action.futures > 0 && r.rsi < 30 ? ", look at Buy the dip" : ""}</td><td className="r">{num(r.H)}</td><td className="r">{num(r.m21)}</td><td className="r">{chance(r.p21)}</td><td style={{ whiteSpace: "nowrap" }}>{stateName(r.state, r.dd)}</td></tr>; })}
      </Table>
    </Section>
  );
}

function Horizons({ d }) {
  return (
    <Section title="How much can go wrong?" sub="S&P 500" note={<>The score ranks today among all days since 1980. A chance is for a close at least this far below today&apos;s, at any time in the period. Since 2012 the forecasts beat the plain historical frequency for two weeks and one month. For two and three months, trust the usual figure as much as the forecast.</>}>
      <Table names={["Within", "Risk score", "Level", "Fall", "Chance", "Usual"]} left={["Risk score", "Level"]}>
        {d.horizons.map((h) => <tr key={h.h}><th scope="row" style={{ whiteSpace: "nowrap" }}>{SPAN[h.h]}</th><td><span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}><b className="tl-num" style={{ minWidth: 20 }}>{num(h.score)}</b><Track value={h.score} width={62} /></span></td><td>{h.regime}</td><td className="r">{num(h.fall * 100)}%</td><td className="r"><b>{chance(h.prob)}</b></td><td className="r dim">{chance(h.base)}</td></tr>)}
      </Table>
    </Section>
  );
}

export default function CommandCenter({ d, model, go }) {
  const narrow = useNarrow(1080), one = d.horizons.find((h) => h.h === 21), r = d.readings, a = d.action, old = sessionsOld(d.asOf), s = STATE[r.state];
  const right = <><Horizons d={d} /><Triggers d={d} /></>;
  const bar = useMemo(() => [["CHANCES", "All chances"], ["HEDGES", "Instruments and calculator"], ["EVIDENCE", "How it performed"], ["PLAYBOOK", "How to do it"]], []);
  return (
    <>
      <p className="mr-old"><Lamp kind={old > 2 ? "ring" : "on"} style={{ alignSelf: "center" }} /><span>{old > 2 ? <><b className="tl-text">These readings are {old} trading days old.</b> The nightly update may have failed. Do not act on them before it has run again. </> : null}Close of {day(d.asOf)}. Decide after the close, trade at the next one.</span></p>
      <div style={{ paddingTop: 14 }}><Stats min={168}>
        <Stat label={<Term>Market Risk Score</Term>} value={num(one.score)} size="big" sub={`${one.regime}, 1 month. A week ago ${num(one.scoreWeek)}`} />
        <Stat label={<Term>Hedge Opportunity Score</Term>} value={num(r.H)} size="big" sub={`Hedge from 50, full from 70. Yesterday ${num(r.Hbefore)}`} />
        <Stat label="5% fall within 1 month" value={chance(one.prob)} size="big" sub={`Usually ${chance(one.base)}. A week ago ${chance(one.week)}`} />
        <Stat label="Exposure to stocks" value={share(a.stocks)} size="big" sub={a.futures > 0 ? `After a hedge of ${share(a.futures)}` : a.cut > 0 ? `${share(a.cut)} in Treasuries` : "Fully invested"} />
        <Stat label="Market regime" value={s[0]} size="small" sub={`${d.stateDays} sessions. ${s[1]}`} />
      </Stats></div>
      <div className="tl-cols" style={{ "--cols": "minmax(0, 1.35fr) minmax(0, 1fr)", marginTop: 24 }}>
        <div><Now d={d} /></div>
        <div className="tl-stack">{right}</div>
      </div>
      <div style={{ marginTop: 30 }}><Next d={d} /></div>
      <div className="tl-bar" style={{ paddingTop: 18 }}>{bar.map(([k, t]) => <button key={k} type="button" className="tl-btn" onClick={() => go(k)}>{t}</button>)}</div>
      <div style={{ marginTop: narrow ? 8 : 14 }}><Ready of={model} need={(m) => m.series} waiting="Reading the history of the two scores">{(m) => <ScoreChart data={m} />}</Ready></div>
    </>
  );
}
export { points, usd, tone, pc };
