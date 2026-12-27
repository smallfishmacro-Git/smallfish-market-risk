import { TERMS } from "./handbook.js";
import { sessionsOld } from "./data.js";
import { day } from "../taillight/tokens.js";
import { Failure, Loading } from "../taillight/ui.jsx";

/** A word with its explanation: opens under the pointer, on focus and on a tap. */
export function Term({ children, name }) {
  const text = TERMS[name || children];
  return text ? <span className="mr-term" tabIndex={0} aria-label={`${children}: ${text}`}>{children}<span className="mr-tip" role="tooltip">{text}</span></span> : children;
}
/** One file of the page: waits, fails and tries again on its own, so that a missing file never takes the rest of the page away. */
export function Ready({ of, need, waiting, dated, children }) {
  const { data, loading, error, load } = of, old = data && !dated ? sessionsOld(data.asOf) : 0;
  if (data && (!need || need(data))) return <>{old > 2 && <p className="mr-old"><b className="tl-text">These readings are {old} trading days old.</b> Close of {day(data.asOf)}. Do not act on them before the nightly update has run again.</p>}{children(data)}</>;
  if (data) return <Failure title="This part has no data yet" onRetry={() => load(true)}>The last update of the model did not deliver it.</Failure>;
  if (error) return <Failure onRetry={() => load()}>The data service answered: {error}. The other tabs keep working.</Failure>;
  return loading ? <Loading>{waiting}</Loading> : null;
}
/** A filled track from 0 to 100. */
export const Track = ({ value, lit, width }) => <span className="mr-track" style={width ? { width } : undefined} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, background: lit ? "var(--tl-light)" : "var(--tl-g2)" }} /></span>;
export const Fact = ({ label, children }) => <div className="mr-fact"><dt>{label}</dt><dd>{children}</dd></div>;
