import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Beneficiary, readBeneficiaries, remember, writeBeneficiaries } from "./beneficiaries";
import {
  deleteCopy,
  hasUnsaved,
  keepWithWallet,
  mergeLists,
  readSync,
  stopHere,
  syncBehind,
  syncReceivers,
} from "./receiver-sync";
import { deriveVault, seal, unseal } from "./receiver-vault";

const A = "0x1111111111111111111111111111111111111111";
const B = "0x2222222222222222222222222222222222222222";
const C = "0x3333333333333333333333333333333333333333";
const row = (address: string, name: string, lastUsedAt = 1): Beneficiary => ({
  id: `${address.slice(2, 4)}-${name}`,
  name,
  address,
  family: "evm",
  lastUsedAt,
});
const names = () => readBeneficiaries().map((b) => b.name);

/** Two browsers, each with its own storage, and one server between them. */
const devices: Record<string, Map<string, string>> = {};
let device = new Map<string, string>();
const on = (name: string) => {
  devices[name] ??= new Map();
  device = devices[name];
};
interface Row {
  blob: string;
  rev: number;
  born: number;
}
let server: Map<string, Row>;
let born = 0;
let online = true;
let beforePut: (() => void) | null = null;

const reply = (status: number, r: Row | null) => Response.json({ row: r }, { status });
const fakeFetch = async (_url: string, init: RequestInit) => {
  if (!online) throw new TypeError("Failed to fetch");
  const id = (init.headers as Record<string, string>).authorization as string;
  const now = server.get(id) ?? null;
  if (init.method === "GET") return reply(200, now);
  if (init.method === "DELETE") {
    server.delete(id);
    return reply(200, null);
  }
  const hook = beforePut;
  beforePut = null;
  hook?.();
  const at = server.get(id) ?? null;
  const { blob, base } = JSON.parse(init.body as string) as { blob: string; base: Row | null };
  if ((at?.rev ?? null) !== (base?.rev ?? null) || (at?.born ?? null) !== (base?.born ?? null))
    return reply(409, at);
  const next = { blob, rev: (at?.rev ?? 0) + 1, born: at?.born ?? ++born };
  server.set(id, next);
  return reply(200, next);
};

const signature = (n: number) => new Uint8Array(64).fill(n);
const vault = (n = 1) => deriveVault("evm", A, signature(n));

beforeEach(() => {
  for (const k of Object.keys(devices)) delete devices[k];
  server = new Map();
  online = true;
  beforePut = null;
  on("phone");
  vi.stubGlobal("fetch", fakeFetch);
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => device.get(k) ?? null,
      setItem: (k: string, v: string) => void device.set(k, v),
      removeItem: (k: string) => void device.delete(k),
    },
    dispatchEvent: () => true,
  });
  stopHere();
});

describe("the vault", () => {
  it("opens the same list from the same signature, and nothing from another", async () => {
    const [a, again, other] = [await vault(), await vault(), await vault(2)];
    expect(again).toEqual(a);
    expect(other.id).not.toBe(a.id);
    expect(a.key).not.toBe(a.id);
    const blob = await seal(a.key, "hello");
    expect(await unseal(again.key, blob)).toBe("hello");
    await expect(unseal(other.key, blob)).rejects.toThrow();
  });

  it("keeps finding lists saved by earlier versions", async () => {
    // Frozen: if this changes, everyone's saved list is lost to them.
    expect((await vault()).id).toMatchInlineSnapshot(
      `"09b6fcb821f7a979dfd61c2853748bb4b5c68d17fbe451d1a81e534a5580593c"`,
    );
  });
});

describe("merging", () => {
  it("joins two lists that never met, and keeps a name over none", () => {
    const out = mergeLists(null, [row(A, "Ada", 5), row(B, "", 2)], [row(B, "Bo", 9)]);
    expect(out.map((b) => [b.name, b.lastUsedAt])).toEqual([
      ["Bo", 9],
      ["Ada", 5],
    ]);
  });

  it("tells a removal from an addition by the list both last had", () => {
    const base = [row(A, "Ada"), row(B, "Bo")];
    expect(mergeLists(base, [row(A, "Ada")], [...base, row(C, "Cy")]).map((b) => b.name)).toEqual([
      "Ada",
      "Cy",
    ]);
  });

  it("keeps a receiver removed on one side but renamed since on the other", () => {
    expect(mergeLists([row(A, "Ada")], [], [row(A, "Ada L")]).map((b) => b.name)).toEqual([
      "Ada L",
    ]);
  });
});

