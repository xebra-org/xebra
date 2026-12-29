import {
  type Beneficiary,
  MAX_BENEFICIARIES,
  keyOf,
  parseStored,
  readBeneficiaries,
  writeBeneficiaries,
} from "./beneficiaries";
import { type VaultKeys, seal, unseal } from "./receiver-vault";

/**
 * Keeps this device's saved receivers the same as the ones kept with a wallet.
 *
 * The page always reads the local list; this copies changes both ways behind it, so nothing waits
 * on the network and everything works offline. One wallet at a time: moving to another wallet first
 * saves the current list with its own wallet, then replaces it, so two people's lists never mix.
 *
 * Changes are merged against the list both sides last agreed on (`base`): that is what tells a
 * receiver removed on one device from one just added on the other.
 */

export const SYNC_KEY = "xebra.receiver-sync.v1";
export const SYNC_EVENT = "xebra-receiver-sync";
const API = "/api/saved-receivers";
const ATTEMPTS = 4;

interface Base {
  rev: number;
  born: number;
  list: Beneficiary[];
}
interface SyncState {
  vault: VaultKeys;
  base: Base | null;
}
interface Row {
  blob: string;
  rev: number;
  born: number;
}

export function readSync(): SyncState | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(SYNC_KEY) ?? "null") as SyncState | null;
    return s?.vault?.id && s.vault.key ? s : null;
  } catch {
    return null;
  }
}

function writeSync(state: SyncState | null): void {
  if (state) window.localStorage.setItem(SYNC_KEY, JSON.stringify(state));
  else window.localStorage.removeItem(SYNC_KEY);
  window.dispatchEvent(new Event(SYNC_EVENT));
}

let behind = false;
/** Whether the last attempt to save failed. */
export const syncBehind = () => behind;
function setBehind(value: boolean): void {
  if (behind === value) return;
  behind = value;
  window.dispatchEvent(new Event(SYNC_EVENT));
}

const keyed = (list: readonly Beneficiary[]) =>
  new Map(list.map((b) => [keyOf(b.family, b.address), b]));
const changed = (row: Beneficiary, base: Beneficiary) =>
  row.name !== base.name || row.lastUsedAt !== base.lastUsedAt;

/** Three-way merge. With no `base` nothing is known to be removed, so the two lists are joined. */
export function mergeLists(
  base: readonly Beneficiary[] | null,
  local: readonly Beneficiary[],
  remote: readonly Beneficiary[],
): Beneficiary[] {
  const [b, l, r] = [keyed(base ?? []), keyed(local), keyed(remote)];
  const out: Beneficiary[] = [];
  for (const key of new Set([...r.keys(), ...l.keys()])) {
    const [was, mine, theirs] = [b.get(key), l.get(key), r.get(key)];
    if (mine && theirs) {
      const renamedHere = mine.name !== (was?.name ?? "");
      out.push({
        ...theirs,
        name: renamedHere ? mine.name : theirs.name,
        lastUsedAt: Math.max(mine.lastUsedAt, theirs.lastUsedAt),
      });
      continue;
    }
    // On one side only: new there, or removed on the other. A removal gives way to a later change.
    const one = mine ?? theirs;
    if (one && (!was || changed(one, was))) out.push(one);
  }
  return out.sort((x, y) => y.lastUsedAt - x.lastUsedAt).slice(0, MAX_BENEFICIARIES);
}

const text = (list: readonly Beneficiary[]) =>
  JSON.stringify(
    [...list]
      .sort((x, y) => keyOf(x.family, x.address).localeCompare(keyOf(y.family, y.address)))
      .map((b) => [b.id, b.family, b.address, b.name, b.lastUsedAt]),
  );
export const sameList = (x: readonly Beneficiary[], y: readonly Beneficiary[]) =>
  text(x) === text(y);

