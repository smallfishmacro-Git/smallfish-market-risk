// The rules of the model for any one day, from the readings in market_risk_parts.json. The signals themselves are read from the file; what is
// calculated here explains them. tests/test_market_risk_parts.py in market-dashboard proves that these rules give those signals on every day.
export const clip = (v) => Math.max(0, Math.min(1, v));
const run = (a, i) => { let n = 0; while (i - n >= 0 && a[i - n] > 0) n += 1; return n; };
const closes = (ok, i) => (ok(i) ? (i > 0 && ok(i - 1) ? 2 : 1) : 0);

export function dayAt(d, i) {
  const at = (k) => d[k][i], c = { vix: d.corr.vix[i], vvix: d.corr.vvix[i], gold: d.corr.gold[i] };
  const push = (j) => Math.max(d.rates[j] ?? 0, d.defensive[j] ?? 0), ready = (j) => d.b200[j] < 0 && d.rsi[j] > 40 && push(j) >= 65;
  const mean = (g) => { const v = Object.values(g).map((s) => s[i]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const r = {
    i, date: d.dates[i], spx: at("spx"), dd: at("dd"), rsi: at("rsi"), rv: at("rv"), b200: at("b200"), H: at("H"), W: at("W"), rates: at("rates"), defensive: at("defensive"), push: push(i), corr: c,
    tier: at("tier"), alert: at("alert"), rally: at("rally"), brake: at("brake") >= 5 ? at("brake") / 100 : 0, asked: at("brake") / 100, futures: at("futures"), moved: at("moved") / 100, us: mean(d.us), world: mean(d.world),
    near: clip(1 - (-at("dd") - 3) / 7), weak: clip((at("W") - 40) / 40), fresh: clip((at("rsi") - 30) / 10),
    at50: closes((j) => d.H[j] >= 50, i), at70: closes((j) => d.H[j] >= 70, i), rallyCloses: closes(ready, i), odd: c.gold > 0.65 && (c.vix > 0 || c.vvix > 0),
    heldTier: run(d.tier, i), heldAlert: run(d.alert, i), heldRally: run(d.rally, i),
  };
  r.total = r.futures + r.moved; r.tactical = r.futures; r.rallyReady = r.rallyCloses === 1;
  return r;
}
/** The last or the next day on which the size of the hedge changed. */
export function change(d, i, step) {
  for (let j = i + step; j > 0 && j < d.dates.length; j += step) if (d.futures[j] !== d.futures[j - 1]) return j;
  return null;
}
/** The row of a date, or of the last session before it. */
export function rowOf(dates, iso) {
  let a = 0, b = dates.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (dates[m] <= iso) a = m; else b = m - 1; }
  return a;
}
