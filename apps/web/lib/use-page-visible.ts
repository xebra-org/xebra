"use client";

import { useCallback, useEffect, useState } from "react";

/** Whether the tab is in view. Background work that only matters to someone looking pauses while not. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState !== "hidden",
  );
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "focusin", "wheel"] as const;
/** Activity is recorded at most this often: enough to tell "using the page" from "left open". */
const ACTIVITY_STEP_MS = 10_000;

/**
 * When the person last used the page (pointer, keys, focus, or coming back to the tab), in ms since
 * the epoch, updated at most every 10 seconds. Only listens while `enabled`. `touch` records
 * activity now, for an action that should count whatever the throttle says.
 */
export function useLastActivity(enabled: boolean): { at: number; touch: () => void } {
  const [at, setAt] = useState(() => Date.now());
  const touch = useCallback(() => setAt(Date.now()), []);
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const mark = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - last < ACTIVITY_STEP_MS) return;
      last = now;
      setAt(now);
    };
    mark();
    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, mark, { passive: true });
    document.addEventListener("visibilitychange", mark);
    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, mark);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [enabled]);
  return { at, touch };
}
