import { StrKey } from "@stellar/stellar-base";
import { decodeFunctionData } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { arrivalBurn, messengerAbi, usdcAbi } from "../lib/arc.js";
import { ARC, STELLAR } from "../lib/config.js";
import { type Arrival, Refused } from "../lib/stellar.js";
import { type Networks, createDeposits } from "./deposits.js";
import { createHandler } from "./http.js";

const G = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const TX = `0x${"ab".repeat(32)}`;
const SITE = "https://arrive.example";

/** Circle's message for a burn this service builds (MessageV2 around BurnMessageV2). */
function message(over: { arrival?: string } = {}): Uint8Array {
  const args = arrivalBurn({ beneficiary: G, amount: 2_000_000n, minShares: 1n });
  const contract = StrKey.decodeContract(over.arrival ?? STELLAR.arrival);
  const head = Buffer.alloc(148);
  head.writeUInt32BE(1, 0);
  head.writeUInt32BE(ARC.domain, 4);
  head.writeUInt32BE(STELLAR.domain, 8);
  StrKey.decodeContract(STELLAR.tokenMessenger).copy(head, 76);
  contract.copy(head, 108);
  const body = Buffer.alloc(228);
  body.writeUInt32BE(1, 0);
  contract.copy(body, 36);
  body.writeUInt32BE(2_000_000, 96);
  return Buffer.concat([head, body, Buffer.from(args[7].slice(2), "hex")]);
}

const arrival: Arrival = {
  hash: "cd".repeat(32),
  beneficiary: G,
  outcome: "deposited",
  amount: 20_000_000n,
  fee: 102_000n,
  shares: 19_898_000n,
};

let networks: { [K in keyof Networks]: ReturnType<typeof vi.fn<Networks[K]>> };
let handle: ReturnType<typeof createHandler>;
beforeEach(() => {
  networks = {
    sharesFor: vi.fn(async (n: bigint) => n),
    burnedAt: vi.fn(async () => 1_000),
    attested: vi.fn(async () => ({ message: message(), attestation: new Uint8Array(1) })),
    findArrival: vi.fn(async () => arrival),
    arrive: vi.fn(async () => {}),
  };
  handle = createHandler(createDeposits(networks));
});

const get = (path: string) => handle(new Request(SITE + path));
const post = (path: string, body: unknown = {}) =>
  handle(
    new Request(SITE + path, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /v1/deposits", () => {
  it("links to the main site when asked through it", async () => {
    const res = await post("/arrive/v1/deposits", { amount: "2", beneficiary: G });
    expect((await res.json()).link).toBe(`https://xebra.exchange/arrive?amount=2&for=${G}`);
    expect((await get("/arrive/v1/vaults")).status).toBe(200);
    expect((await get("/arrivev1/vaults")).status).toBe(404);
  });

  it("returns the two transactions to sign, and a link that says the same", async () => {
    const res = await post("/v1/deposits", { amount: "2", beneficiary: G });
    expect(res.status).toBe(201);
    const { quote, steps, link } = await res.json();
    expect(quote).toEqual({
      from: "arc",
      vault: "defindex-usdc",
      amount: "2",
      fee: "0.0102",
      deposited: "1.9898",
      expectedShares: "1.9898",
      minShares: "1.950004",
    });
    expect(link).toBe(`${SITE}/?amount=2&for=${G}`);

    const [approve, burn] = steps;
    expect(approve.tx).toMatchObject({ chainId: ARC.id, to: ARC.usdc, value: "0x0" });
    expect(decodeFunctionData({ abi: usdcAbi, data: approve.tx.data }).args).toEqual([
      ARC.tokenMessenger,
      2_000_000n,
    ]);
    expect(burn.tx.to).toBe(ARC.tokenMessenger);
    expect(decodeFunctionData({ abi: messengerAbi, data: burn.tx.data }).args).toEqual(
      arrivalBurn({ beneficiary: G, amount: 2_000_000n, minShares: 19_500_040n }),
    );
  });

  it.each([
    ["a missing address", { amount: "2" }],
    ["a mistyped address", { amount: "2", beneficiary: `${G.slice(0, -1)}A` }],
    // Neither could sign to take plain USDC if the vault kept failing.
    ["a contract", { amount: "2", beneficiary: STELLAR.vault }],
    ["a number for the amount", { amount: 2, beneficiary: G }],
    ["too much", { amount: "101", beneficiary: G }],
    ["another chain", { amount: "2", beneficiary: G, from: "base" }],
    // An adapter or vault of the caller's choosing could keep the money.
    ["an unknown vault", { amount: "2", beneficiary: G, vault: STELLAR.usdc }],
    ["text that is not JSON", "{"],
    ["a list", []],
  ])("refuses %s", async (_, body) => {
    const res = await post("/v1/deposits", body);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("bad_request");
  });

  it("says so when the network cannot be read, instead of guessing a price", async () => {
    networks.sharesFor.mockRejectedValue(new Error("rpc down"));
    expect((await post("/v1/deposits/quote", { amount: "2" })).status).toBe(503);
  });
});

