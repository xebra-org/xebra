import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

/**
 * Where a wallet's saved receivers are kept (`convex/savedReceivers.ts`). Only ciphertext passes
 * through here; the key stays in the browser (`lib/receiver-vault.ts`).
 */
export interface VaultRow {
  blob: string;
  rev: number;
  born: number;
}
export type VaultBase = { rev: number; born: number } | null;

export interface ReceiverStore {
  get(idHash: string): Promise<VaultRow | null>;
  put(
    idHash: string,
    blob: string,
    base: VaultBase,
  ): Promise<{ saved: boolean; row: VaultRow | null }>;
  remove(idHash: string): Promise<void>;
  /** Counts a request in this minute's window and returns the count so far. */
  hit(bucket: string, minute: number): Promise<number>;
}

const get = makeFunctionReference<"query">("savedReceivers:get");
const put = makeFunctionReference<"mutation">("savedReceivers:put");
const remove = makeFunctionReference<"mutation">("savedReceivers:remove");
const hit = makeFunctionReference<"mutation">("rateLimit:hit");

const CALL_MS = 5_000;

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("the database did not answer in time")), CALL_MS);
  });
  return Promise.race([work.finally(() => clearTimeout(timer)), late]);
}

/** Null when this deployment has no database configured; the feature then answers 503. */
export function receiverStore(): ReceiverStore | null {
  const url = process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL;
  const secret = process.env.XEBRA_API_SECRET;
  if (!url || !secret) return null;
  const client = new ConvexHttpClient(url);
  return {
    get: (idHash) => inTime(client.query(get, { secret, idHash })),
    put: (idHash, blob, base) => inTime(client.mutation(put, { secret, idHash, blob, base })),
    remove: async (idHash) => {
      await inTime(client.mutation(remove, { secret, idHash }));
    },
    hit: (bucket, minute) => inTime(client.mutation(hit, { secret, bucket, minute })),
  };
}
