export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Asks until there is an answer. A failed read counts as "not yet": public testnet nodes drop some. */
export async function until<T>(
  ask: () => Promise<T | undefined>,
  { everyMs, forMs, otherwise }: { everyMs: number; forMs: number; otherwise: string },
): Promise<T> {
  const end = Date.now() + forMs;
  while (Date.now() < end) {
    const answer = await ask().catch(() => undefined);
    if (answer !== undefined) return answer;
    await sleep(everyMs);
  }
  throw new Error(otherwise);
}