async function call(
  vault: VaultKeys,
  method: "GET" | "PUT" | "DELETE",
  body?: unknown,
): Promise<{ conflict: boolean; row: Row | null }> {
  const res = await fetch(API, {
    method,
    headers: {
      authorization: `Bearer ${vault.id}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok && res.status !== 409) throw new Error(`saved receivers: ${res.status}`);
  const { row } = (await res.json()) as { row: Row | null };
  return { conflict: res.status === 409, row };
}

async function run(): Promise<void> {
  const start = readSync();
  if (!start) return;
  const { vault } = start;
  // The person may stop or change wallet while a request is out: then its answer is dropped.
  const current = () => {
    const now = readSync();
    return now?.vault.id === vault.id ? now : null;
  };

  let { row } = await call(vault, "GET");
  for (let i = 0; i < ATTEMPTS; i++) {
    const state = current();
    if (!state) return;
    if (!row && state.base) {
      // Deleted from another device: stop here too, and leave the names on this one.
      writeSync(null);
      return;
    }
    // Throws if the list was changed by anyone without the key; it is then neither used nor replaced.
    const remote = row ? parseStored(await unseal(vault.key, row.blob)) : [];
    const base = row && state.base?.born === row.born ? state.base.list : null;
    const local = readBeneficiaries();
    const merged = mergeLists(base, local, remote);

    let saved = row;
    if (!row || !sameList(merged, remote)) {
      const put = await call(vault, "PUT", {
        blob: await seal(vault.key, JSON.stringify(merged)),
        base: row ? { rev: row.rev, born: row.born } : null,
      });
      if (put.conflict) {
        row = put.row;
        continue;
      }
      saved = put.row;
    }
    if (!saved || !current()) return;
    // Anything typed while the request was out stays, and goes up on the next run.
    const next = mergeLists(local, readBeneficiaries(), merged);
    writeSync({ vault, base: { rev: saved.rev, born: saved.born, list: merged } });
    if (!sameList(next, readBeneficiaries())) writeBeneficiaries(next);
    return;
  }
  throw new Error("saved receivers: the list kept changing");
}

let running: Promise<void> | null = null;
/** Syncs now, or joins the sync in progress. Throws when it could not. */
export function syncReceivers(): Promise<void> {
  running ??= run()
    .then(
      () => setBehind(false),
      (err) => {
        if (readSync()) setBehind(true);
        throw err;
      },
    )
    .finally(() => {
      running = null;
    });
  return running;
}

/** Whether this device has changes its wallet's copy does not. */
export function hasUnsaved(): boolean {
  const s = readSync();
  return s !== null && !(s.base && sameList(s.base.list, readBeneficiaries()));
}

/** Waits out a sync that started before a change, then runs one that includes it. */
async function syncFresh(): Promise<void> {
  await running?.catch(() => undefined);
  await syncReceivers();
}

/**
 * Keeps the receivers with this wallet. Names already on the device join its list, unless they are
 * kept with another wallet, in which case they are saved there and give way. On failure everything
 * is as it was before.
 */
export async function keepWithWallet(vault: VaultKeys): Promise<void> {
  const before = readSync();
  const moving = before !== null && before.vault.id !== vault.id;
  if (moving) await syncFresh();
  const [state, list] = [readSync(), readBeneficiaries()];
  if (moving && state) writeBeneficiaries([]);
  writeSync({ vault, base: null });
  try {
    await syncFresh();
  } catch (err) {
    writeSync(state);
    if (moving && state) writeBeneficiaries(list);
    setBehind(false);
    throw err;
  }
}

/** Forgets the wallet's key on this device. The names stay, here and with the wallet. */
export function stopHere(): void {
  writeSync(null);
  setBehind(false);
}

/** Deletes the copy on our server. The names stay on this device, and other devices stop too. */
export async function deleteCopy(): Promise<void> {
  await running?.catch(() => undefined);
  const s = readSync();
  if (!s) return;
  await call(s.vault, "DELETE");
  stopHere();
}
