import { useCallback, useEffect, useRef, useState } from 'react';

// Bo'limlar orasida qaytganda eski ma'lumot darhol ko'rinadi, keyin yangilanadi.
const cache = new Map();
export const clearCache = () => cache.clear();
// Tahrirlash sahifalarida (/homework/5) kesh yo'q: yozilayotgan matn ustidan yozilmasin.
const keyFor = (fn, deps) => (/\/(homework|groups)\/\d/.test(window.location.pathname) ? null : `${window.location.pathname}|${fn}|${JSON.stringify(deps)}`);

/**
 * Ma'lumot yuklash: { data, error, loading, reload }.
 * `interval` berilsa — fon rejimida (sahifa ko'rinib turganda) qayta yuklab turadi.
 */
export function useAsync(fn, deps = [], { interval = 0, enabled = true } = {}) {
  const [state, setState] = useState(() => ({ data: cache.get(keyFor(fn, deps)) ?? null, error: null, loading: true }));
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const load = useCallback(async (silent = false) => {
    const id = ++seq.current;
    const key = keyFor(fnRef.current, depsRef.current);
    if (!silent) setState((s) => ({ ...s, data: cache.get(key) ?? s.data, loading: true }));
    try {
      const data = await fnRef.current();
      if (key) cache.set(key, data);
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