describe("GET /v1/deposits/arc/{tx}", () => {
  const state = async () => (await (await get(`/v1/deposits/arc/${TX}`)).json()).state;

  it("follows a deposit from the burn to the vault", async () => {
    networks.burnedAt.mockResolvedValueOnce(undefined);
    expect(await state()).toBe("not_found");
    networks.attested.mockResolvedValueOnce(undefined);
    expect(await state()).toBe("waiting_for_circle");
    networks.findArrival.mockResolvedValueOnce(undefined);
    expect(await state()).toBe("ready_to_finish");
    const res = await get(`/v1/deposits/arc/${TX}`);
    expect(await res.json()).toMatchObject({
      state: "deposited",
      beneficiary: G,
      shares: "1.9898",
      arrival: expect.stringContaining(arrival.hash),
    });
  });

  it("does not call plain USDC a deposit", async () => {
    networks.findArrival.mockResolvedValue({ ...arrival, outcome: "fallback", shares: 0n });
    const res = await get(`/v1/deposits/arc/${TX}`);
    const body = await res.json();
    expect(body).toMatchObject({ state: "delivered_as_usdc", usdc: "1.9898" });
    expect(body).not.toHaveProperty("shares");
  });

  it("refuses a transfer that is not one of these deposits", async () => {
    const other = message({ arrival: STELLAR.adapter });
    networks.attested.mockResolvedValue({ message: other, attestation: new Uint8Array(1) });
    expect((await get(`/v1/deposits/arc/${TX}`)).status).toBe(404);
    expect((await get("/v1/deposits/arc/0x12")).status).toBe(400);
  });
});

describe("POST /v1/deposits/arc/{tx}/finish", () => {
  const finish = () => post(`/v1/deposits/arc/${TX}/finish`);

  it("submits the arrival and reports it", async () => {
    networks.findArrival.mockResolvedValueOnce(undefined);
    expect(await (await finish()).json()).toMatchObject({ state: "deposited" });
    expect(networks.arrive).toHaveBeenCalledTimes(1);
  });

  it("does not submit one that has already arrived", async () => {
    expect(await (await finish()).json()).toMatchObject({ state: "deposited" });
    expect(networks.arrive).not.toHaveBeenCalled();
  });

  it("reports the arrival when somebody else was faster", async () => {
    networks.findArrival.mockResolvedValueOnce(undefined);
    networks.arrive.mockRejectedValue(new Error("nonce used"));
    expect(await (await finish()).json()).toMatchObject({ state: "deposited" });
  });

  it("tells a vault that refused from a network that failed", async () => {
    networks.findArrival.mockResolvedValue(undefined);
    networks.arrive.mockRejectedValue(new Refused("Error(Contract, #1)", ["deposit"]));
    const refused = await finish();
    expect(refused.status).toBe(409);
    expect((await refused.json()).error.code).toBe("vault_refused");
    networks.arrive.mockRejectedValue(new Error("timeout"));
    expect((await finish()).status).toBe(503);
  });

  it("waits for Circle", async () => {
    networks.attested.mockResolvedValue(undefined);
    expect((await finish()).status).toBe(409);
  });
});

describe("POST /mcp", () => {
  const rpc = async (method: string, params: object = {}) =>
    (await (await post("/mcp", { jsonrpc: "2.0", id: 1, method, params })).json()).result;
  const call = (name: string, args: object) => rpc("tools/call", { name, arguments: args });

  it("offers four tools, none of which can move money", async () => {
    const { tools } = await rpc("tools/list");
    expect(tools.map((t: { name: string }) => t.name)).toEqual([
      "list_vaults",
      "quote_deposit",
      "create_deposit_link",
      "get_deposit_status",
    ]);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(true);
    await call("get_deposit_status", { tx: TX });
    await call("create_deposit_link", { amount: "5", beneficiary: G });
    expect(networks.arrive).not.toHaveBeenCalled();
  });

  it("hands the person a link to approve", async () => {
    const { structuredContent, content } = await call("create_deposit_link", {
      amount: "5",
      beneficiary: G,
    });
    expect(structuredContent.link).toBe(`${SITE}/?amount=5&for=${G}`);
    expect(content[0].text).toContain(G);
  });

  it("explains a bad request to the assistant instead of failing", async () => {
    const bad = await call("create_deposit_link", { amount: "5", beneficiary: "GABC" });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toMatch(/Stellar account address/);
  });
});

it("answers other sites, and nothing else", async () => {
  const res = await handle(new Request(`${SITE}/mcp`, { method: "OPTIONS" }));
  expect(res.status).toBe(204);
  expect(res.headers.get("access-control-allow-origin")).toBe("*");
  expect((await get("/v1/nothing")).status).toBe(404);
  expect((await post("/v1/deposits", "x".repeat(20_000))).status).toBe(400);
});
