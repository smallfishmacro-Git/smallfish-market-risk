import { useState } from "react";
import { num, pc, pct, share, signed, Table, tone } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Item, KV, Section, Segmented, Signal } from "../taillight/ui.jsx";
import { hedgeResult, optionAtExpiry, sizeOf, sizeOption } from "./calc.js";
import { ORDER, STRATEGIES } from "./handbook.js";
import { usd } from "./CommandCenter.jsx";
import { Fact, Term } from "./ui.jsx";

// ═══════════════════════════════════════════════════════════════
// HEDGING STRATEGIES: which instrument, how many, and what it costs
// ═══════════════════════════════════════════════════════════════
const STATUS = { now: ["on", "Recommended now"], instead: ["off", "Sound alternative"], wait: ["ring", "Not now"] };
const money = (v) => `${v < 0 ? "−" : v > 0 ? "+" : ""}$${num(Math.abs(v))}`;

/** The figures of today for one strategy, for $100,000 of stocks. */
function Details({ k, size, d, f }) {
  const by = (c) => d.prices.list.find((x) => x.code === c), eq = 100000, pick = (c) => { const x = by(c); return x && { x, q: sizeOf(x, eq, size, d.prices.spxVol) }; };
  const missing = <Fact label="Today's figures">The price did not arrive with the last update, so nothing is calculated.</Fact>;
  if (k === "futures") {
    const m = pick("MES"); if (!m) return missing;
    return <><Fact label="Contract">MES, ${num(m.x.mult)} for each index point. Last price {num(m.x.price, 2)} on {day(m.x.date)}</Fact><Fact label="Per $100,000 of stocks">Sell {m.q.n} ({num(m.q.exact, 2)} would be exact)</Fact><Fact label={<Term name="Notional">Notional value</Term>}>{usd(m.q.unit)} a contract, {share(m.q.gross)} of the stocks hedged</Fact><Fact label="Margin">Set by your broker and changed often, so it is not shown here. Keep cash for a rally as well: a 5% rise costs {usd(-hedgeResult(m.x, m.q.n, 0.05))}</Fact></>;
  }
  if (k === "cash" || k === "treasuries") return <Fact label="Per $100,000 of stocks">Sell {usd(eq * size)} and hold {k === "cash" ? "Treasury bills" : "Treasury bills or IEF"}</Fact>;
  if (k === "inverse") { const m = pick("SH"); return m ? <><Fact label="Fund">SH, last price ${num(m.x.price, 2)} on {day(m.x.date)}</Fact><Fact label="Per $100,000 of stocks">Buy {num(m.q.n)} shares for {usd(m.q.cash)}</Fact></> : missing; }
  if (k === "spread" || k === "put") {
    if (!f?.option) return <Fact label="Today's figures">Option prices did not arrive.</Fact>;
    const one = k === "put", o = f.option, live = o.kind === "quote", q = sizeOption(o, eq, size, one), [b, s] = o.legs;
    return <>
      <Fact label="Expiry">{live ? `${day(o.expiry)}, ${o.days} days` : `About ${o.days} days from now`}</Fact>
      <Fact label={one ? "Strike and delta" : "Strikes and deltas"}>Buy {num(b.strike)} ({num(b.delta, 2)}){one ? "" : <>, sell {num(s.strike)} ({num(s.delta, 2)})</>}</Fact>
      <Fact label={live ? "Premium" : "Premium, estimated"}>{live ? "" : "About "}{usd(q.premium * 100)} for one, covering {usd(q.unit)}</Fact>
      <Fact label="Most it can lose and make">{usd(q.premium * 100)} / {one ? "grows as the market falls" : usd(100 * (b.strike - s.strike - q.premium))}</Fact>
      <Fact label="Break-even at expiry">SPY {num(q.breakeven, 2)}, {pct(q.breakeven / o.spy - 1)} from here</Fact>
      <Fact label="Price source">{live ? `${o.source}, ${day(o.quoted)}` : "No live quotes at this update. Strikes and premium are estimated from the VIX, not market prices"}</Fact>
    </>;
  }
  return null;
}

