import { StrKey } from "@stellar/stellar-base";
import { describe, expect, it } from "vitest";
import { type ArrivalBurnParams, type Hex, buildArrivalBurn, buildArrivalHook } from "./index.js";

const G = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const M = "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAABUTGI4";
const ADAPTER = "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU";
// The two contracts no burn may name as beneficiary (testnet ids).
const ARRIVAL = "CDFOFE36XO4MM6KFTPO45M5TFLYG7ISPZ5TG5XOFI4WQGYOYAMKBLHV3";
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const bytes = (hex: Hex) => Buffer.from(hex.slice(2), "hex");
const ids = { arrival: ARRIVAL, usdc: USDC };

describe("buildArrivalHook", () => {
  // The same vector is asserted by the contract (contracts/stellar-arrival/src/parse_test.rs,
  // `the_builder_vector_parses`): change the layout in one place and the other fails.
  it("builds the bytes the contract parses", () => {
    const hook = buildArrivalHook({
      ...ids,
      beneficiary: G,
      fee: 1_000_000n,
      deposit: { adapter: ADAPTER, minShares: 990_000_000n },
    });
    expect(hook).toBe(
      `0x${[
        "000000000000000000000000000000000000000000000000",
        "00000000",
        "00000038",
        "4741355a53454a594233374a5243354156434941354d4f50345248544d33333558324b47583349484f4a4150",
        "5035524533344b344b5a564e",
        "00000001",
        "2022d56e0aba64516f6e62604d296232be864ffdfb84d58613e7423cace02b28",
        "0000000000000000000000003b023380",
        "000000000000000000000000000f4240",
      ].join("")}`,
    );
  });

  it("writes numbers wider than 64 bits", () => {
    const hook = bytes(buildArrivalHook({ ...ids, beneficiary: G, fee: (1n << 100n) + 7n }));
    expect(hook.subarray(-16).toString("hex")).toBe("00000010000000000000000000000007");
  });

  it("zeroes the adapter and min_shares for plain delivery, and takes an M address", () => {
    const hook = bytes(buildArrivalHook({ ...ids, beneficiary: M, fee: 5n }));
    expect(hook.length).toBe(169);
    expect(hook.readUInt32BE(28)).toBe(69);
    expect(hook.readUInt32BE(101)).toBe(0);
    expect(hook.subarray(105, 153)).toEqual(Buffer.alloc(48));
  });

  it.each([
    ["a wrong checksum", { beneficiary: `${G.slice(0, -1)}A` }],
    ["not an address", { beneficiary: "not an address" }],
    ["a negative fee", { fee: -1n }],
    ["a fee that is not a BigInt", { fee: 1 as unknown as bigint }],
    ["a fee over i128", { fee: 1n << 127n }],
    ["an account as adapter", { deposit: { adapter: G, minShares: 0n } }],
    ["negative shares", { deposit: { adapter: ADAPTER, minShares: -1n } }],
  ])("refuses %s before anything is burned", (_, bad) => {
    expect(() => buildArrivalHook({ ...ids, beneficiary: G, fee: 0n, ...bad })).toThrow();
  });

  it("refuses a beneficiary the contract would always refuse", () => {
    for (const beneficiary of [ARRIVAL, USDC]) {
      expect(() => buildArrivalHook({ ...ids, beneficiary, fee: 0n })).toThrow(
        /could never be completed/,
      );
    }
    // Leaving either id out would switch the check off, so both are required.
    const missing = (id: string) => ({ ...ids, [id]: undefined as unknown as string });
    for (const id of ["arrival", "usdc"]) {
      expect(() => buildArrivalHook({ ...missing(id), beneficiary: G, fee: 0n })).toThrow(id);
    }
  });
});

describe("buildArrivalBurn", () => {
  const burn: ArrivalBurnParams = {
    ...ids,
    beneficiary: G,
    fee: 5n,
    amount: 1_000_000n,
    burnToken: "0x3600000000000000000000000000000000000000",
  };

  it("names the arrival contract to mint to and to complete it", () => {
    const contract = `0x${Buffer.from(StrKey.decodeContract(ARRIVAL)).toString("hex")}`;
    expect(buildArrivalBurn(burn)).toEqual([
      1_000_000n,
      27,
      contract,
      burn.burnToken,
      contract,
      0n,
      2000,
      buildArrivalHook({ ...ids, beneficiary: G, fee: 5n }),
    ]);
  });

  it("cannot build a burn that someone else could complete", () => {
    const zero = `0x${"00".repeat(32)}`;
    // With no destinationCaller anyone can mint into the contract, and it is stuck for good.
    for (const name of ["destinationCaller", "mintRecipient"]) {
      expect(() => buildArrivalBurn({ ...burn, [name]: zero } as ArrivalBurnParams)).toThrow(name);
    }
    // The all-zero contract id is a well-formed address that would mean the same thing.
    const nobody = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4";
    expect(() => buildArrivalBurn({ ...burn, arrival: nobody })).toThrow(/arrival/);
  });
});
