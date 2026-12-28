import { useMemo, useState } from "react";
import { sliceByTf } from "../logic.js";
import { num, useNarrow } from "../HedgeView.jsx";
import { day } from "../taillight/tokens.js";
import { Range, Section, Segmented } from "../taillight/ui.jsx";
import { TimeChart } from "../taillight/chart.jsx";
import { SPAN, chance } from "../center/CommandCenter.jsx";
import { Meter, Pairs } from "./visuals.jsx";

const TF = ["1Y", "2Y", "5Y", "10Y", "ALL"], WATCH = [[10, 0.03], [21, 0.05], [42, 0.07], [63, 0.1]];

function Chance({ f }) {
  const [tf, setTf] = useState("5Y"), narrow = useNarrow(), s = f.series;
  const c = useMemo(() => { const { dates, arrays: [spx, now, base] } = sliceByTf(s.dates, [s.spx, s.p5.map((v) => v * 100), s.base.map((v) => v * 100)], tf); return { dates, spx, now, base }; }, [s, tf]);
  const ok = c.spx.filter(Number.isFinite), top = Math.max(...c.now.filter(Number.isFinite), 40) * 1.05;
  return (
    <Section title="Chance of a 5% fall within one month" aside={<Range label="" options={TF} value={tf} onChange={setTf} />}>
      <TimeChart dates={c.dates} height={narrow ? 340 : 430} label="S&P 500 and the chance of a 5% fall" keyItems={[{ name: "Chance", tone: "light" }, { name: "Average of all years", tone: "g2" }]}
        panels={[{ title: "S&P 500", share: 1.1, scale: "log", domain: [Math.min(...ok) * 0.97, Math.max(...ok) * 1.03], format: (v) => num(v), lines: [{ values: c.spx, tone: "text", end: "" }] }, { title: "Chance", share: 1, domain: [0, top], format: (v) => `${num(v)}%`, lines: [{ values: c.base, tone: "g2" }, { values: c.now, tone: "light", fish: true, end: true }] }]}
        tip={(i) => ({ head: day(c.dates[i]), rows: [["S&P 500", num(c.spx[i])], ["Chance", `${num(c.now[i])}%`, true], ["Average", `${num(c.base[i])}%`]] })} />
    </Section>
  );
}
export function Outlook({ f }) {
  const cell = ([h, x]) => f.matrix.find((r) => r.fall === x).cells.find((c) => c.h === h);
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1.7fr)" }}>
      <Section title="How likely is a fall?" sub={`Close of ${day(f.asOf)}`} note="For two and three months, the forecast has been no better than the average since 2012.">
        <Pairs names={["Now", "Average"]} format={(v) => chance(v)} rows={WATCH.map(([h, x]) => ({ name: `${num(x * 100)}% in ${SPAN[h]}`, a: cell([h, x]).prob, b: cell([h, x]).base }))} />
      </Section>
      <Chance f={f} />
    </div>
  );
}

export function Drivers({ d, e }) {
  const used = d.components.filter((g) => g.used && g.rank != null), [group, setGroup] = useState(used[0]?.group), g = used.find((x) => x.group === group), items = g ? g.items.filter((i) => i.used && !i.missing && e?.history.items[i.name]) : [], [name, setName] = useState(null), [tf, setTf] = useState("5Y"), narrow = useNarrow();
  const i = items.find((x) => x.name === name) || items[0], h = e?.history;
  const c = useMemo(() => { if (!i) return null; const { dates, arrays: [spx, rank] } = sliceByTf(h.dates, [h.spx, h.items[i.name].rank], tf); return { dates, spx, rank }; }, [h, i, tf]);
  const ok = c ? c.spx.filter(Number.isFinite) : [];
  return (
    <div className="tl-cols" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1.7fr)", marginTop: 34 }}>
      <Section title="What drives it?" sub="0 calm, 100 risky">
        <div className="sm-pick">{used.map((x) => <button key={x.group} type="button" aria-pressed={x.group === group} onClick={() => { setGroup(x.group); setName(null); }}><Meter name={x.group} lit={x.group === group} value={x.rank * 100} text={num(x.rank * 100)} marks={x.month == null ? [] : [{ at: x.month * 100, label: "a month ago" }]} /></button>)}</div>
      </Section>
      {c && <Section title={i.name} sub={i.kind === "weak" ? "Weakness, 0 to 100" : "Rank in its last five years"} aside={<Range label="" options={TF} value={tf} onChange={setTf} />}>
        {items.length > 1 && <div style={{ marginBottom: 10 }}><Segmented ariaLabel="Indicator" options={items.map((x) => [x.name, x.name])} value={i.name} onChange={setName} /></div>}
        <TimeChart dates={c.dates} height={narrow ? 300 : 340} label={`${i.name} and the S&P 500`} panels={[{ title: "S&P 500", share: 1, scale: "log", domain: [Math.min(...ok) * 0.97, Math.max(...ok) * 1.03], format: (v) => num(v), lines: [{ values: c.spx, tone: "text" }] }, { title: i.name, share: 1, domain: [0, 100], ticks: [0, 50, 100], lines: [{ values: c.rank, tone: "light" }] }]}
          tip={(k) => ({ head: day(c.dates[k]), rows: [["S&P 500", num(c.spx[k])], [i.kind === "weak" ? "Weakness" : "Rank", num(c.rank[k]), true]] })} />
      </Section>}
    </div>
  );
}
