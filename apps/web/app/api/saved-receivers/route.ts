import { createHash } from "node:crypto";
import { clientIp } from "../../../lib/api/auth";
import {
  type ReceiverStore,
  type VaultBase,
  receiverStore,
} from "../../../lib/server/receiver-store";

/**
 * A wallet's saved receivers, as ciphertext (`lib/receiver-vault.ts` explains the scheme).
 *
 * The bearer token is a 256-bit id that only the wallet's signature gives, so holding it is the
 * permission to read, replace or delete that one list. It is hashed before it is stored. There is
 * no list of lists and no lookup by address: this server does not learn whose list it is.
 */
export const dynamic = "force-dynamic";

/** 50 receivers with 40-character names come to about 14,000 characters. */
const MAX_BLOB = 32_768;
const PER_MINUTE = 60;
const ID = /^Bearer ([0-9a-f]{64})$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

async function open(
  req: Request,
): Promise<{ store: ReceiverStore; idHash: string } | { refused: Response }> {
  const id = ID.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!id) return { refused: answer({ error: "Sign with your wallet first." }, 401) };
  const store = receiverStore();
  if (!store) return { refused: answer({ error: "Saving is not available right now." }, 503) };
  const count = await store.hit(`receivers:${clientIp(req)}`, Math.floor(Date.now() / 60_000));
  if (count > PER_MINUTE) {
    return {
      refused: answer({ error: "Too many requests. Wait a minute." }, 429, { "Retry-After": "60" }),
    };
  }
  return { store, idHash: createHash("sha256").update(id).digest("hex") };
}

const wrap = (handle: (req: Request) => Promise<Response>) => async (req: Request) => {
  try {
    return await handle(req);
  } catch (err) {
    // The error only: the request's token and list are never logged.
    console.error("saved receivers failed", err instanceof Error ? err.message : "unknown");
    return answer({ error: "Saving is not available right now." }, 503);
  }
};

function parseJson(text: string): { blob?: unknown; base?: unknown } | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseBase(value: unknown): VaultBase | undefined {
  if (value === null) return null;
  if (typeof value !== "object" || value === undefined) return undefined;
  const { rev, born } = value as { rev?: unknown; born?: unknown };
  return Number.isSafeInteger(rev) && Number.isSafeInteger(born)
    ? { rev: rev as number, born: born as number }
    : undefined;
}

export const GET = wrap(async (req) => {
  const o = await open(req);
  if ("refused" in o) return o.refused;
  return answer({ row: await o.store.get(o.idHash) });
});

export const PUT = wrap(async (req) => {
  const o = await open(req);
  if ("refused" in o) return o.refused;
  const text = await req.text();
  if (text.length > MAX_BLOB + 1_000) return answer({ error: "That list is too long." }, 413);
  const body = parseJson(text);
  const blob = body?.blob;
  const base = parseBase(body?.base);
  if (typeof blob !== "string" || !BASE64.test(blob) || base === undefined) {
    return answer({ error: "That is not a saved list." }, 400);
  }
  if (blob.length > MAX_BLOB) return answer({ error: "That list is too long." }, 413);
  const { saved, row } = await o.store.put(o.idHash, blob, base);
  return answer({ row }, saved ? 200 : 409);
});

export const DELETE = wrap(async (req) => {
  const o = await open(req);
  if ("refused" in o) return o.refused;
  await o.store.remove(o.idHash);
  return answer({ row: null });
});
