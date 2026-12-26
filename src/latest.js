import { useCallback, useEffect, useRef, useState } from "react";

// useLatest: a data file, and when to fetch it again. The same code as useLatest in smallfish-btd (src/shared.js).
// get(force) fetches the file and must be the same function on every render. load(true) is the Refresh button.
// A tab left open (common on phones) keeps the data it first loaded. When it comes back into view with data over
// 10 minutes old, it fetches the latest file quietly; if that fails, the page keeps the data it has.
// on: false waits, for a view that is fetched only once it is opened.
const MAX_AGE = 10 * 60 * 1000;

export function useLatest(get, on = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const lastLoad = useRef(0), busy = useRef(false);

  const load = useCallback(async (force = false, quiet = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (force) setRefreshing(true);
      else setLoading(true);
      if (!quiet) setError(null);
      setData(await get(force));
      setError(null);
      lastLoad.current = Date.now();
    } catch (e) {
      if (!quiet) setError(e.message);
    } finally {
      busy.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, [get]);

  useEffect(() => {
    if (!on) return undefined;
    const look = () => {
      if (document.visibilityState !== "visible" || !lastLoad.current) return;
      if (Date.now() - lastLoad.current > MAX_AGE) load(true, true);
    };
    if (lastLoad.current) look(); else load();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pageshow", look);
    };
  }, [load, on]);

  return { data, loading, error, refreshing, load };
}
