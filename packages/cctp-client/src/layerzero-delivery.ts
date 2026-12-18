/**
 * Read-only LayerZero message delivery status lookup, modeled on `delivery.ts`.
 *
 * Key invariant: a network failure, timeout, or 5xx is always reported as `status: "unknown"`
 * ("could not check"), never as `"failed"` or `"not_delivered"`.
 */

export type LayerZeroDeliveryState = "inflight" | "confirming" | "delivered" | "failed" | "blocked";

export type LayerZeroDeliveryResult =
  | {
      status: "known";
      state: LayerZeroDeliveryState;
      dstTxHash: string | null;
      reason: string | null;
    }
  | {
      status: "unknown";
      reason: string;
    };

export interface LayerZeroStatusOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const DEFAULT_BASE_URL = "https://scan.layerzero-api.com/v1";
const DEFAULT_TIMEOUT_MS = 8_000;

interface ScanMessage {
  status?: { name?: string; message?: string };
  destination?: { tx?: { txHash?: string } };
}

/** Maps a LayerZero Scan API payload to a typed delivery state, or `unknown` if unreadable. */
export function parseLayerZeroDelivery(body: unknown): LayerZeroDeliveryResult {
  const rows = (body as { data?: ScanMessage[] } | null)?.data;
  if (!Array.isArray(rows) || rows.length === 0) {
    return { status: "known", state: "inflight", dstTxHash: null, reason: null };
  }
  const msg = rows[0];
  const raw = String(msg?.status?.name ?? "").toUpperCase();
  const dstTxHash =
    typeof msg?.destination?.tx?.txHash === "string" ? msg.destination.tx.txHash : null;
  const reason = typeof msg?.status?.message === "string" ? msg.status.message : null;

  switch (raw) {
    case "DELIVERED":
      return { status: "known", state: "delivered", dstTxHash, reason: null };
    case "INFLIGHT":
      return { status: "known", state: "inflight", dstTxHash, reason };
    case "CONFIRMING":
      return { status: "known", state: "confirming", dstTxHash, reason };
    case "FAILED":
    case "PAYLOAD_STORED":
      return { status: "known", state: "failed", dstTxHash, reason };
    case "BLOCKED":
      return { status: "known", state: "blocked", dstTxHash, reason };
    default:
      return { status: "unknown", reason: `Unrecognised LayerZero status: ${raw || "empty"}` };
  }
}

/** Queries LayerZero delivery status for a source transaction hash with a bounded timeout. */
export async function fetchLayerZeroDelivery(
  srcTxHash: string,
  opts: LayerZeroStatusOptions = {},
): Promise<LayerZeroDeliveryResult> {
  const baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = opts.fetch ?? fetch;

  try {
    const res = await fetchFn(`${baseUrl}/messages/tx/${encodeURIComponent(srcTxHash)}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 404) {
      return { status: "known", state: "inflight", dstTxHash: null, reason: null };
    }
    if (!res.ok) {
      return { status: "unknown", reason: `LayerZero status API returned ${res.status}` };
    }
    const body: unknown = await res.json();
    return parseLayerZeroDelivery(body);
  } catch (err) {
    return {
      status: "unknown",
      reason: err instanceof Error ? err.message : "Could not check LayerZero delivery status",
    };
  }
}
