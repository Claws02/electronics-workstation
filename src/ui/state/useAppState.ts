import { useCallback, useEffect, useRef, useState } from "react";
import { emptyState, parsePersisted, STORAGE_KEY, type PersistedState } from "./persist";

function readInitial(): { state: PersistedState; notice?: string; error?: string } {
  try {
    const result = parsePersisted(window.localStorage.getItem(STORAGE_KEY));
    if (result.corruptRaw !== undefined) {
      window.localStorage.setItem(`${STORAGE_KEY}:backup:${Date.now()}`, result.corruptRaw);
    }
    return { state: result.state, notice: result.notice };
  } catch {
    return { state: emptyState(), error: "This browser is blocking on-device storage (private mode?). Your work will be lost when you close the page." };
  }
}

/** App state persisted to localStorage, with a visible error instead of silent loss. */
export function useAppState() {
  const initial = useRef(readInitial());
  const [state, setState] = useState<PersistedState>(initial.current.state);
  const [notice, setNotice] = useState<string | undefined>(initial.current.notice);
  const [saveError, setSaveError] = useState<string | undefined>(initial.current.error);
  const [saveAttempt, setSaveAttempt] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveError(undefined);
    } catch {
      setSaveError("Couldn't save to this device (storage full or blocked). Recent changes may be lost if you close the page.");
    }
  }, [state, saveAttempt]);

  const update = useCallback((fn: (s: PersistedState) => PersistedState) => setState(fn), []);
  const retrySave = useCallback(() => setSaveAttempt((n) => n + 1), []);
  const dismissNotice = useCallback(() => setNotice(undefined), []);

  return { state, update, saveError, retrySave, notice, dismissNotice };
}

export type AppStore = ReturnType<typeof useAppState>;
