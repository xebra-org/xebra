import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

/**
 * Where the transfers record lives: the Convex deployment the web app already uses
 * (`convex/transfersRecord.ts`). Convex hands out a link to the stored file; this reads it.
 *
 * Public data, so no secret: the record is what `/transfers` shows anyway.
 */
const latest = makeFunctionReference<"query">("transfersRecord:latest");

/** How long Convex or its file store may take before the caller falls back. */
const CALL_MS = 4_000;

const GITHUB_COPY = "https://raw.githubusercontent.com/xebra-org/xebra/proof-data/transfers.json";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
  });
  return Promise.race([promise.finally(() => clearTimeout(timer)), timeout]) as Promise<T>;
}

/**
 * The record's JSON, from Convex; when Convex has none yet (before its first run) or cannot be
 * reached, from the last copy GitHub holds, so the page keeps showing something true. Returns the
 * parsed JSON, or null when no source answers.
 */
export async function readRecordJson(fetcher: typeof fetch = fetch): Promise<unknown | null> {
  const convexUrl = process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL;
  if (convexUrl) {
    try {
      const client = new ConvexHttpClient(convexUrl);
      const meta = (await withTimeout(client.query(latest, {}), CALL_MS)) as {
        url: string;
      } | null;
      if (meta?.url) {
        const res = await withTimeout(fetcher(meta.url, { cache: "no-store" }), CALL_MS);
        if (res.ok) return await res.json();
      }
    } catch (e) {
      console.warn(`transfers record: Convex copy not read (${(e as Error).message})`);
    }
  }
  try {
    const res = await withTimeout(fetcher(GITHUB_COPY, { cache: "no-store" }), CALL_MS);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
