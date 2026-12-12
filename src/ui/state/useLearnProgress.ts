import { useCallback, useState } from "react";
import { EMPTY_PROGRESS, readProgress, type LearnProgress } from "../../domain/partsdb";

export const LEARN_KEY = "ciw:learn";

/** Today's date on this device as YYYY-MM-DD (streaks follow the user's own day, not UTC). */
export function localDay(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function readInitial(): { progress: LearnProgress; error?: string } {
  try {
    const raw = window.localStorage.getItem(LEARN_KEY);
    let parsed: unknown;
    try { parsed = raw ? JSON.parse(raw) : undefined; } catch { parsed = undefined; }
    return { progress: readProgress(parsed) };
  } catch {
    return { progress: { ...EMPTY_PROGRESS }, error: "This browser is blocking on-device storage, so your streak and XP won't be kept after you close the page." };
  }
}

/** Learn progress kept on this device, with a visible error instead of silent loss. */
export function useLearnProgress() {
  const [initial] = useState(readInitial);
  const [progress, setProgress] = useState<LearnProgress>(initial.progress);
  const [error, setError] = useState<string | undefined>(initial.error);

  const save = useCallback((next: LearnProgress) => {
    setProgress(next);
    try {
      window.localStorage.setItem(LEARN_KEY, JSON.stringify(next));
      setError(undefined);
    } catch {
      setError("Couldn't save your Learn progress on this device (storage full or blocked).");
    }
  }, []);

  return { progress, save, error };
}
