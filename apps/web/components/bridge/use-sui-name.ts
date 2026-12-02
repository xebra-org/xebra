"use client";

import { useEffect, useState } from "react";
import { type SuiNameResult, readSuiName, suiNameProblem } from "../../lib/suins";

export interface SuiRecipient {
  /** The SuiNS name typed, or null when the field holds something else. */
  name: string | null;
  /** What to validate, show and sign: the address a name points to, or the field as typed. */
  address: string;
  resolving: boolean;
  /** Why the name cannot be used. */
  error: string | null;
  retry(): void;
}

/**
 * Reads a Sui recipient field that may hold a SuiNS name. While a name is unresolved the address is
 * empty, so nothing can be signed, and an answer is only ever used for the name it was asked about.
 */
export function useSuiRecipient(input: string, enabled: boolean): SuiRecipient {
  const name = enabled ? readSuiName(input) : null;
  const [answer, setAnswer] = useState<{ name: string; result: SuiNameResult } | null>(null);
  const [round, setRound] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `round` is there to run the lookup again.
  useEffect(() => {
    setAnswer(null);
    if (!name) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let result: SuiNameResult;
      try {
        const res = await fetch(`/api/suins?name=${encodeURIComponent(name)}`, {
          cache: "no-store",
          // A lookup that hangs becomes "try again", not a spinner with no end.
          signal: AbortSignal.timeout(15_000),
        });
        result = res.ok ? ((await res.json()) as SuiNameResult) : { status: "unavailable" };
      } catch {
        result = { status: "unavailable" };
      }
      if (!cancelled) setAnswer({ name, result });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, round]);

  const retry = () => setRound((n) => n + 1);
  if (!name) return { name, address: input.trim(), resolving: false, error: null, retry };
  const result = answer?.name === name ? answer.result : null;
  return {
    name,
    address: result?.status === "found" ? result.address : "",
    resolving: result === null,
    error: result && result.status !== "found" ? suiNameProblem(result.status, name) : null,
    retry,
  };
}
