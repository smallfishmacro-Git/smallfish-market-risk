import { useState } from "react";
import { num, share, signed, useNarrow } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Section, Segmented, Stat, Stats } from "../taillight/ui.jsx";
import { hedgeResult, optionAtExpiry, sizeOf, sizeOption } from "../center/calc.js";
import { Pairs, Payoff } from "./visuals.jsx";

// ═══════════════════════════════════════════════════════════════
// HEDGE: how many contracts, and what the portfolio does with and without them
// ═══════════════════════════════════════════════════════════════
const HOW = [["MES", "Futures"], ["SH", "Inverse fund"], ["spread", "Put spread"], ["put", "Put"], ["cash", "Sell stocks"]], QUICK = [100000, 250000, 500000, 1000000], SIZES = [0.1, 0.2, 0.3, 0.5, 1];
const money = (v) => `${v < -0.5 ? "−" : ""}$${num(Math.abs(v))}`, short = (v) => v === 0 ? "$0" : `${v < 0 ? "−" : ""}$${Math.abs(v) >= 1e6 ? `${num(Math.abs(v) / 1e6, 1)}m` : `${num(Math.abs(v) / 1000)}k`}`;

/** The trade: its text, its real size and its profit at a move of the index. Null: no price arrived. */
function trade(how, eq, size, d, f) {
  if (how === "cash") return { text: `Sell ${money(eq * size)} of stocks`, gross: size, at: (m) => -eq * size * m, cost: "No cost", costSub: "Tax may be due", most: "Missed gains", price: "Keep the cash in Treasury bills." };
  if (how === "spread" || how === "put") {
    const o = f?.option; if (!o) return null;
    const one = how === "put", q = sizeOption(o, eq, size, one), [b, s] = o.legs, live = o.kind === "quote";
    return { n: q.n, one: q.unit, text: `Buy ${q.n} SPY ${num(b.strike)}${one ? "" : `/${num(s.strike)}`} ${one ? (q.n === 1 ? "put" : "puts") : q.n === 1 ? "put spread" : "put spreads"}`, gross: q.gross, at: (m) => optionAtExpiry(o, q.n, m, one), cost: money(q.cost), costSub: live ? "Premium" : "Premium, estimated", most: money(q.cost), price: `${live ? `Expiry ${day(o.expiry)}. ${o.source}, ${day(o.quoted)}.` : `About ${o.days} days. No live quotes: the premium is estimated from the VIX.`} Results at expiry.` };
  }
  const x = d.prices.list.find((q) => q.code === how); if (!x) return null;
  const q = sizeOf(x, eq, size, d.prices.spxVol), fund = x.kind === "fund";
  return { n: q.n, one: q.exposure, text: fund ? `Buy ${num(q.n)} SH` : `Sell ${num(q.n)} MES`, gross: q.gross, at: (m) => hedgeResult(x, q.n, m), cost: fund ? money(q.cash) : "Margin", costSub: fund ? "Cash needed" : "Margin set by your broker", most: fund ? money(q.cash) : "No limit", price: `${x.code} ${num(x.price, 2)}, close of ${day(x.date)}.${fund ? " Resets daily, so keep it to a few weeks." : ""}` };
}

export default function Hedge({ d, f }) {
  const model = d.action.futures, [text, setText] = useState("100000"), [how, setHow] = useState("MES"), [size, setSize] = useState(model || 0.5), narrow = useNarrow();
  const eq = Math.min(1e9, Number(text.replace(/[^0-9.]/g, "")) || 0), t = eq >= 1000 ? trade(how, eq, size, d, f) : null, levels = SIZES.includes(model) || !model ? SIZES : [...SIZES, model].sort((a, b) => a - b);
  const plain = (m) => eq * m, on = f?.study.states.find((s) => s.name === "Attractive"), off = f?.study.states.find((s) => s.name === "Normal");
  return (
    <>
      <div className="sm-form tl-first">
        <label className="mr-field">Stocks, $<input className="tl-input tl-num" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => eq && setText(String(Math.round(eq)))} /></label>
        <Segmented ariaLabel="Usual values" options={QUICK.map((v) => [String(v), v >= 1e6 ? "$1m" : `$${v / 1000}k`])} value={text} onChange={setText} />
        <Segmented label="Hedge" options={levels.map((s) => [s, `${share(s)}${s === model ? " today" : ""}`])} value={size} onChange={setSize} />
        <Segmented label="With" options={HOW} value={how} onChange={setHow} />
      </div>
      {model === 0 && <p className="sm-line">The model holds no hedge today. This is an example.</p>}
      {eq < 1000 ? <p className="tl-body">Enter at least $1,000.</p> : !t ? <p className="tl-body">The price did not arrive with the last update.</p> : t.n === 0 ? <p className="tl-body">Too small: one contract hedges {money(t.one)}. Use an inverse fund or sell stocks.</p> : (
        <div className="tl-cols" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1.9fr)", marginTop: 20 }}>
          <Stats min={150}>
            <Stat label="Example trade" value={t.text} tone="lit" size="small" sub={`Hedges ${share(t.gross)} of the stocks`} />
            <Stat label="S&P 500 falls 10%" value={money(plain(-0.1) + t.at(-0.1))} sub={`${money(plain(-0.1))} without the hedge`} />
            <Stat label="S&P 500 rises 10%" value={money(plain(0.1) + t.at(0.1))} sub={`${money(plain(0.1))} without the hedge`} />
            <Stat label="Most the hedge can lose" value={t.most} size="small" sub={`${t.costSub}${t.cost.startsWith("$") && t.cost !== t.most ? ` ${t.cost}` : ""}`} />
          </Stats>
          <Section title="Profit and loss of your portfolio" note={`${t.price} Assumes stocks that move like the S&P 500. An example, not advice.`}>
            <Payoff height={narrow ? 280 : 360} format={short} lines={[{ name: "Without the hedge", tone: "g2", at: plain }, { name: "With the hedge", tone: "light", at: (m) => plain(m) + t.at(m) }]} />
          </Section>
        </div>)}
      {on && off && <div style={{ marginTop: 34, maxWidth: 760 }}>
        <Section title="With the signal on, hedging costs little or nothing" sub="Average result a month, 2008 to 2025" note="Percent of the hedged amount. The gains are small and not certain.">
          <Signs names={["Near the high, weak breadth", "Normal market"]} rows={[["Futures", "future"], ["Inverse fund", "inverse"], ["Put spread", "spread"], ["Put", "put"], ["VIX fund", "vixy"]].map(([n, k]) => ({ name: n, a: on[k], b: off[k] }))} />
        </Section>
      </div>}
    </>
  );
}
/** Pairs around a zero line. */
function Signs({ rows, names }) {
  const top = Math.max(...rows.flatMap((r) => [Math.abs(r.a), Math.abs(r.b)])), bar = (v, c) => <span className={`sm-sign ${c}`}><i style={v >= 0 ? { left: "50%", width: `${(v / top) * 34}%` } : { right: "50%", width: `${(-v / top) * 34}%` }} /><em style={v >= 0 ? { left: `calc(50% + ${(v / top) * 34}% + 7px)` } : { right: `calc(50% + ${(-v / top) * 34}% + 7px)` }}>{signed(v)}</em></span>;
  return <div><Pairs rows={[]} names={names} format={String} /><div className="sm-pairs">{rows.map((r) => <div key={r.name} className="sm-pair"><span className="sm-pair-name">{r.name}</span><span className="sm-pair-bars">{bar(r.a, "a")}{bar(r.b, "b")}</span></div>)}</div></div>;
}