function Card({ i, d, f, open, onToggle }) {
  const s = STRATEGIES[i.key], [kind, word] = STATUS[i.status], evidence = s.evidence(f);
  return (
    <Item wide name={s.name} sub={s.side} open={open} onToggle={onToggle} aside={<><Signal kind={kind}>{word}</Signal>{i.size > 0 && <b className="tl-num">{share(i.size)}</b>}</>} line={i.why + "."}>
      <dl className="mr-facts">
        <Fact label="Instrument">{s.instrument}</Fact>
        <Fact label="Hold for">{i.status !== "wait" && i.key !== "treasuries" && d.readings.tier > 0 ? `Until a closing condition is met, at most ${Math.max(0, 63 - d.readings.heldTier)} more sessions` : s.horizon}</Fact>
        {i.status !== "wait" && <Details k={i.key} size={i.size} d={d} f={f} />}
        <Fact label="Enter when">{s.when}</Fact>
        <Fact label="Leave when">{s.exit}</Fact>
        <Fact label="Most you can lose">{s.loss}</Fact>
        <Fact label="What it gives you">{s.benefit}</Fact>
        <Fact label="Main risks">{s.wrong}</Fact>
        {evidence && <Fact label="Evidence">{evidence}</Fact>}
      </dl>
    </Item>
  );
}

// ---------- calculator ----------
const LEVELS = [0.1, 0.2, 0.3, 0.5, 1], QUICK = [100000, 250000, 500000, 1000000];
const GROUPS = [["future", "Futures"], ["fund", "Inverse funds"], ["option", "SPY options"], ["cash", "Fewer stocks"]];
function Calculator({ d, f }) {
  const [text, setText] = useState("100000"), [group, setGroup] = useState("future"), [code, setCode] = useState("MES"), model = d.action.futures;
  const equity = Math.min(1e9, Math.max(0, Number(text.replace(/[^0-9.]/g, "")) || 0)), list = d.prices.list.filter((x) => x.kind === group), x = list.find((q) => q.code === code) || list[0];
  const options = f?.option ? [["spread", "Put spread"], ["put", "Put"]] : [], single = code === "put", vol = d.prices.spxVol;
  const choose = (g) => { setGroup(g); setCode({ future: "MES", fund: "SH", option: "spread", cash: "" }[g]); };
  const levels = LEVELS.includes(model) || model === 0 ? LEVELS : [...LEVELS, model].sort((a, b) => a - b), mark = (h) => (h === model ? "lit" : undefined), name = (h) => <th scope="row">{share(h)}{h === model ? ", model today" : ""}</th>;
  let table = null, note = null;
  if (!(equity >= 1000)) table = <p className="tl-body">Enter the value of your stocks, at least $1,000.</p>;
  else if (group === "cash") {
    table = <Table names={["Hedge", "Sell stocks for", "Left in stocks", "Calmer portfolio", "If the index falls 10%", "If it rises 10%"]}>{levels.map((h) => <tr key={h} className={mark(h)}>{name(h)}<td className="r">{usd(equity * h)}</td><td className="r">{usd(equity * (1 - h))}</td><td className="r">{share(h)}</td><td className="r up">{money(equity * h * 0.1)}</td><td className="r down">{money(-equity * h * 0.1)}</td></tr>)}</Table>;
    note = "The last two columns compare with keeping all stocks. Interest on the bills comes on top.";
  } else if (group === "option") {
    if (!f?.option) table = <p className="tl-body">Option prices did not arrive with the last update.</p>;
    else {
      const o = f.option;
      table = <Table names={["Hedge", "Buy", "Covers", "Premium", "Break-even", "Index −5% at expiry", "Index −10%", "Index +5%"]}>{levels.map((h) => { const q = sizeOption(o, equity, h, single); return <tr key={h} className={mark(h)}>{name(h)}{q.n < 1 ? <td colSpan={7}>Less than one contract ({num(q.exact, 2)}). One covers {usd(q.unit)}</td> : <><td className="r"><b>{num(q.n)}</b> <span className="tl-quiet">({num(q.exact, 2)})</span></td><td className="r">{share(q.gross)}</td><td className="r">{usd(q.cost)}</td><td className="r">{num(q.breakeven, 2)}</td>{[-0.05, -0.1, 0.05].map((m) => { const v = optionAtExpiry(o, q.n, m, single); return <td key={m} className={`r ${tone(v)}`}>{money(v)}</td>; })}</>}</tr>; })}</Table>;
      note = <>{o.kind === "quote" ? <>Prices: {o.source}, {day(o.quoted)}. </> : <><b>No live option quotes.</b> Premiums are estimated from the VIX. In 2023 to 2025 such estimates missed the real premium by 8% on average. </>}Results hold at expiry. The premium is the most you can lose.</>;
    }
  } else if (!x) table = <p className="tl-body">No prices arrived for these instruments with the last update{d.prices.missing.length ? ` (${d.prices.missing.join(", ")})` : ""}.</p>;
  else {
    const fund = x.kind === "fund";
    table = <Table names={["Hedge", fund ? "Buy shares" : "Sell contracts", "Hedged, gross", ...(fund ? ["Cash needed"] : []), "Calmer portfolio", "If the S&P 500 falls 10%", "If it rises 10%"]}>{levels.map((h) => { const q = sizeOf(x, equity, h, vol); return <tr key={h} className={mark(h)}>{name(h)}{q.n < 1 ? <td colSpan={fund ? 6 : 5}>Less than one {fund ? "share" : `contract (${num(q.exact, 2)})`}. One hedges {usd(q.exposure)}. Sell stocks instead</td> : <><td className="r"><b>{num(q.n)}</b> {!fund && <span className="tl-quiet">({num(q.exact, 2)})</span>}</td><td className="r">{share(q.gross)}</td>{fund && <td className="r">{usd(q.cash)}</td>}<td className="r">{pc(q.calmer * 100, 0)}</td><td className="r up">{money(hedgeResult(x, q.n, -0.1))}</td><td className="r down">{money(hedgeResult(x, q.n, 0.1))}</td></>}</tr>; })}</Table>;
    note = <>{x.name}: {fund ? `$${num(x.price, 2)} a share` : `$${num(x.mult)} times ${num(x.price, 2)} is ${usd(x.price * x.mult)} a contract`}, close of {day(x.date)}. <b>Hedged, gross</b> is the index value you are short, as a share of your stocks. <b>Calmer portfolio</b> estimates how much smaller the daily swings get, for stocks that move like the S&P 500. {Math.abs(Math.abs(x.beta / x.lev) - 1) > 0.15 && <>Over the last year this index moved {num(Math.abs(x.beta / x.lev), 2)}% for each 1% of the S&P 500 and did not always follow it. </>}The last two columns use that relation and ignore {fund ? "the daily reset, which makes longer holds drift" : "margin and rolling costs"}.</>;
  }
  return (
    <Section title="How many do I need?" sub="Hedge calculator" note={<>{note} <b>This is an example calculation, not an order and not advice.</b></>}>
      <div className="tl-bar" style={{ paddingTop: 2 }}>
        <label className="mr-field">Value of your stocks, $<input className="tl-input tl-num" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => equity && setText(String(Math.round(equity)))} /></label>
        <Segmented ariaLabel="Usual values" options={QUICK.map((v) => [String(v), v >= 1e6 ? "$1m" : `$${v / 1000}k`])} value={text} onChange={setText} />
      </div>
      <div className="tl-bar" style={{ paddingTop: 0 }}>
        <Segmented label="Hedge with" options={GROUPS} value={group} onChange={choose} />
        {group === "option" ? options.length > 0 && <Segmented ariaLabel="Option" options={options} value={code} onChange={setCode} /> : group !== "cash" && list.length > 0 && <Segmented ariaLabel="Instrument" options={list.map((q) => ({ value: q.code, label: q.code, title: q.name }))} value={x.code} onChange={setCode} />}
      </div>
      {table}
    </Section>
  );
}

