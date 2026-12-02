import { describe, expect, it, vi } from "vitest";
import { readSuiName, suiNameProblem } from "./suins";
import { type NameService, lookupSuiName } from "./suins-lookup";

const ADDRESS = `0x${"7a".repeat(32)}`;
const NOW = Date.parse("2026-12-02T00:00:00Z");
const SOON = BigInt(NOW / 1000 + 86_400);

function service(answer: () => Promise<{ target?: string; expires?: bigint }>): NameService {
  return {
    lookupName: vi.fn(async () => {
      const { target, expires } = await answer();
      return {
        response: {
          record: {
            ...(target === undefined ? {} : { targetAddress: target }),
            ...(expires === undefined ? {} : { expirationTimestamp: { seconds: expires } }),
          },
        },
      };
    }),
  };
}
const failing = (code: string, message = code) =>
  service(async () => {
    throw Object.assign(new Error(message), { code });
  });

describe("readSuiName", () => {
  it.each([
    ["alice.sui", "alice.sui"],
    ["  Alice.SUI ", "alice.sui"],
    ["pay.alice.sui", "pay.alice.sui"],
    ["@alice", "@alice"],
    ["pay@alice", "pay@alice"],
    ["my-name.sui", "my-name.sui"],
  ])("reads %j", (input, name) => {
    expect(readSuiName(input)).toBe(name);
  });

  it.each([
    "",
    "alice",
    ".sui",
    "alice.eth",
    "al ice.sui",
    "-alice.sui",
    "alice..sui",
    "@",
    "a@b@c",
    ADDRESS,
    "https://alice.sui",
  ])("refuses %j", (input) => {
    expect(readSuiName(input)).toBeNull();
  });
});

describe("lookupSuiName", () => {
  const look = (s: NameService) => lookupSuiName("alice.sui", s, NOW);

  it("answers with the address the name points to, in lower case", async () => {
    const s = service(async () => ({ target: `0x${"7A".repeat(32)}`, expires: SOON }));
    expect(await look(s)).toEqual({ status: "found", address: ADDRESS });
  });

  it("takes a subname with no expiry of its own", async () => {
    const s = service(async () => ({ target: ADDRESS, expires: 0n }));
    expect((await look(s)).status).toBe("found");
  });

  it("refuses an expired name even though the record still points somewhere", async () => {
    const s = service(async () => ({ target: ADDRESS, expires: BigInt(NOW / 1000 - 1) }));
    expect(await look(s)).toEqual({ status: "expired" });
  });

  it("says a name with no address has none", async () => {
    expect(await look(service(async () => ({ expires: SOON })))).toEqual({ status: "no_address" });
  });

  it.each([`0x${"0".repeat(64)}`, "0x1234", "nonsense"])(
    "never answers with %j",
    async (target) => {
      expect(await look(service(async () => ({ target, expires: SOON })))).toEqual({
        status: "no_address",
      });
    },
  );

  it.each(["NOT_FOUND", "INVALID_ARGUMENT"])("reads %s as no such name", async (code) => {
    expect(await look(failing(code))).toEqual({ status: "not_found" });
  });

  it("reads the node's expiry refusal as expired", async () => {
    expect(await look(failing("RESOURCE_EXHAUSTED", "Name%20has%20expired"))).toEqual({
      status: "expired",
    });
  });

  it("does not call a failed lookup a missing name", async () => {
    const s = failing("INTERNAL", "fetch failed");
    expect(await look(s)).toEqual({ status: "unavailable" });
    expect(s.lookupName).toHaveBeenCalledTimes(2);
  });

  it("tries once more after a dropped request", async () => {
    let calls = 0;
    const s = service(async () => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error("fetch failed"), { code: "INTERNAL" });
      return { target: ADDRESS, expires: SOON };
    });
    expect((await look(s)).status).toBe("found");
  });
});

describe("suiNameProblem", () => {
  it("names the name in every refusal", () => {
    for (const status of ["not_found", "no_address", "expired", "unavailable"] as const) {
      expect(suiNameProblem(status, "alice.sui")).toContain("alice.sui");
    }
  });
});
