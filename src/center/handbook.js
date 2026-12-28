// The text of the strategies: used by the cards in "Hedging strategies" and by the playbook.
// Which strategy is recommended comes from the data file (market_risk_strategy.py), never from here. Rules and figures quote the tested model.
import { num, pc, share, signed } from "../HedgeView.jsx";

const NEAR = "The Hedge Opportunity Score closes at 50 or more twice in a row, or the correlation alert fires within 3% of the high.";
const OPEN = `${NEAR} In a falling market the rally hedge opens as well: the index is below its 200-day average, the RSI is above 40, and pressure from yields or defensive sectors is 65 or more, on two closes. Trade at the next close.`;
const OPEN_OPTIONS = `${NEAR} Trade at the next close. Options were not tested with the rally hedge below the 200-day average.`;
const CLOSE = "Market internals recover (weakness below 0.50), the 14-day RSI falls below 30, or 63 sessions have passed. A hedge opened by the correlation alert alone ends after 21 sessions. The rally hedge ends when the index closes above its 200-day average, pressure falls below 50 or the RSI falls below 30.";
const SIZE = "50% of the stocks. 100% only after two closes in a row at 70 or more.";
const state = (d, name) => d?.study.states.find((s) => s.name === name);
const dyn = (d, rule) => d?.study.dynamic.find((r) => r.rule === rule);
const month = (d, k) => { const s = state(d, "Attractive"); return s ? `One month of this hedge added ${signed(s[k], 2)} of the hedged amount on average while the model saw an attractive moment, and ${signed(state(d, "Normal")[k], 2)} in normal times (2008 to 2025).` : null; };

