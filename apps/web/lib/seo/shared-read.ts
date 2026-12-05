/**
 * One read shared by everything that asks, retried when it fails.
 *
 * A build renders hundreds of pages, and each needs the Stellar wrapper's destinations. Reading
 * once per page trips the RPC's limits, and a page whose read failed is published as "no such
 * route". So callers share one read, a success is kept for a while, and a later failure falls back
 * to the last success.
 */
export function sharedRead<T>(
  read: () => Promise<T | null>,
  {
    freshMs = 5 * 60_000,
    attempts = 3,
    timeoutMs = 8_000,
    delayMs = 1_000,
  }: { freshMs?: number; attempts?: number; timeoutMs?: number; delayMs?: number } = {},
): () => Promise<T | null> {
  let last: { at: number; value: T } | null = null;
  let pending: Promise<T | null> | null = null;

  const once = () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    return Promise.race([read(), timeout])
      .catch(() => null)
      .finally(() => clearTimeout(timer));
  };

  const withRetries = async () => {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const value = await once();
      if (value !== null) {
        last = { at: Date.now(), value };
        return value;
      }
      if (attempt < attempts) await new Promise((r) => setTimeout(r, delayMs * attempt));
    }
    return last?.value ?? null;
  };

  return () => {
    if (last && Date.now() - last.at < freshMs) return Promise.resolve(last.value);
    pending ??= withRetries().finally(() => {
      pending = null;
    });
    return pending;
  };
}
