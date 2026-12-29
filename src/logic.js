// Calculations of the Market Risk page. No drawing here.

// ═══════════════════════════════════════════════════════════════
// Timeframe
// ═══════════════════════════════════════════════════════════════
const TF_LIST = ["1M", "3M", "6M", "YTD", "1Y", "2Y", "5Y", "10Y", "15Y", "20Y", "ALL"];
function tfCutoff(tf) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const map = { "1M": [0,1], "3M": [0,3], "6M": [0,6], "YTD": null, "1Y": [1,0], "2Y": [2,0], "5Y": [5,0], "10Y": [10,0], "15Y": [15,0], "20Y": [20,0] };
  if (tf === "YTD") return new Date(y, 0, 1);
  if (tf === "ALL") return null;
  const [yy, mm] = map[tf] || [0, 0];
  return yy ? new Date(y - yy, m, d) : new Date(y, m - mm, d);
}
function sliceByTf(dates, arrays, tf) {
  const cutoff = tfCutoff(tf);
  if (!cutoff) return { dates, arrays };
  const cutStr = cutoff.toISOString().split("T")[0];
  const si = dates.findIndex((d) => d >= cutStr);
  if (si < 0) return { dates, arrays };
  return { dates: dates.slice(si), arrays: arrays.map((a) => a.slice(si)) };
}

// ═══════════════════════════════════════════════════════════════
// Align sparse indicator data to full daily SPX series
// ═══════════════════════════════════════════════════════════════
function alignIndicatorToDaily(dailyDates, dailySpx, indDates, indTrend) {
  if (!dailyDates?.length || !indDates?.length) return null;
  // Build a map: date string -> trend value
  const trendMap = {};
  for (let i = 0; i < indDates.length; i++) {
    trendMap[indDates[i]] = indTrend[i];
  }
  const indStart = indDates[0];
  const indEnd = indDates[indDates.length - 1];

  const alignedDates = [];
  const alignedSpx = [];
  const alignedTrend = [];
  let lastTrend = null;

  for (let i = 0; i < dailyDates.length; i++) {
    const d = dailyDates[i];
    if (d < indStart) continue;
    if (d > indEnd) break;
    if (trendMap[d] !== undefined) lastTrend = trendMap[d];
    if (lastTrend !== null && dailySpx[i] > 0) {
      alignedDates.push(d);
      alignedSpx.push(dailySpx[i]);
      alignedTrend.push(lastTrend);
    }
  }
  return { dates: alignedDates, spx: alignedSpx, trend: alignedTrend };
}

// ═══════════════════════════════════════════════════════════════
// Backtest computation
// ═══════════════════════════════════════════════════════════════
const BT_HORIZONS = [
  { key: "1M", days: 21 }, { key: "3M", days: 63 }, { key: "6M", days: 126 }, { key: "1Y", days: 252 }, { key: "3Y", days: 756 },
];

