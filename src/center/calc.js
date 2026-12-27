// Sizes of a hedge. Plain arithmetic on the prices of the data file, no market view.

/** How many contracts or shares hedge a share of the stocks, and what that does. x: an entry of prices.list. */
export function sizeOf(x, equity, share, spxVol) {
  const unit = x.price * x.mult, exposure = unit * Math.abs(x.lev), exact = (equity * share) / exposure, near = Math.round(exact), n = near * exposure > equity * 1.02 ? Math.floor(equity * 1.02 / exposure) : near; // never more than the stocks are worth
  const gross = (n * exposure) / equity;                    // dollars of index that are hedged, as a share of the stocks
  const w = (n * unit) / equity, against = x.lev > 0 ? -1 : 1; // a future is sold, a fund is bought
  const variance = spxVol ** 2 + (w * x.vol) ** 2 + 2 * against * w * x.corr * x.vol * spxVol;
  return { exact, n, unit, exposure, gross, cash: x.kind === "fund" ? n * x.price : 0, calmer: 1 - Math.sqrt(Math.max(variance, 0)) / spxVol };
}
/** What the hedge adds in dollars if the S&P 500 moves by `move`, at the usual relation of the last year. */
export const hedgeResult = (x, n, move) => (x.lev > 0 ? -1 : 1) * n * x.price * x.mult * x.beta * move;

/** Put or put spread on SPY, one contract for 100 shares. o: the option of drawdown_probabilities.json. */
export function sizeOption(o, equity, share, single) {
  const [buy, sell] = o.legs, premium = single ? buy.ask ?? buy.price : o.cost, unit = 100 * o.spy, exact = (equity * share) / unit, near = Math.round(exact), n = near * unit > equity * 1.02 ? Math.floor(equity * 1.02 / unit) : near;
  return { exact, n, unit, premium, cost: n * premium * 100, gross: (n * unit) / equity, most: single ? null : n * 100 * (buy.strike - sell.strike - premium), breakeven: buy.strike - premium };
}
/** Profit of one option position at expiry, in dollars, if SPY stands `move` away from today. */
export function optionAtExpiry(o, n, move, single) {
  const [buy, sell] = o.legs, s = o.spy * (1 + move), premium = single ? buy.ask ?? buy.price : o.cost;
  return n * 100 * (Math.max(buy.strike - s, 0) - (single ? 0 : Math.max(sell.strike - s, 0)) - premium);
}

/** The scenario that belongs to four choices, given as positions on the axes. */
export function scenario(s, i, j, k, m) {
  const a = s.axes, row = s.rows[((i * a.vix.length + j) * a.internals.length + k) * a.credit.length + m];
  return Object.fromEntries(s.columns.map((c, q) => [c, c === "state" ? s.states[row[q]] : row[q]]));
}
/** What a position means against the one of today, in words. Both are results of the model; nothing is decided here. */
export function step(to, from) {
  const p = (v) => `${Math.round(v * 100)}%`, cut = to.cut >= 0.05 ? `hold ${p(1 - to.futures - to.cut)} of the usual stocks` : "";
  if (to.futures > from.futures) return { move: "up", text: from.futures > 0 ? `Raise the hedge to ${p(to.futures)}` : `Open a hedge of ${p(to.futures)}` };
  if (to.futures < from.futures) return { move: "down", text: (to.futures > 0 ? `Reduce the hedge to ${p(to.futures)}` : "Close the hedge") + (cut ? `, ${cut}` : "") };
  if (to.futures > 0) return { move: "same", text: `Keep the hedge at ${p(to.futures)}` };
  if (Math.abs(to.cut - from.cut) < 0.05) return { move: "same", text: cut ? `Still ${cut}` : "No hedge" };
  return to.cut > from.cut ? { move: "up", text: cut[0].toUpperCase() + cut.slice(1) } : { move: "down", text: cut ? `Buy back, ${cut}` : "Return to the usual stocks" };
}
