import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { parseFeeAddresses } from "../../../../lib/fee-addresses";
import backfillFile from "../../../../scripts/data/transfers-backfill.json";
import { runRecord } from "../../../../scripts/lib/record-run.mjs";

/**
 * One run of the transfers record, for Convex's cron (`convex/transfersRecord.ts`).
 *
 * Convex keeps the record and the schedule; this reads the chains, which needs the chain libraries
 * the site already ships. Convex sends the record as it stands, this reads what is new since its
 * cursors and sends the whole record back. Nothing is stored here, and it holds no key: every chain
 * is read-only.
 *
 * Guarded by `XEBRA_API_SECRET`, the secret Convex already shares with this app, because a run
 * spends public RPC quota and anyone could otherwise start one. Unset secret: everything refused.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Of the 300 s, how long sources may read; the rest is for merging and answering. */
const RUN_BUDGET_MS = 250_000;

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

export async function POST(req: Request): Promise<Response> {
  if (!authorised(req.headers.get("authorization"), process.env.XEBRA_API_SECRET)) {
    return NextResponse.json({ error: "not authorised" }, { status: 401 });
  }
  let body: { record?: unknown };
  try {
    body = (await req.json()) as { record?: unknown };
  } catch {
    return NextResponse.json({ error: "send JSON: { record }" }, { status: 400 });
  }
  const state = usableState(body.record);
  if (!state) return NextResponse.json({ error: "record is malformed" }, { status: 400 });

  const warnings: string[] = [];
  const record = await runRecord({
    state,
    backfill: (backfillFile as { transfers?: object[] }).transfers ?? [],
    // The same four variables the site pays its fees to; unset ones fall back to the live addresses.
    fees: parseFeeAddresses({
      evm: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_EVM,
      solana: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_SOLANA,
      sui: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_SUI,
      aptos: process.env.NEXT_PUBLIC_XEBRA_FEE_ADDRESS_APTOS,
    }),
    deadlineMs: RUN_BUDGET_MS,
    warn: (m: string) => warnings.push(m),
    log: () => {},
  });
  if (warnings.length) console.warn(`transfers record: ${warnings.join(" | ")}`);
  return NextResponse.json(record);
}