/** The series on the days the market traded. The health model is stored for every calendar day, with the last close repeated on weekends and holidays. */
function sessionsOnly({ dates, spx, composite }) {
  const keep = dates.map((d, i) => i).filter((i) => { const w = new Date(`${dates[i]}T12:00:00Z`).getUTCDay(); return w > 0 && w < 6 && (i === 0 || spx[i] !== spx[i - 1]); });
  return { dates: keep.map((i) => dates[i]), spx: keep.map((i) => spx[i]), composite: keep.map((i) => composite[i]) };
}
function computeBacktest(data, model, threshold, dateRange) {
  if (!data) return null;
  const src = model === "THM" ? data.thm : data.lt;
  if (!src?.dates?.length) return null;

  const { dates, spx, composite } = sessionsOnly(src);
  const n = dates.length;

  // Apply date range
  const cutoff = tfCutoff(dateRange);
  const cutStr = cutoff ? cutoff.toISOString().split("T")[0] : null;
  const si = cutStr ? Math.max(0, dates.findIndex((d) => d >= cutStr)) : 0;

  // Build bull signal based on threshold
  const bull = [];
  for (let i = si; i < n; i++) {
    if (model === "THM") {
      bull.push(composite[i] != null && composite[i] > threshold ? 1 : 0);
    } else {
      bull.push(composite[i] != null && composite[i] >= threshold ? 1 : 0);
    }
  }
  const slDates = dates.slice(si);
  const slSpx = spx.slice(si);
  const m = bull.length;

  // Find regime entries (bear→bull transitions)
  const entries = [];
  for (let i = 1; i < m; i++) {
    if (bull[i] === 1 && bull[i - 1] === 0 && slSpx[i] > 0) entries.push(i);
  }

  // Forward returns from each entry
  const trades = entries.map((idx) => {
    const entry = slSpx[idx];
    const fwd = {};
    for (const h of BT_HORIZONS) {
      const ei = idx + h.days;
      fwd[h.key] = (ei < m && slSpx[ei] > 0) ? (slSpx[ei] - entry) / entry : null;
    }
    return { idx, date: slDates[idx], entry, fwd };
  });

  // Equity curve: long SPX when bull, flat when bear
  let equity = 100;
  const eqDates = [], eqStrategy = [], eqBuyHold = [];
  const firstSpx = slSpx[0] > 0 ? slSpx[0] : 1;
  for (let i = 0; i < m; i++) {
    if (slSpx[i] <= 0) continue;
    eqDates.push(slDates[i]);
    eqBuyHold.push(100 * slSpx[i] / firstSpx);
    if (i > 0 && slSpx[i - 1] > 0 && bull[i - 1] === 1) {
      equity *= slSpx[i] / slSpx[i - 1];
    }
    eqStrategy.push(equity);
  }

  // Stats per horizon
  const horizonStats = BT_HORIZONS.map((h) => {
    const rets = trades.map((t) => t.fwd[h.key]).filter((r) => r != null);
    const avg = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
    const w = rets.length ? rets.filter((r) => r > 0).length / rets.length : 0;
    // All-days baseline
    let allR = [];
    for (let j = si; j < n - h.days; j++) {
      if (spx[j] > 0 && spx[j + h.days] > 0) allR.push((spx[j + h.days] - spx[j]) / spx[j]);
    }
    const allAvg = allR.length ? allR.reduce((a, b) => a + b, 0) / allR.length : 0;
    const allWin = allR.length ? allR.filter((r) => r > 0).length / allR.length : 0;
    return { key: h.key, avg, winRate: w, count: rets.length, allDayAvg: allAvg, allDayWin: allWin, allDayCount: allR.length };
  });

  // Summary
  const bullDays = bull.filter((b) => b === 1).length;
  const bearDays = bull.filter((b) => b === 0).length;
  const worst = (a) => { let peak = 0, w = 0; for (const v of a) { peak = Math.max(peak, v); w = Math.max(w, (peak - v) / peak); } return w; };
  const maxDD = worst(eqStrategy), bhMaxDD = worst(eqBuyHold), years = (new Date(eqDates[eqDates.length - 1]) - new Date(eqDates[0])) / 31557600000;
  const yearly = (a) => (years >= 1 ? (a[a.length - 1] / a[0]) ** (1 / years) - 1 : null);
  const sharpe = (a) => { const r = a.slice(1).map((v, i) => v / a[i] - 1), mean = r.reduce((x, y) => x + y, 0) / r.length, sd = Math.sqrt(r.reduce((x, y) => x + (y - mean) ** 2, 0) / r.length); return sd > 0 ? (mean / sd) * Math.sqrt(252) : null; };
  const totalReturn = eqStrategy.length >= 2 ? (eqStrategy[eqStrategy.length - 1] / eqStrategy[0] - 1) : 0;
  const bhReturn = eqBuyHold.length >= 2 ? (eqBuyHold[eqBuyHold.length - 1] / eqBuyHold[0] - 1) : 0;

  return {
    trades, equity: { dates: eqDates, strategy: eqStrategy, buyHold: eqBuyHold },
    horizonStats,
    stats: { entries: entries.length, bullDays, bearDays, totalReturn, bhReturn, maxDD, bhMaxDD, cagr: yearly(eqStrategy), bhCagr: yearly(eqBuyHold), sharpe: sharpe(eqStrategy), bhSharpe: sharpe(eqBuyHold) },
  };
}

// ═══════════════════════════════════════════════════════════════
// Volatility signals: series helpers
// ═══════════════════════════════════════════════════════════════
function dv(arr) { return arr ? { dates: arr.map(p => p.d), vals: arr.map(p => p.v) } : null; }

function alignTwo(base, other) {
  if (!base || !other) return null;
  const map = {};
  for (let i = 0; i < other.dates.length; i++) map[other.dates[i]] = other.vals[i];
  const d = [], a = [], b = [];
  for (let i = 0; i < base.dates.length; i++) {
    if (map[base.dates[i]] !== undefined) { d.push(base.dates[i]); a.push(base.vals[i]); b.push(map[base.dates[i]]); }
  }
  return { dates: d, strategy: a, buyHold: b };
}

