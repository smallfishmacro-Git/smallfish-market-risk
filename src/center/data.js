// Where the files of the Market Risk model come from. All are written by the nightly job of market-dashboard.
const ROOT = "https://raw.githubusercontent.com/smallfishmacro-Git/market-dashboard/";
const branch = typeof __DATA_BRANCH__ === "undefined" ? "main" : __DATA_BRANCH__;

async function getJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} for ${url.split("/").pop()}`);
  return res.json();
}
/** force: ask GitHub whether the file has changed instead of using the copy of the browser. */
const file = (name) => async (force) => {
  const init = force ? { cache: "no-cache" } : undefined, url = (b) => `${ROOT}${b}/data/datasets/${name}`;
  if (branch === "main") return getJson(url("main"), init);
  try { return await getJson(url(branch), init); } catch { return getJson(url("main"), init); }
};
export const getCenter = file("market_risk_center.json");
export const getEvidence = file("market_risk_evidence.json");
export const getParts = file("market_risk_parts.json");
export const getModel = file("market_risk_model.json");
export const getDrawdown = file("drawdown_probabilities.json");
export const getRally = file("short_the_rally.json");
export const getVixy = file("vixy.json");
export const getRisk = file("risk_regime.json");

/** Weekdays between a close and now. A close is expected on the site from 22:30 UTC of its day. Holidays count as weekdays, so two are tolerated. */
export function sessionsOld(asOf, now = new Date()) {
  const end = new Date(now.getTime() - 22.5 * 3600e3), last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  let n = 0;
  for (let t = Date.parse(asOf) + 864e5; t <= last; t += 864e5) if (new Date(t).getUTCDay() % 6) n += 1;
  return n;
}
