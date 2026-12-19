import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Ma'lumot yuklash: { data, error, loading, reload }.
 * `interval` berilsa — fon rejimida (sahifa ko'rinib turganda) qayta yuklab turadi.
 */
export function useAsync(fn, deps = [], { interval = 0, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);

  const load = useCallback(async (silent = false) => {
    const id = ++seq.current;
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try {
      const data = await fnRef.current();
      if (id === seq.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (id === seq.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    load(false);
    let timer;
    const counter = seq;
    if (interval) timer = setInterval(() => { if (!document.hidden) load(true); }, interval);
    return () => { counter.current += 1; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, interval, load]);

  return { ...state, reload: useCallback(() => load(true), [load]), setData: (data) => setState((s) => ({ ...s, data })) };
}
