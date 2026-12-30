import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireSecret } from "./auth";

/**
 * Saved receivers, kept for a wallet so they follow it to another device.
 *
 * A row is unreadable here: `blob` is encrypted in the browser with a key that comes from the
 * wallet's signature and is never sent. `idHash` is a hash of an id from the same signature, so the
 * table says neither whose list it is nor who is on it, and a copy of the table lets nobody change
 * one. `rev` rises with each write and `born` marks the row, so two devices never overwrite each
 * other unseen, and a list deleted and started again is not taken for the old one.
 */

const found = v.object({ blob: v.string(), rev: v.number(), born: v.number() });

export const get = query({
  args: { secret: v.string(), idHash: v.string() },
  returns: v.union(v.null(), found),
  handler: async (ctx, { secret, idHash }) => {
    requireSecret(secret);
    const row = await ctx.db
      .query("savedReceivers")
      .withIndex("by_id_hash", (q) => q.eq("idHash", idHash))
      .unique();
    return row ? { blob: row.blob, rev: row.rev, born: row.born } : null;
  },
});

/**
 * Writes the list if nothing changed since the caller read it: `base` is the row it read, or null
 * for a first save. Otherwise writes nothing and returns what is there now.
 */
export const put = mutation({
  args: {
    secret: v.string(),
    idHash: v.string(),
    blob: v.string(),
    base: v.union(v.null(), v.object({ rev: v.number(), born: v.number() })),
  },
  returns: v.object({ saved: v.boolean(), row: v.union(v.null(), found) }),
  handler: async (ctx, { secret, idHash, blob, base }) => {
    requireSecret(secret);
    const row = await ctx.db
      .query("savedReceivers")
      .withIndex("by_id_hash", (q) => q.eq("idHash", idHash))
      .unique();
    const now = Date.now();
    if (!row) {
      if (base) return { saved: false, row: null };
      await ctx.db.insert("savedReceivers", { idHash, blob, rev: 1, born: now, updatedAt: now });
      return { saved: true, row: { blob, rev: 1, born: now } };
    }
    if (!base || base.rev !== row.rev || base.born !== row.born) {
      return { saved: false, row: { blob: row.blob, rev: row.rev, born: row.born } };
    }
    const rev = row.rev + 1;
    await ctx.db.patch(row._id, { blob, rev, updatedAt: now });
    return { saved: true, row: { blob, rev, born: row.born } };
  },
});

export const remove = mutation({
  args: { secret: v.string(), idHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { secret, idHash }) => {
    requireSecret(secret);
    const row = await ctx.db
      .query("savedReceivers")
      .withIndex("by_id_hash", (q) => q.eq("idHash", idHash))
      .unique();
    if (row) await ctx.db.delete(row._id);
    return null;
  },
});
