import { useMemo, useState } from "react";
import { TF_LIST, sliceByTf } from "../logic.js";
import { num, share } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Item, KV, Range, Section, Signal } from "../taillight/ui.jsx";
import { TimeChart } from "../taillight/chart.jsx";
import { Term, Track } from "./ui.jsx";

const WHAT = {
  Breadth: ["How many stocks and countries take part", (r) => r >= 0.7 ? "Few stocks carry the index. Near a high this is the best warning we found." : r >= 0.4 ? "Participation is ordinary." : "Many stocks take part. A healthy market."],
  Momentum: ["Direction of prices", (r) => r >= 0.7 ? "Prices are weak against the last five years." : r >= 0.4 ? "The trend is neither strong nor broken." : "Prices are strong."],
  Volatility: ["Size of the swings", (r) => r >= 0.7 ? "Swings are large, so further falls are more likely." : r >= 0.4 ? "Swings are about normal." : "The market is calm."],
  Credit: ["What risky companies pay to borrow", (r) => r >= 0.7 ? "Spreads have widened quickly. Lenders are getting careful." : r >= 0.4 ? "Lenders are neither worried nor eager." : "Lenders are relaxed."],
  Sentiment: ["Mood of investors", () => "Shown for context. In the study the mood of investors added nothing to the forecasts."],
  "Macro and liquidity": ["Interest rates and bond markets", () => "Shown for context. No macro series kept its value when it was tested on later years."],
};
const LINK = { Breadth: "Moves the Hedge Opportunity Score most, and the risk score a little", Momentum: "Decides whether the index is near enough to its high, and moves the three-month risk score", Volatility: "Moves the one-month risk score most, and sets the volatility brake", Credit: "One of eight inputs of the Hedge Opportunity Score", Sentiment: "Not used", "Macro and liquidity": "Not used" };
const unit = (v, u) => v == null ? "—" : u === "%" ? `${num(v, 1)}%` : u === "bp" ? `${num(v)} bp` : u === "pt" ? `${v > 0 ? "+" : ""}${num(v, 2)} pt` : u === "x" ? num(v, 2) : num(v, 1);
const sign = (v, d, end) => v == null ? "—" : `${v > 0 ? "+" : ""}${num(v, d)}${end}`;

function History({ i, h }) {
  const [tf, setTf] = useState("5Y"), x = h.items[i.name], c = useMemo(() => { const { dates, arrays: [spx, rank, value] } = sliceByTf(h.dates, [h.spx, x.rank, x.value || x.rank], tf); return { dates, spx, rank, value }; }, [h, x, tf]);
  if (!x) return <p className="tl-sub">No history arrived.</p>;
  const ok = c.spx.filter(Number.isFinite), weak = i.kind === "weak";
  return (
    <div style={{ padding: "4px 0 10px" }}>
      <div style={{ marginBottom: 10 }}><Range options={TF_LIST.filter((t) => !["1M", "3M"].includes(t))} value={tf} onChange={setTf} /></div>
      <TimeChart dates={c.dates} height={300} label={`${i.name} and the S&P 500`} panels={[{ title: "S&P 500, log scale", share: 1, scale: "log", domain: [Math.min(...ok) * 0.97, Math.max(...ok) * 1.03], format: (v) => num(v), lines: [{ values: c.spx, tone: "soft" }] }, { title: weak ? "Weakness, 0 to 100" : "Rank in its last five years, 0 to 100", share: 1, domain: [0, 100], ticks: [0, 50, 100], lines: [{ values: c.rank, tone: "light" }] }]}
        tip={(k) => ({ head: day(c.dates[k]), rows: [["S&P 500", num(c.spx[k])], [weak ? "Weakness" : "Rank", num(c.rank[k]), true], ...(x.value ? [["Value", unit(c.value[k], i.unit)]] : [])] })} />
    </div>
  );
}

export function Components({ d, e }) {
  const [open, setOpen] = useState("Breadth"), [ind, setInd] = useState(null);
  return (
    <Section title="Why does the model think so?" sub={`Close of ${day(d.asOf)}`} aside={<span className="tl-sub">Risk today, from 0 calm to 100 risky</span>} note={<>Risk is the average rank of the group&apos;s inputs within their own last five years. <b>Points of chance</b>: how much the group adds to the model&apos;s chance of a 5% fall within one month, compared with the same day at an average reading. <b>Points of opportunity</b>: the same for the Hedge Opportunity Score, against a neutral reading. The contributions do not add up exactly, because the scores are not simple sums.</>}>
      {d.components.map((g) => {
        const [sub, say] = WHAT[g.group], ok = g.items.filter((i) => !i.missing), up = g.rank != null && g.month != null ? Math.round((g.rank - g.month) * 100) : null;
        return (
          <Item key={g.group} wide name={g.group} sub={sub} open={open === g.group} onToggle={() => { setOpen(open === g.group ? null : g.group); setInd(null); }} line={say(g.rank)}
            aside={g.rank == null ? <Signal>Not in the model</Signal> : <>{!g.used && <Signal>Not in the model</Signal>}<Track value={g.rank * 100} lit={g.group === "Breadth"} /><b className="tl-num" style={{ minWidth: 24, textAlign: "right" }}>{num(g.rank * 100)}</b></>}>
            <div className="tl-pair" style={{ marginBottom: 8 }}>
              <div>
                <KV label="Part in the scores" sub={LINK[g.group]} />
                {g.used && <KV label="Points of chance">{Math.abs(g.chance) < 0.0005 ? "0" : sign(g.chance * 100, 1, "")}</KV>}
                {g.used && g.H != null && <KV label="Points of opportunity">{Math.abs(g.H) < 0.5 ? "0" : sign(g.H, 0, "")}</KV>}
              </div>
              <div>{up != null && <KV label="Against a month ago" sub={up > 3 ? "Risk from this side has risen" : up < -3 ? "Risk from this side has eased" : "Little change"}>{sign(up, 0, "")}</KV>}</div>
            </div>
            {ok.map((i) => (
              <Item key={i.name} wide name={i.name} sub={i.used ? undefined : g.used ? "not in the model" : undefined} open={ind === i.name} onToggle={() => setInd(ind === i.name ? null : i.name)}
                aside={<><span className="tl-num">{i.value != null ? unit(i.value, i.unit) : ""}</span><span className="tl-num" title="Rank in its own last five years" style={{ minWidth: 118, textAlign: "right" }}>{i.kind === "weak" ? `Weakness ${num(i.rank * 100)}` : `Higher than ${share(i.rank)}`}</span></>}>
                {e ? <History i={i} h={e.history} /> : <p className="tl-sub">The history is still loading.</p>}
              </Item>))}
            {g.items.some((i) => i.missing) && <p className="tl-note">Did not arrive with the last update: {g.items.filter((i) => i.missing).map((i) => i.name).join(", ")}.</p>}
          </Item>);
      })}
    </Section>
  );
}
export function FromIndicators() {
  return (
    <Section title="From indicators to a decision">
      <KV label={<Term>Market Risk Score</Term>} sub="Volatility, trend and US breadth go into one formula for each horizon. The result is ranked among all days since 1980">How rough</KV>
      <KV label={<Term>Hedge Opportunity Score</Term>} sub="Near the high, times weak internals, times selling not exhausted. One zero makes the score zero">Worth hedging</KV>
      <KV label="Chance of a fall" sub="The average of a formula with volatility only and one with volatility, trend and breadth">How likely</KV>
      <KV label="Decision" sub="Futures follow the Hedge Opportunity Score, the correlation alert and the rally hedge. Large swings move stocks into Treasuries">What to do</KV>
    </Section>
  );
}