describe("keeping receivers with a wallet", () => {
  it("brings the list to another device, and later changes both ways", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    await keepWithWallet(await vault());

    on("laptop");
    expect(names()).toEqual([]);
    await keepWithWallet(await vault());
    expect(names()).toEqual(["Ada"]);
    writeBeneficiaries([...readBeneficiaries(), row(B, "Bo", 0)]);
    expect(hasUnsaved()).toBe(true);
    await syncReceivers();
    expect(hasUnsaved()).toBe(false);

    on("phone");
    writeBeneficiaries(readBeneficiaries().filter((b) => b.name !== "Ada"));
    await syncReceivers();
    expect(names()).toEqual(["Bo"]);

    on("laptop");
    await syncReceivers();
    expect(names()).toEqual(["Bo"]);
  });

  it("sends nothing readable to the server", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    const v = await vault();
    await keepWithWallet(v);
    const [[token, saved]] = [...server] as [[string, Row]];
    expect(token).toBe(`Bearer ${v.id}`);
    expect(atob(saved.blob)).not.toContain("Ada");
    expect(JSON.stringify([token, saved])).not.toContain(v.key);
  });

  it("does not lose a change another device saved in between", async () => {
    await keepWithWallet(await vault());
    const [id] = [...server.keys()] as [string];
    writeBeneficiaries([row(A, "Ada")]);
    const other = await seal((await vault()).key, JSON.stringify([row(B, "Bo")]));
    beforePut = () => {
      const at = server.get(id) as Row;
      server.set(id, { ...at, blob: other, rev: at.rev + 1 });
    };
    await syncReceivers();
    expect(names().sort()).toEqual(["Ada", "Bo"]);
  });

  it("keeps a name typed while a save is on its way", async () => {
    await keepWithWallet(await vault());
    writeBeneficiaries([row(A, "Ada")]);
    beforePut = () => writeBeneficiaries([...readBeneficiaries(), row(B, "Bo")]);
    await syncReceivers();
    expect(names().sort()).toEqual(["Ada", "Bo"]);
    expect(hasUnsaved()).toBe(true);
  });

  it("neither uses nor replaces a list someone changed on the server", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    await keepWithWallet(await vault());
    const [id, saved] = [...server][0] as [string, Row];
    const forged = {
      ...saved,
      blob: await seal((await vault(9)).key, JSON.stringify([row(C, "Ada")])),
      rev: 7,
    };
    server.set(id, forged);
    await expect(syncReceivers()).rejects.toThrow();
    expect(syncBehind()).toBe(true);
    expect(readBeneficiaries().map((b) => b.address)).toEqual([A]);
    expect(server.get(id)).toEqual(forged);
  });

  it("never mixes two wallets' lists", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    await keepWithWallet(await vault(1));
    await keepWithWallet(await vault(2));
    expect(names()).toEqual([]);
    writeBeneficiaries([row(B, "Bo")]);
    await keepWithWallet(await vault(1));
    expect(names()).toEqual(["Ada"]);
    await keepWithWallet(await vault(2));
    expect(names()).toEqual(["Bo"]);
  });

  it("changes nothing when it cannot reach the server", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    online = false;
    await expect(keepWithWallet(await vault())).rejects.toThrow();
    expect(readSync()).toBeNull();
    expect(names()).toEqual(["Ada"]);

    online = true;
    await keepWithWallet(await vault(1));
    online = false;
    await expect(keepWithWallet(await vault(2))).rejects.toThrow();
    expect(readSync()?.vault.id).toBe((await vault(1)).id);
    expect(names()).toEqual(["Ada"]);
  });

  it("deletes the copy, keeps the names, and stops other devices", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    await keepWithWallet(await vault());
    on("laptop");
    await keepWithWallet(await vault());
    await deleteCopy();
    expect(server.size).toBe(0);
    expect(names()).toEqual(["Ada"]);

    on("phone");
    await syncReceivers();
    expect(readSync()).toBeNull();
    expect(names()).toEqual(["Ada"]);
    expect(server.size).toBe(0);
  });

  it("does not take a list started again for the one deleted", async () => {
    writeBeneficiaries([row(A, "Ada")]);
    await keepWithWallet(await vault());
    on("laptop");
    await keepWithWallet(await vault());
    await deleteCopy();
    writeBeneficiaries([row(B, "Bo")]);
    await keepWithWallet(await vault());
    on("phone");
    await syncReceivers();
    expect(names().sort()).toEqual(["Ada", "Bo"]);
  });

  it("does nothing on a device that keeps no list with a wallet", async () => {
    writeBeneficiaries(remember([], { family: "evm", address: A, now: 1, name: "Ada" }));
    await syncReceivers();
    expect(server.size).toBe(0);
    expect(hasUnsaved()).toBe(false);
  });
});