function normTo100(arr) { const b = arr[0] || 1; return arr.map(v => v / b * 100); }

// ═══════════════════════════════════════════════════════════════
// Risk regime
// ═══════════════════════════════════════════════════════════════
function rrClassify(gz, iz) { if (gz >= 0 && iz >= 0) return "REFLATION"; if (gz >= 0 && iz < 0) return "GOLDILOCKS"; if (gz < 0 && iz >= 0) return "STAGFLATION"; return "DEFLATION"; }
function rrIntensity(gz, iz) { const m = Math.sqrt(gz*gz + iz*iz); return m >= 2 ? "STRONG" : m >= 1 ? "MODERATE" : "MILD"; }
function rrPct(arr, v) { const a = arr.filter(x => x != null && isFinite(x)); if (!a.length || v == null) return null; let c = 0; for (const x of a) if (x <= v) c++; return Math.round(100*c/a.length); }
function computeRiskRegime(S, lookback = 60, refWindow = 504) {
  const n = S.dates.length; const gd = Array(n).fill(null), id = Array(n).fill(null);
  for (let i = lookback; i < n; i++) { if (S.real5[i] != null && S.real5[i-lookback] != null) gd[i] = S.real5[i] - S.real5[i-lookback]; if (S.be10[i] != null && S.be10[i-lookback] != null) id[i] = S.be10[i] - S.be10[i-lookback]; }
  const z = (s, i) => { const w = []; for (let j = Math.max(0, i-refWindow+1); j <= i; j++) if (s[j] != null && isFinite(s[j])) w.push(s[j]); if (w.length < 20) return null; const m = w.reduce((a,b)=>a+b,0)/w.length; const sd = Math.sqrt(w.reduce((a,b)=>a+(b-m)*(b-m),0)/w.length) || 1e-9; return (s[i]-m)/sd; };
  const gz = Array(n).fill(null), iz = Array(n).fill(null), reg = Array(n).fill(null);
  for (let i = 0; i < n; i++) { gz[i] = gd[i] != null ? z(gd, i) : null; iz[i] = id[i] != null ? z(id, i) : null; if (gz[i] != null && iz[i] != null) reg[i] = rrClassify(gz[i], iz[i]); }
  const runs = []; for (let i = 0; i < n; i++) { if (reg[i] == null) continue; const last = runs[runs.length-1]; if (last && last.r === reg[i]) last.end = i; else runs.push({ r: reg[i], start: i, end: i }); }
  const lens = runs.map(r => r.end - r.start + 1);
  const avgRun = lens.length ? Math.round(lens.reduce((a,b)=>a+b,0)/lens.length) : 0;
  const curRun = lens.length ? lens[lens.length-1] : 0;
  const trans = {}; for (let k = 0; k < runs.length-1; k++) { const a = runs[k].r, b = runs[k+1].r; (trans[a] = trans[a] || {})[b] = (trans[a][b] || 0) + 1; }
  const cur = reg[n-1]; let nextLikely = null;
  if (cur && trans[cur]) { const e = Object.entries(trans[cur]); const tot = e.reduce((a,[,c])=>a+c,0); e.sort((a,b)=>b[1]-a[1]); nextLikely = { regime: e[0][0], prob: Math.round(100*e[0][1]/tot), n: tot }; }
  const L = n - 1;
  return { regimeSeries: reg, growthZ: gz, inflZ: iz, runs, curRun, avgRun, extended: curRun > avgRun, nextLikely,
    latest: { regime: cur, intensity: cur ? rrIntensity(gz[L], iz[L]) : null, growthZ: gz[L], inflZ: iz[L], real5: S.real5[L], be10: S.be10[L], be5: S.be5[L], fwd5y5y: S.fwd5y5y[L], hyOas: S.hy_oas[L], igOas: S.ig_oas[L], beSlope: (S.be5[L] != null && S.be10[L] != null) ? S.be5[L] - S.be10[L] : null, hyPctile: rrPct(S.hy_oas.slice(Math.max(0, L-refWindow+1), L+1), S.hy_oas[L]), igPctile: rrPct(S.ig_oas.slice(Math.max(0, L-refWindow+1), L+1), S.ig_oas[L]) } };
}

export { TF_LIST, tfCutoff, sliceByTf, alignIndicatorToDaily, BT_HORIZONS, computeBacktest, dv, alignTwo, normTo100, rrClassify, rrIntensity, rrPct, computeRiskRegime };
