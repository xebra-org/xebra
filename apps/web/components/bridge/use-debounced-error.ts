"use client";

import { useCallback, useEffect, useState } from "react";

/** How long to wait after the last keystroke before showing minimum or balance errors. */
export const AMOUNT_ERROR_DELAY_MS = 600;

/**
 * Pure timer controller behind `useDebouncedAmountError`, testable directly with fake timers:
 * - `immediateError` (e.g. format/letters) is shown at once.
 * - `delayedError` (e.g. minimum or balance) waits `delayMs` after the last edit, or shows at once
 *   on `blur()`.
 */
export function createAmountErrorDelay(
  onVisible: (msg: string | null) => void,
  delayMs: number = AMOUNT_ERROR_DELAY_MS,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastDelayed: string | null = null;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    update(immediateError: string | null, delayedError: string | null) {
      clear();
      lastDelayed = delayedError;
      if (immediateError) {
        onVisible(immediateError);
        return;
      }
      if (!delayedError) {
        onVisible(null);
        return;
      }
      onVisible(null);
      timer = setTimeout(() => {
        timer = null;
        onVisible(lastDelayed);
      }, delayMs);
    },
    blur() {
      clear();
      if (lastDelayed) onVisible(lastDelayed);
    },
    dispose() {
      clear();
    },
  };
}

/**
 * Shared React hook for `AmountField` callers: format errors appear immediately, while minimum and
 * balance errors wait 600 ms (or until `onBlur`) so typing "15" does not flash an alert on "1".
 */
export function useDebouncedAmountError(
  immediateError: string | null,
  delayedError: string | null,
  delayMs: number = AMOUNT_ERROR_DELAY_MS,
): { visibleError: string | null; onBlur: () => void } {
  const [visibleError, setVisibleError] = useState<string | null>(immediateError);
  const [blurred, setBlurred] = useState(false);

  useEffect(() => {
    if (immediateError) {
      setVisibleError(immediateError);
      return;
    }
    if (!delayedError) {
      setVisibleError(null);
      return;
    }
    if (blurred) {
      setVisibleError(delayedError);
      return;
    }
    setVisibleError(null);
    const id = setTimeout(() => setVisibleError(delayedError), delayMs);
    return () => clearTimeout(id);
  }, [immediateError, delayedError, blurred, delayMs]);

  const onBlur = useCallback(() => {
    setBlurred(true);
    if (!immediateError && delayedError) setVisibleError(delayedError);
  }, [immediateError, delayedError]);

  return { visibleError, onBlur };
}
