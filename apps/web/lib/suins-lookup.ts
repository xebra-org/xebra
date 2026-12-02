import type { SuiNameResult } from "./suins";

/** The one call of Sui's gRPC name service used here. */
export interface NameService {
  lookupName(input: { name: string }): PromiseLike<{
    response: {
      record?: {
        targetAddress?: string;
        expirationTimestamp?: { seconds: bigint };
      };
    };
  }>;
}

const ADDRESS = /^0x[0-9a-f]{64}$/;
const ZERO = /^0x0+$/;

/**
 * Where a SuiNS name points, read from the chain at the moment of asking. Money is sent to the
 * answer, so anything short of a live name with a real address is a refusal, and a lookup that
 * failed is never reported as a name that does not exist.
 */
export async function lookupSuiName(
  name: string,
  service: NameService,
  now: number = Date.now(),
): Promise<SuiNameResult> {
  // One retry: the public node drops a request now and then.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { record } = (await service.lookupName({ name })).response;
      // A subname that follows its parent's expiry carries 0 here.
      const expires = record?.expirationTimestamp?.seconds ?? 0n;
      if (expires > 0n && Number(expires) * 1000 <= now) return { status: "expired" };
      const address = record?.targetAddress?.toLowerCase() ?? "";
      if (!ADDRESS.test(address) || ZERO.test(address)) return { status: "no_address" };
      return { status: "found", address };
    } catch (err) {
      const { code, message } = err as { code?: string; message?: string };
      if (/expired/i.test(message ?? "")) return { status: "expired" };
      if (code === "NOT_FOUND" || code === "INVALID_ARGUMENT") return { status: "not_found" };
    }
  }
  return { status: "unavailable" };
}
