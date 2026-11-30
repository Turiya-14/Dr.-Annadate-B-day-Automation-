// hooks.js — reusable React helpers
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * Loads data from the API and keeps it in state.
 * const { data, loading, error, reload } = useApi('/dashboard');
 */
export function useApi(path) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const controllerRef = useRef(null);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const data = await api(path, { signal: controller.signal });
        setState({ data, loading: false, error: null });
        return data;
      } catch (err) {
        if (err.name === 'AbortError') return null;
        setState((s) => ({ ...s, loading: false, error: err.message }));
        return null;
      }
    },
    [path],
  );

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  return { ...state, reload: load, setData: (data) => setState((s) => ({ ...s, data })) };
}

/** Returns `value`, but only after the user stopped typing for `delay` ms. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
