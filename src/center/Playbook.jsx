import { useState } from "react";
import { num, share } from "../HedgeView.jsx";
import { Item, KV, Section, Steps } from "../taillight/ui.jsx";
import { hedgeResult, sizeOf, sizeOption } from "./calc.js";
import { ORDER, STRATEGIES } from "./handbook.js";
import { usd } from "./CommandCenter.jsx";

/** An example with the prices of the last update: $250,000 of stocks, 20% hedged. */
function example(k, d, f) {
  const by = (c) => d?.prices.list.find((x) => x.code === c), eq = 250000, h = 0.2, vol = d?.prices.spxVol;
  if (k === "futures" && by("MES")) { const x = by("MES"), q = sizeOf(x, eq, h, vol); return `You own $250,000 of stocks and want to hedge 20%, which is $50,000. One MES contract stands for ${usd(q.unit)} (5 times ${num(x.price, 2)}). You sell ${q.n} ${q.n === 1 ? "contract" : "contracts"}, which hedges ${share(q.gross)}. If the index falls 10%, the hedge gains about ${usd(hedgeResult(x, q.n, -0.1))} and the stocks lose about $25,000. If it rises 10%, the signs turn around.`; }
  if (k === "cash") return "You own $250,000 of stocks and want to hedge 20%. You sell $50,000 and buy Treasury bills. If the market falls 10%, you lose $20,000 instead of $25,000.";
  if (k === "treasuries") return "The index has moved by 20% a year over the last month. 1 minus 15 divided by 20 is 25%. Of $250,000 you move $62,500 into Treasury bills or IEF. When the swings are back at 15%, you buy the stocks back.";
  if ((k === "spread" || k === "put") && f?.option) { const o = f.option, one = k === "put", q = sizeOption(o, eq, h, one), [b, s] = o.legs, about = o.kind === "quote" ? "" : "an estimated "; return `You own $250,000 of stocks and want to protect about 20%. One contract covers ${usd(q.unit)}, so ${q.n < 1 ? "even one is more than you need" : `you buy ${q.n}`}. ${one ? `The ${num(b.strike)} put costs ${about}${usd(q.premium * 100)}.` : `You buy the ${num(b.strike)} put and sell the ${num(s.strike)} put for ${about}${usd(q.premium * 100)}. The most one spread can make is ${usd(100 * (b.strike - s.strike - q.premium))}, if SPY ends below ${num(s.strike)}.`} You make money at expiry if SPY ends below ${num(q.breakeven, 2)}.`; }
  if (k === "inverse" && by("SH")) { const x = by("SH"), q = sizeOf(x, eq, h, vol); return `You own $250,000 of stocks and want to hedge 20%. At $${num(x.price, 2)} a share you buy ${num(q.n)} shares of SH for ${usd(q.cash)}. If the index falls 2% tomorrow, SH gains about 2%, or ${usd(q.cash * 0.02)}.`; }
  return null;
}
const ASK = [["what", "What is it?"], ["market", "What market is it for?"], ["when", "When do I use it?"], ["how", "How do I do it?"], ["instrument", "Which instrument?"], ["size", "How much do I hedge?"], ["loss", "What is the most I can lose?"], ["wrong", "What can go wrong?"], ["exit", "When do I get out?"]];

export default function Playbook({ d, f }) {
  const [open, setOpen] = useState("futures");
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.5fr) minmax(0, 1fr)" }}>
      <Section title="Every strategy in ten answers" sub="Open one to read it">
        {ORDER.map((k, i) => { const s = STRATEGIES[k], e = example(k, d, f), v = s.evidence(f); return (
          <Item key={k} no={i + 1} name={s.name} sub={s.side} open={open === k} onToggle={() => setOpen(open === k ? null : k)}>
            {ASK.map(([q, t]) => <div key={q} style={{ marginBottom: 11 }}><h3 className="tl-h3">{t}</h3><p className="tl-body" style={{ marginTop: 2 }}>{s[q]}</p></div>)}
            <div style={{ marginBottom: 11 }}><h3 className="tl-h3">What does the past say?</h3><p className="tl-body" style={{ marginTop: 2 }}>{v || "The figures of the study did not load."}</p></div>
            {e && <div className="tl-callout"><b>Example, not advice.</b> {e}</div>}
          </Item>); })}
      </Section>
      <div className="tl-stack">
        <Section title="Your routine"><Steps items={["After the close, open the Command center and read the headline.", "If the size of the hedge has changed, open Hedging strategies and enter the value of your stocks.", "Trade at the next close, not at the open.", "If nothing has changed, do nothing. Trade the stock part only when it is off by 10 points or more.", "When the hedge closes, look at Buy the dip and Breadth thrust before you buy more stocks."]} /></Section>
        <Section title="Five rules that hold for every hedge">
          <Steps items={["A hedge is insurance. Expect most of them to lose a little.", "Do not buy protection because the market has just fallen. That was the most expensive moment.", "Decide the exit before you enter. The model gives you both.", "Start small. A hedge you can keep through a rally is worth more than a large one you close in fear.", "Never hedge more than you own. Beyond 100% it is a bet, not a hedge."]} />
        </Section>
        <Section title="Words in plain English">
          <KV label="Contract size" sub="How many dollars one point of the index is worth. MES 5, ES 50, MNQ 2, NQ 20, M2K 5, RTY 50" />
          <KV label="Margin" sub="Cash your broker keeps as a deposit for a future. If the position loses, you must add more" />
          <KV label="Premium" sub="The price of an option. The buyer cannot lose more than this" />
          <KV label="Strike" sub="The price at which a put lets you sell" />
          <KV label="Delta" sub="How much the option moves when SPY moves by one dollar. A put with a delta of −0.40 gains about 40 cents when SPY falls by a dollar" />
          <KV label="Break-even" sub="The price SPY must fall below for the option to make money at expiry" />
        </Section>
      </div>
    </div>
  );
}