export const STRATEGIES = {
  futures: {
    name: "Short index futures", instrument: "Micro E-mini S&P 500 (MES), or E-mini (ES) for large portfolios", side: "Sell", horizon: "Two weeks to three months, 23 sessions on average",
    what: "You sell a futures contract on the S&P 500 and keep your stocks. When the index falls, the contract gains about what the hedged part of the stocks loses.",
    market: "The index is near its high, but few stocks and countries still take part in the rise. Or it bounces below its 200-day average while yields rise fast or defensive sectors lead.",
    when: OPEN, exit: CLOSE, how: "Open a futures account, sell the number of contracts from the calculator, and keep spare cash for margin. Contracts expire every quarter: buy back the old one and sell the next one about a week before.",
    size: SIZE, loss: "No fixed limit. If the index rises 10%, the hedge loses 10% of the hedged amount, which your stocks should gain back.",
    benefit: "Gains from the first point the index falls. Lowest cost of all instruments, and the size is exact.", wrong: "The market keeps rising and you miss part of it. More than half of these hedges lost money. A sharp rally can lead to a margin call, so never use all your cash.",
    evidence: (d) => month(d, "future"),
  },
  cash: {
    name: "Sell stocks instead", instrument: "The stocks you own, and Treasury bills or a bill fund such as BIL", side: "Sell part of the stocks", horizon: "As long as the hedge signal is on",
    what: "You sell part of the portfolio and keep the money in Treasury bills. This protects as much as a short future of the same size.",
    market: "The same as for futures, for an account that cannot trade them.",
    when: OPEN, exit: `${CLOSE} Then buy the stocks back.`, how: "Sell a slice of an index fund first, because that needs one order. Put the money in Treasury bills until the exit.",
    size: SIZE, loss: "No loss on the money in bills. You miss the gains of the part you sold.", benefit: "No margin, no contracts, no expiry.", wrong: "Selling may trigger tax. Many investors sell on time but do not buy back.",
    evidence: (d) => { const s = state(d, "Attractive"); return s ? "Same result as the short future before tax: both remove the same share of the market." : null; },
  },
  treasuries: {
    name: "Move stocks into Treasuries", instrument: "Treasury bills, or a 7 to 10 year Treasury fund (IEF)", side: "Sell stocks, buy IEF or bills", horizon: "Until the market calms down, often weeks",
    what: "When the index swings widely, the model holds less of it. The money goes into Treasuries instead of options, which are expensive at that point.",
    market: "Large daily swings, often after the market has already fallen.",
    when: "The index has moved by more than 15% a year over the last 21 sessions.", exit: "The swings calm down. The model buys back step by step, and in full below 15% a year.",
    how: "Compare your stocks with the size the model shows. Trade only when the two differ by 10 points or more.", size: "One minus 15% divided by the size of the swings. At swings of 30% a year that means half of the usual stocks.",
    loss: "The value of the fund can fall. In 2022 stocks and Treasury bonds lost together. Bills avoid that.", benefit: "Cuts the worst falls without paying for options. Treasury bonds often rise when stocks fall hard.", wrong: "A fast rebound starts while you hold less stock.",
    evidence: (d) => { const r = dyn(d, "Futures near the high, IEF when volatile"), h = dyn(d, "No hedge"); return r && h ? `Together with futures near the high: ${pc(r.CAGR)} a year with a worst fall of ${pc(r.MaxDD, 0)}, against ${pc(h.CAGR)} and ${pc(h.MaxDD, 0)} without a hedge (2008 to 2025).` : null; },
  },
  spread: {
    name: "SPY put spread", instrument: "Two SPY put options with the same expiry, about 45 days away", side: "Buy one put, sell a lower one", horizon: "One month, renewed while the signal is on",
    what: "You buy a put close to today's price and sell a cheaper one further down. It pays when the market falls between the two prices.",
    market: "A hedge signal is on, options are not expensive, and you do not want to lose more than a fixed premium.",
    when: OPEN_OPTIONS, exit: "The hedge signal ends, or 21 sessions have passed. Buy a new spread if the signal is still on. Do not close it early after a loss: that made results worse.",
    how: "Buy the put with a delta near 0.40 and sell the one near 0.15, in one order with a limit price. One spread covers 100 SPY shares.", size: "One spread for each 100 SPY shares' worth of stocks you want to protect. Model size 50%.",
    loss: "The premium, and nothing more.", benefit: "A rally costs you only the premium. You keep the rest of the gain.", wrong: "Protection stops at the lower price, so it does not cover a crash. Most spreads lose the premium.",
    evidence: (d) => { const t = d?.study.spreadTrades; return t ? `${t.n} trades on hedge signals from 2008 to 2025, at real bid and ask prices: ${share(t.win)} made money. Winners made ${pc(t.avgWin, 2)} of the insured amount, losers cost ${pc(Math.abs(t.avgLoss), 2)}. Without the best three trades the total was ${signed(t.without3)}.` : null; },
  },
  put: {
    name: "SPY put", instrument: "One SPY put option, about 45 days to expiry", side: "Buy", horizon: "One month, renewed while the signal is on",
    what: "The right to sell SPY at a fixed price. It gains when the market falls and has no lower limit of protection.",
    market: "A hedge signal is on and you fear a crash rather than a normal fall.", when: OPEN_OPTIONS, exit: "The hedge signal ends, or 21 sessions have passed.",
    how: "Buy the put with a delta near 0.40, with a limit price between bid and ask. One put covers 100 SPY shares.", size: "One put for each 100 SPY shares' worth of stocks you want to protect. Model size 50%.",
    loss: "The premium.", benefit: "Protects against falls of any size.", wrong: "The premium is high and is lost if nothing happens. Bought when fear is already high, puts lost the most.",
    evidence: (d) => { const b = d?.study.byChance; return b ? `${month(d, "put")} Bought when the chance of a 5% fall was above 30%, a put lost ${pc(Math.abs(b[b.length - 1].put), 2)}. Below 10% it lost ${pc(Math.abs(b[0].put), 2)}.` : null; },
  },
  inverse: {
    name: "Inverse fund", instrument: "SH for the S&P 500, PSQ for the Nasdaq 100, RWM for the Russell 2000", side: "Buy", horizon: "Days to a few weeks",
    what: "A fund that rises by about 1% on a day the index falls by 1%. You buy it like a share.",
    market: "A hedge signal is on, and the account is too small for futures.", when: OPEN, exit: CLOSE,
    how: "Buy fund shares for the amount you want to hedge. The money must come from cash or from selling stocks.", size: SIZE,
    loss: "The amount you put into the fund.", benefit: "No margin and no expiry. You cannot lose more than you invest.",
    wrong: "The fund resets every day. In a market that swings up and down it loses value even if the index ends unchanged. SDS and QID double the daily move and drift about four times as much, so avoid holding them.",
    evidence: (d) => { const r = d?.study.inverse.find((x) => x.fund === "SH" && x.days === 63); return r ? `${month(d, "inverse")} Held for three months in wild markets, SH ended ${pc(Math.abs(r.wild))} ${r.wild < 0 ? "below" : "above"} the exact opposite of the index on average, and ${pc(Math.abs(r.worst), 0)} below it in the worst case.` : null; },
  },
  vixy: {
    name: "VIX funds", instrument: "VIXY or VIXM", side: "Buy", horizon: "Not recommended",
    what: "Funds that hold VIX futures. They jump when fear jumps, and lose value on most other days because each new contract usually costs more than the old one.",
    market: "Short panics. Nobody can time them well.", when: "The model does not use them.", exit: "After a jump in the VIX, within days.", how: "The VIXY model of this site trades VIXY for a few days at a time. See Earlier models.", size: "None.",
    loss: "The amount you put into the fund. A loss of most of it within a year is normal.", benefit: "Very large gains in a sudden crash.", wrong: "It bleeds while you wait, and a few spikes make all the profit.",
    evidence: (d) => { const n = state(d, "Normal"), a = state(d, "Attractive"); return n ? `At a quarter of the hedged amount, one month cost ${pc(Math.abs(n.vixy), 2)} in normal times and ${a.vixy < 0 ? "cost" : "added"} ${pc(Math.abs(a.vixy), 2)} while the hedge signal was on.` : null; },
  },
};
export const ORDER = ["futures", "cash", "treasuries", "spread", "put", "inverse", "vixy"];

/** Words of the page that need a line of explanation. */
export const TERMS = {
  "Market Risk Score": "How rough the market could get, from 0 (calm) to 100. It ranks today among all days since 1980. A high score is a reason to hold less, not to buy protection.",
  "Hedge Opportunity Score": "Whether now is a good moment to pay for protection, from 0 to 100. It is high when the index is near its high, few stocks take part and selling is not exhausted.",
  "Market internals": "How many stocks and countries take part in the market's move. Weakness runs from 0 (strong) to 1 (weak).",
  RSI: "Relative Strength Index over 14 days, from 0 to 100. Below 30 means that selling has been unusually heavy.",
  VIX: "The size of the swings in the S&P 500 over the next month that option prices imply, in percent a year.",
  Sharpe: "Return above Treasury bills divided by the size of the swings. Higher is better.",
  Sortino: "Like Sharpe, but it counts only the swings to the downside.",
  Calmar: "Return a year divided by the worst fall.",
  "Upside kept": "The average month in which the S&P 500 rose: how much of that gain the strategy made.",
  "Downside kept": "The average month in which the S&P 500 fell: how much of that loss the strategy suffered. Lower is better.",
  Notional: "The dollar value of the index that a position controls. It is larger than the cash you put down.",
};
export const kept = (v) => (v == null ? "—" : `${num(v)}%`);
