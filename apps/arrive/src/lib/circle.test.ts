import { afterEach, expect, it, vi } from "vitest";
import { deliveries } from "./circle.js";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body: unknown = {}) =>
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));
const message = (forwardState?: string, forwardTxHash?: string) => ({
  forwardState,
  forwardTxHash,
  decodedMessage: {
    destinationDomain: "6",
    decodedMessageBody: { mintRecipient: "0xAB", amount: "2900000" },
  },
});

it.each([
  [undefined, "waiting"],
  ["PENDING", "waiting"],
  ["CONFIRMED", "delivered"],
  ["COMPLETE", "delivered"],
  ["FAILED", "failed"],
])("reads Circle's %s as %s", async (state, expected) => {
  answer(200, { messages: [message(state, "0x1")] });
  expect(await deliveries("h")).toEqual([
    { domain: 6, recipient: "0xab", burned: 2_900_000n, state: expected, tx: "0x1" },
  ]);
});

it("takes a burn Circle has not seen yet as nothing to report, and an outage as an error", async () => {
  answer(404);
  expect(await deliveries("h")).toEqual([]);
  answer(500);
  await expect(deliveries("h")).rejects.toThrow("Circle did not answer");
});