export default function Strategies({ d, f }) {
  const list = [...d.instruments].sort((a, b) => ["now", "instead", "wait"].indexOf(a.status) - ["now", "instead", "wait"].indexOf(b.status) || ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  const [open, setOpen] = useState(() => new Set(list[0].status === "now" ? [list[0].key] : []));
  const toggle = (k) => setOpen((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; });
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1.12fr)" }}>
      <Section title="Which instrument?" sub={d.action.head} note="The order and the status follow the model. General information, not advice.">
        {list.map((i) => <Card key={i.key} i={i} d={d} f={f} open={open.has(i.key)} onToggle={() => toggle(i.key)} />)}
      </Section>
      <div className="tl-stack">
        <Calculator d={d} f={f} />
        <Section title="Three costs people forget">
          <KV label="Daily reset of inverse funds" sub={f ? `In wild markets SH ended three months ${signed(f.study.inverse.find((r) => r.fund === "SH" && r.days === 63).wild)} away from the exact opposite of the index on average, SDS ${signed(f.study.inverse.find((r) => r.fund === "SDS" && r.days === 63).wild)}` : "Results drift away from the index the longer you hold"}>Keep it short</KV>
          <KV label="Decay of VIX funds" sub="Each month the fund sells a cheaper contract and buys a dearer one. Outside a hedge signal VIXY lost 5% to 8% a month">Avoid</KV>
          <KV label="Rolling futures" sub="Every quarter you pay the bid-ask spread and the commission again. A short position also earns roughly the Treasury bill rate through the price of the future, minus dividends">Small</KV>
        </Section>
      </div>
    </div>
  );
}
