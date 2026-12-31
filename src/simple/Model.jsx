import { useState } from "react";
import { num, pc, useNarrow } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Lamp, Section, Segmented, Signal } from "../taillight/ui.jsx";
import { TimeChart, extent } from "../taillight/chart.jsx";
import { change, dayAt, rowOf } from "./day.js";
import { Split, nextClose } from "./Today.jsx";
import { SizeLanes } from "./SizeLanes.jsx";
import { Meter, Steps } from "./visuals.jsx";

// ═══════════════════════════════════════════════════════════════
// MODEL: every moving part of the hedge on any day since 2000, and what sets the models of this site apart (31 December 2026)
// ═══════════════════════════════════════════════════════════════
const p = (v) => `${num(v * 100)}%`, one = (v) => num(v, 1), low = (v) => num(Math.floor(v * 10 + 1e-6) / 10, 1), two = (v) => (v == null ? "no data" : num(v, 2));
const SPANS = [["252", "1Y"], ["504", "2Y"], ["1260", "5Y"], ["9999", "All"]];
const JUMPS = [["2008-10-10", "2008"], ["2020-02-28", "Covid"], ["2022-06-16", "2022"], ["2025-04-08", "Tariffs"]];

/** One reading: its value on the day, its limit, and on a tap its history. ok: true, false, or undefined where it adds points instead of passing a limit. */
function Part({ name, text, need, ok, value, min = 0, max = 100, marks = [], series, view, unit = "", lit, children }) {
  const [open, setOpen] = useState(false), at = (v) => `${Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100))}%`;
  const values = open && series ? series.slice(view.from, view.to + 1) : null, known = values?.some((v) => v != null);
  return (
    <div className={`sm-part${open ? " open" : ""}${lit ? " lit" : ""}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="sm-part-head">{ok !== undefined && <Lamp kind={ok ? "on" : "ring"} />}<span>{name}</span><b>{text}</b></span>
        {value != null && <span className="sm-track" aria-hidden="true"><i style={{ width: at(value) }} />{marks.map((m) => <s key={m} style={{ left: at(m) }} />)}</span>}
        {need && <span className="sm-sub">{need}</span>}
      </button>
      {open && <div className="sm-part-more">
        {known ? <TimeChart dates={view.dates} height={150} label={`${name}, history`} events={view.at >= view.from && view.at <= view.to ? [{ i: view.at - view.from }] : []}
          panels={[{ domain: extent([values, marks], 0.06), count: 3, format: (v) => `${num(v, Math.abs(max - min) <= 3 ? 1 : 0)}${unit}`, rules: marks.map((m) => ({ y: m })), lines: [{ values, tone: "light" }] }]}
          tip={(i) => ({ head: day(view.dates[i]), rows: [[name, values[i] == null ? "no data" : `${num(values[i], Math.abs(max - min) <= 3 ? 2 : 1)}${unit}`, true]] })} /> : <p className="tl-sub">No data for this period.</p>}
        {children}
      </div>}
    </div>
  );
}
const Ends = ({ rows, on }) => !on ? <p className="sm-ends">Once open, closes at: {rows.map(([name, need, , , say]) => say || `${name} ${need}`).join(", or ")}.</p> : <div className="sm-ends"><h4>Closes when one is reached</h4>{rows.map(([name, need, now, hit]) => <div key={name}><span>{name}</span><span>{need}</span><b className={hit ? "tl-lit" : undefined}>{now}</b></div>)}</div>;
function Card({ no, title, size, on, line, children }) {
  return <section className={`sm-card${on ? " on" : ""}`}><header><h3><i>{no}</i>{title}</h3><b>{on ? p(size) : "Off"}</b></header><p className="sm-sub">{line}</p>{children}</section>;
}

function Cards({ d, r, view }) {
  const v = { view }, group = (g, title, mean) => <><h4 className="sm-group">{title}<b>{mean == null ? "no data" : num(mean)}</b></h4>{Object.entries(g).map(([k, s]) => <Part key={k} {...v} name={k} text={s[r.i] == null ? "no data" : num(s[r.i])} value={s[r.i]} series={s} />)}</>;
  return (
    <div className="sm-cards">
      <Card no="1" title="Hedge score" size={r.tier} on={r.tier > 0} line="Near the high while few stocks take part">
        <Part {...v} name="Below the 1-year high" text={`${one(-r.dd)}%`} need={`${p(r.near)} of the points. All within 3%, none beyond 10%`} value={-r.dd} max={15} marks={[3, 10]} series={d.dd.map((x) => -x)} unit="%" />
        <Part {...v} name="Breadth weakness" text={low(r.W)} need={`${p(r.weak)} of the points. None at 40, all from 80. Tap for its 8 indicators`} value={r.W} marks={[40, 80]} series={d.W}>
          {group(d.us, "New York and credit", r.us)}{group(d.world, "15 countries", r.world)}
          <p className="sm-sub">0 is strong, 100 is weak, against the last five years. The two groups count half each.</p>
        </Part>
        <Part {...v} name="RSI, 14 days" text={low(r.rsi)} need={`${p(r.fresh)} of the points. None at 30, all from 40`} value={r.rsi} marks={[30, 40]} series={d.rsi} />
        <div className="sm-equals"><Meter name={`${p(r.near)} × ${p(r.weak)} × ${p(r.fresh)}`} lit={r.tier > 0} value={r.H} text={`${low(r.H)} points`} marks={[{ at: 50, label: "50" }, { at: 70, label: "70" }]}>
          <Steps rows={[{ name: "50% hedge", need: "two closes at 50 or more", done: r.tier >= 0.5 ? 2 : r.at50, now: r.tier === 0.5 }, { name: "100% hedge", need: "two closes at 70 or more", done: r.tier >= 1 ? 2 : Math.min(r.at70, r.tier > 0 ? 2 : r.at70), now: r.tier >= 1 }]} />
        </Meter></div>
        <Ends on={r.tier > 0} rows={[["Breadth weakness", "below 50", low(r.W), r.W < 50], ["RSI", "below 30", low(r.rsi), r.rsi < 30], ["Sessions", "at 63", num(r.heldTier), r.heldTier >= 63, "63 sessions"]]} />
      </Card>
      <Card no="2" title="Rally hedge" size={r.rally} on={r.rally > 0} line="A rebound below the 200-day average, under pressure">
        <Part {...v} name="S&P 500 against its 200-day average" text={`${r.b200 > 0 ? "+" : ""}${one(r.b200)}%`} need="Must be below" ok={r.b200 < 0} value={r.b200} min={-15} max={15} marks={[0]} series={d.b200} unit="%" />
        <Part {...v} name="RSI, 14 days" text={low(r.rsi)} need="Must be above 40" ok={r.rsi > 40} value={r.rsi} marks={[40]} series={d.rsi} />
        <Part {...v} name="Pressure from rising yields" text={low(r.rates)} need="One of the two must reach 65" ok={r.rates >= 65} value={r.rates} marks={[65]} series={d.rates} />
        <Part {...v} name="Pressure from defensive sectors" text={low(r.defensive)} need="Utilities, staples and health care against cyclicals" ok={r.defensive >= 65} value={r.defensive} marks={[65]} series={d.defensive} />
        <div className="sm-equals"><Steps rows={[{ name: "50% hedge", need: "two closes with all three", done: r.rally > 0 ? 2 : r.rallyCloses, now: r.rally > 0 }]} /></div>
        <Ends on={r.rally > 0} rows={[["S&P 500", "above its average", `${r.b200 > 0 ? "+" : ""}${one(r.b200)}%`, r.b200 >= 0], ["Pressure", "below 50", low(r.push), r.push < 50], ["RSI", "below 30", low(r.rsi), r.rsi < 30]]} />
      </Card>
      <Card no="3" title="Correlation alert" size={r.alert} on={r.alert > 0} line="The S&P 500 moves with gold and with volatility">
        <Part {...v} name="Below the 1-year high" text={`${one(-r.dd)}%`} need="Must be within 3%" ok={r.dd >= -3} value={-r.dd} max={15} marks={[3]} series={d.dd.map((x) => -x)} unit="%" />
        <Part {...v} name="Correlation with gold, 50 days" text={two(r.corr.gold)} need="Must be above 0.65" ok={r.corr.gold > 0.65} value={r.corr.gold} min={-1} max={1} marks={[0.65]} series={d.corr.gold} />
        <Part {...v} name="Correlation with the VIX, 7 days" text={two(r.corr.vix)} need="One of the two must be above 0" ok={r.corr.vix > 0} value={r.corr.vix} min={-1} max={1} marks={[0]} series={d.corr.vix} />
        <Part {...v} name="Correlation with the VVIX, 7 days" text={two(r.corr.vvix)} need="VVIX: volatility of the VIX" ok={r.corr.vvix > 0} value={r.corr.vvix} min={-1} max={1} marks={[0]} series={d.corr.vvix} />
        <div className="sm-equals"><div className="sm-steps single"><div className={r.alert > 0 ? "now" : undefined}><b>50% hedge</b><span>one close with all three</span><em>{r.alert > 0 ? "In force" : r.odd && r.dd >= -3 ? "Reached" : "Not reached"}</em></div></div></div>
        <Ends on={r.alert > 0} rows={[["Sessions", "at 21", num(r.heldAlert), r.heldAlert >= 21, "21 sessions"], ["RSI", "below 30", low(r.rsi), r.rsi < 30]]} />
      </Card>
      <Card no="4" title="Volatility rule" size={r.asked} on={r.brake > 0} line="Part of the stocks goes into Treasury bonds">
        <Part {...v} name="S&P 500 volatility, 1 month" text={`${one(r.rv)}%`} need="Acts above 15%, from a size of 5%" ok={r.rv > 15} value={r.rv} max={60} marks={[15]} series={d.rv} unit="%" />
        <div className="sm-equals"><Meter name={r.rv > 15 ? `1 − 15 ÷ ${one(r.rv)}` : "Volatility is below 15%"} lit={r.brake > 0} value={r.asked * 100} text={p(r.asked)} /></div>
        <p className="sm-sub">Only the part above the futures hedge is moved. {r.moved > 0 ? `On this day: ${p(r.moved)}.` : r.brake > 0 ? "On this day the hedge already covers it." : ""}</p>
      </Card>
    </div>
  );
}

// ---------- the models side by side ----------
const MODELS = [
  ["now", "Today's model", "The four signals above. The largest one counts", "4 signals"],
  ["before", "Until 27 December", "The same without the rally hedge", "3 signals"],
  ["health", "Trend Health", "Out of stocks when 55% or fewer of its indicators are bullish", "20 indicators"],
  ["long", "Long-term composite", "Out of stocks when fewer than two of three are bullish: OECD leading indicator, Nasdaq highs and lows, credit spreads", "3 indicators"],
  ["vixy", "VIXY model", "A few days in a VIX fund when the S&P 500 moves more than the VIX implies and the VIX is above its 30-day average", "VIX and S&P 500"],
  ["risk", "Market Risk Score", "Half hedged after two closes at 80 or more. Its chance of a fall is shown on the page Risk", "Volatility, trend, breadth"],
  ["average", "200-day average", "Fully hedged after two closes below it", "S&P 500"],
  ["hold", "Buy and hold", "Always 100% in the S&P 500", "Nothing"],
];
const ALONE = [["now", "All four together", "The largest one counts", ""], ["score", "Hedge score alone", "", ""], ["rally", "Rally hedge alone", "", ""], ["alert", "Correlation alert alone", "", ""], ["brake", "Volatility rule alone", "", ""], ["hold", "Buy and hold", "No signal", ""]];

function Figures({ rows, table, r }) {
  const got = rows.map(([k, name, rule, uses]) => ({ k, name, rule, uses, x: table.rows.find((q) => q.key === k) })).filter((o) => o.x), top = Math.max(...got.map((o) => o.x.cagr)), deep = Math.max(...got.map((o) => -o.x.fall)), best = Math.max(...got.map((o) => o.x.sharpe));
  const bar = (v, max, lit) => <i style={{ width: `${Math.max(1, (v / max) * 100)}%` }} className={lit ? "lit" : undefined} />;
  return (
    <div className="sm-models">
      <div className="sm-model head"><span>Model</span><span>Return a year</span><span>Worst fall</span><span>Return per unit of risk</span></div>
      {got.map((o) => <div key={o.k} className={`sm-model${o.k === "now" ? " now" : ""}`}>
        <div><h4>{o.name}{r && r[o.k] != null && <span>{r[o.k] > 0 ? `${p(r[o.k])} protected` : "Not protected"}</span>}</h4>{o.rule && <p>{o.rule}</p>}{o.uses && <p className="uses">Uses: {o.uses}</p>}</div>
        <div data-name="Return a year"><b>{pc(o.x.cagr)}</b><span className="sm-bar">{bar(o.x.cagr, top, o.k === "now")}</span></div>
        <div data-name="Worst fall"><b>{pc(o.x.fall, 0)}</b><span className="sm-bar">{bar(-o.x.fall, deep, o.k === "now")}</span></div>
        <div data-name="Return per risk"><b>{num(o.x.sharpe, 2)}</b><span className="sm-bar">{bar(o.x.sharpe, best, o.k === "now")}</span></div>
      </div>)}
    </div>
  );
}

export default function Model({ d }) {
  const last = d.dates.length - 1, [at, setAt] = useState(last), [span, setSpan] = useState("504"), [to, setTo] = useState(last), [what, setWhat] = useState("models"), [since, setSince] = useState("2011"), narrow = useNarrow();
  const i = Math.min(at, last), n = Math.min(+span, last + 1), end = Math.min(last, Math.max(to, n - 1)), from = Math.max(0, end - n + 1), r = dayAt(d, i), view = { from, to: end, at: i, dates: d.dates.slice(from, end + 1) };
  const go = (j) => { if (j == null) return; setAt(j); if (j < from || j > end) setTo(Math.min(last, j + Math.round(n / 2))); };
  const width = (s) => { setSpan(s); setTo(Math.min(last, i === last ? last : i + Math.round(Math.min(+s, last + 1) / 2))); };
  const back = change(d, i, -1), next = change(d, i, 1), sizes = { score: r.tier, rally: r.rally, alert: r.alert, brake: r.brake }, futures = Object.keys(sizes).filter((k) => k !== "brake" && sizes[k] > 0 && sizes[k] === r.futures), names = { score: "hedge score", rally: "rally hedge", alert: "correlation alert", brake: "volatility rule" };
  const by = [...futures, ...(r.moved > 0 ? ["brake"] : [])].map((k) => names[k]), brake = d.brake.map((v) => (v >= 5 ? v / 100 : 0)), total = d.futures.map((v, j) => v + d.moved[j] / 100), size = Object.fromEntries(Object.entries(d.size).map(([k, v]) => [k, v[i] == null ? null : v[i] / 100]));
  const head = r.futures > 0 ? `${p(r.futures)} hedged${r.moved > 0 ? `, ${p(r.moved)} in bonds` : ""}` : r.moved > 0 ? `${p(r.moved)} in bonds, no hedge` : "No protection", coming = nextClose(r), table = d.tables.find((t) => t.key === since) || d.tables[0];
  const lanes = { dates: d.dates, from, to: end, at: i, onPick: go };
  return (
    <>
      <div className="tl-first">
        <Section title="How the model decides" sub="Four signals. The largest one sets the protection" aside={<Segmented ariaLabel="Period" options={SPANS} value={span} onChange={width} />}>
          <div className="sm-when">
            <span className="sm-day"><button type="button" className="tl-btn" disabled={i === 0} aria-label="One session earlier" onClick={() => go(i - 1)}>‹</button>
              <input type="date" className="tl-input tl-num" aria-label="Day" value={d.dates[i]} min={d.dates[0]} max={d.dates[last]} onChange={(e) => e.target.value && go(rowOf(d.dates, e.target.value))} />
              <button type="button" className="tl-btn" disabled={i === last} aria-label="One session later" onClick={() => go(i + 1)}>›</button></span>
            <button type="button" className="tl-btn" disabled={i === last} onClick={() => { setAt(last); setTo(last); }}>Latest</button>
            <button type="button" className="tl-btn" disabled={back == null} onClick={() => go(back)}>Last change</button>
            <button type="button" className="tl-btn" disabled={next == null} onClick={() => go(next)}>Next change</button>
            <Segmented ariaLabel="Known days" options={JUMPS} value={d.dates[i]} onChange={(x) => { const j = rowOf(d.dates, x); setAt(j); setTo(Math.min(last, j + Math.round(n / 2))); }} />
          </div>
          <SizeLanes {...lanes} spx={d.spx} height={narrow ? 150 : 200} label="S&P 500 and the size of each signal" rows={[
            { name: "Hedge score", values: d.tier }, { name: "Rally hedge", values: d.rally }, { name: "Correlation alert", values: d.alert }, { name: "Volatility rule", values: brake }, { name: "Protection", values: total, lit: true }]} />
          <p className="sm-sub">Tap or drag on the chart to choose a day. Everything below follows.</p>
        </Section>
      </div>
      <div className="sm-answer">
        <div><h2>{head}</h2><p>{day(r.date)}{by.length > 0 && ` · Set by the ${by.join(" and the ")}`} · S&P 500 {num(r.spx)}</p>{coming && <p className="sm-next">{coming}</p>}</div>
        <Split parts={[[1 - r.total, "Stocks", "s"], [r.futures, "Hedged", "h"], [r.moved, "In bonds", "c"]]} />
      </div>
      <Cards d={d} r={r} view={view} />
      <div style={{ marginTop: 40 }}>
        <Section title="Which model does what" sub={`With dividends and costs, ${day(table.start)} to ${day(table.end)}`} aside={<Segmented ariaLabel="Since" options={[["2011", "Since 2011"], ["2019", "Since 2019"]]} value={since} onChange={setSince} />}
          note="Simulated. Today's model was built with these years in view, so expect less. Trend Health and the long-term composite use economic data that was revised later, which flatters them.">
          <div className="tl-bar" style={{ marginTop: 4 }}><Segmented ariaLabel="Compare" options={[["models", "All models"], ["alone", "Each signal alone"]]} value={what} onChange={setWhat} /></div>
          <Figures rows={what === "models" ? MODELS : ALONE} table={table} r={what === "models" ? { now: r.total, ...size } : { now: r.total, ...sizes }} />
        </Section>
      </div>
      <div style={{ marginTop: 34 }}>
        <Section title="When each model was protected" sub="Share of the stocks. Tap to choose a day">
          <SizeLanes {...lanes} label="Protection of each model" rows={[{ name: "Today's model", values: total, lit: true }, ...MODELS.filter(([k]) => d.size[k]).map(([k, name]) => ({ name, values: d.size[k].map((v) => (v == null ? 0 : v / 100)), text: size[k] == null ? "–" : undefined }))]} />
        </Section>
      </div>
    </>
  );
}
