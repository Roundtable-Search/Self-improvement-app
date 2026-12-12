import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { get, set } from 'idb-keyval';
import { emptyState, type AppState } from './types';

const KEY = 'ascend-state-v1';

type Updater = (draft: AppState) => AppState;

interface Store {
  state: AppState;
  ready: boolean;
  update: (fn: Updater) => void;
  replace: (s: AppState) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(emptyState);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    (async () => {
      try {
        const saved = (await get(KEY)) as AppState | undefined;
        if (saved) setState({ ...emptyState(), ...saved, settings: { ...emptyState().settings, ...saved.settings } });
      } catch (e) {
        console.error('Failed to load data', e);
      }
      // Ask the browser not to evict our data under storage pressure.
      navigator.storage?.persist?.().catch(() => {});
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      set(KEY, state).catch((e) => console.error('Failed to save', e));
    }, 150);
  }, [state, ready]);

  const update = useCallback((fn: Updater) => setState((s) => fn(structuredClone(s))), []);
  const replace = useCallback((s: AppState) => setState(s), []);

  return <Ctx.Provider value={{ state, ready, update, replace }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}
