import { OFT_DEPLOYMENTS } from "@xebra/sdk/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readCoinBalance } from "./coin-balance";

const ISSUER = "GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q";
const FAKE = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const base = {
  coin: "USDT0",
  owner: ISSUER,
  horizonUrl: "https://horizon.example",
  networkPassphrase: "Public Global Stellar Network ; September 2015",
} as const;
const line = (asset_issuer: string, balance: string) => ({
  asset_type: "credit_alphanum12",
  asset_code: "USDT0",
  asset_issuer,
  balance,
});
const answers = (body: unknown, status = 200) => {
  const f = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(body, { status }));
  vi.stubGlobal("fetch", f);
  return f;
};

afterEach(() => vi.unstubAllGlobals());

describe("readCoinBalance", () => {
  it("reads the real coin on Stellar, and drops the digit a send cannot carry", async () => {
    answers({ balances: [line(FAKE, "900.0000000"), line(ISSUER, "1.5097786")] });
    expect(await readCoinBalance({ ...base, chain: "stellar" })).toBe(1_509_778n);
  });

  it("does not count another issuer's token of the same name", async () => {
    answers({ balances: [line(FAKE, "900.0000000"), { asset_type: "native", balance: "5.0" }] });
    expect(await readCoinBalance({ ...base, chain: "stellar" })).toBe(0n);
  });

  it("reads the coin's own contract on an EVM chain", async () => {
    const f = answers({ result: `0x${2_500_000n.toString(16).padStart(64, "0")}` });
    const owner = "0x1111111111111111111111111111111111111111";
    expect(await readCoinBalance({ ...base, chain: "arbitrum", owner })).toBe(2_500_000n);
    expect(String(f.mock.calls[0]?.[1]?.body)).toContain(OFT_DEPLOYMENTS.USDT0.arbitrum?.token);
  });

  it("is null, never zero, when it cannot be read", async () => {
    answers({}, 500);
    expect(await readCoinBalance({ ...base, chain: "stellar" })).toBeNull();
    answers({ error: { message: "busy" } });
    expect(await readCoinBalance({ ...base, chain: "arbitrum" })).toBeNull();
    expect(await readCoinBalance({ ...base, chain: "solana" })).toBeNull();
  });
});
