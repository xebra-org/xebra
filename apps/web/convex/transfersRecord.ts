import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, query } from "./_generated/server";

/**
 * The public record of Xebra's transfers: where it is kept and what keeps it current.
 *
 * Convex holds the record as one JSON file in its file storage (a row per transfer would add
 * nothing: the record is read and rewritten whole, and a file has no size limit that a growing
 * list would hit). Every 20 minutes `refresh` (scheduled in `crons.ts`) sends the stored record to
 * the site's `/api/internal/transfers-record`, which reads whatever is new from the chains and sends
 * the record back. The chain libraries live there, not here: Convex bundles every function into one
 * deploy, and a chain library that fails to bundle would stop the API-key and rate-limit functions
 * from deploying too.
 *
 * The record is public data (`/transfers` shows it), so `latest` takes no secret. `refresh` is
 * internal: only the cron can call it.
 *
 * Needs on this deployment: `XEBRA_API_SECRET` (already set, shared with the web app) and
 * optionally `XEBRA_SITE_URL` (default https://xebra.exchange).
 */

/**
 * The record as the old GitHub job left it, used once: the first `refresh` starts from this, so it
 * continues from the old cursors. Starting from nothing would read Arc's whole history and the
 * relayers' whole Horizon history in one run, which does not fit in one.
 */
const SEED_URL = "https://raw.githubusercontent.com/xebra-org/xebra/proof-data/transfers.json";

/** The site answers within its own 300 s limit; give up a little after. */
const SITE_TIMEOUT_MS = 290_000;

const KEY = "main";

/** The stored record's link and when it was written; `null` before the first refresh. */
export const latest = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db
      .query("transfersRecord")
      .withIndex("by_key", (q) => q.eq("key", KEY))
      .unique();
    if (!row) return null;
    const url = await ctx.storage.getUrl(row.storageId);
    return url ? { url, updatedAt: row.updatedAt, transfers: row.transfers } : null;
  },
});

export const current = internalQuery({
  args: {},
  handler: async (ctx) =>
    await ctx.db
      .query("transfersRecord")
      .withIndex("by_key", (q) => q.eq("key", KEY))
      .unique(),
});

/** Points the record at its new file and deletes the old one. */
export const save = internalMutation({
  args: { storageId: v.id("_storage"), updatedAt: v.string(), transfers: v.number() },
  handler: async (ctx, { storageId, updatedAt, transfers }) => {
    const row = await ctx.db
      .query("transfersRecord")
      .withIndex("by_key", (q) => q.eq("key", KEY))
      .unique();
    if (row) {
      await ctx.db.patch(row._id, { storageId, updatedAt, transfers });
      await ctx.storage.delete(row.storageId);
    } else {
      await ctx.db.insert("transfersRecord", { key: KEY, storageId, updatedAt, transfers });
    }
  },
});

/** A record this job can continue from: a list of rows and a set of cursors. */
export function isRecord(x: unknown): x is {
  updatedAt: string;
  cursors: Record<string, string>;
  transfers: unknown[];
} {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.updatedAt === "string" &&
    Array.isArray(r.transfers) &&
    !!r.cursors &&
    typeof r.cursors === "object"
  );
}

export const refresh = internalAction({
  args: {},
  handler: async (ctx) => {
    const secret = process.env.XEBRA_API_SECRET;
    // Refuse when unset: the site refuses an unauthenticated run, and there is nothing to try.
    if (!secret)
      throw new Error("transfers record: XEBRA_API_SECRET is not set on this deployment");
    const site = (process.env.XEBRA_SITE_URL ?? "https://xebra.exchange").replace(/\/+$/, "");

    // Where this run continues from: the stored record, or, once, the old GitHub copy.
    const row = await ctx.runQuery(internal.transfersRecord.current, {});
    let previous: unknown;
    if (row) {
      const file = await ctx.storage.get(row.storageId);
      if (!file) throw new Error("transfers record: the stored file is missing");
      previous = JSON.parse(await file.text());
    } else {
      const seed = await fetch(SEED_URL);
      if (!seed.ok) throw new Error(`transfers record: the starting copy answered ${seed.status}`);
      previous = await seed.json();
    }
    if (!isRecord(previous))
      throw new Error("transfers record: the record to continue from is malformed");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SITE_TIMEOUT_MS);
    let next: unknown;
    try {
      const res = await fetch(`${site}/api/internal/transfers-record`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
        body: JSON.stringify({ record: previous }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`transfers record: the site answered ${res.status}`);
      next = await res.json();
    } finally {
      clearTimeout(timer);
    }
    // Never replace a good record with something that is not one.
    if (!isRecord(next)) throw new Error("transfers record: the site's answer is not a record");

    const storageId = await ctx.storage.store(
      new Blob([JSON.stringify(next)], { type: "application/json" }),
    );
    await ctx.runMutation(internal.transfersRecord.save, {
      storageId,
      updatedAt: next.updatedAt,
      transfers: next.transfers.length,
    });
  },
});
