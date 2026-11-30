import { createHash, timingSafeEqual } from "node:crypto";

/** What `/api/internal/transfers-record` checks before it reads a chain. */

const digest = (s: string) => createHash("sha256").update(s).digest();

export function authorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  // Equal-length digests, so the comparison does not depend on where the strings differ.
  return timingSafeEqual(digest(header.slice("Bearer ".length)), digest(secret));
}

/** A record this run can continue from: cursors and rows, or nothing (a first run). */
export function usableState(
  raw: unknown,
): { cursors: Record<string, string>; transfers: Record<string, unknown>[] } | null {
  if (raw === null || raw === undefined) return { cursors: {}, transfers: [] };
  if (typeof raw !== "object") return null;
  const r = raw as { cursors?: unknown; transfers?: unknown };
  if (!Array.isArray(r.transfers)) return null;
  if (r.cursors !== undefined && (typeof r.cursors !== "object" || r.cursors === null)) return null;
  return raw as { cursors: Record<string, string>; transfers: Record<string, unknown>[] };
}
