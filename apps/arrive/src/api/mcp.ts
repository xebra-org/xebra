/**
 * The same deposits for an AI assistant, over MCP. An assistant can price a deposit, hand a person a
 * link and report how it went. It cannot approve anything: the person signs on the page.
 */
import {
  type Server,
  type Tool,
  type ToolResult,
  toolError,
  toolOk,
} from "../../../web/lib/mcp/protocol.js";
import { type Deposits, Problem, VAULTS } from "./deposits.js";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

const AMOUNT = {
  type: "string",
  description: "USDC to deposit, from 1 to 100, as text with at most 6 decimals, e.g. '5'.",
};
const VAULT = {
  type: "string",
  description: "Vault id from list_vaults. Leave out to use the only one.",
};

const SAYS = {
  not_found: "Arc testnet does not know that transaction. Check the hash.",
  waiting_for_circle: "Sent on Arc. Circle has not signed it yet; that takes a few seconds.",
  ready_to_finish:
    "Circle signed it and it has not arrived yet. The page finishes it on its own; an app can call POST /v1/deposits/arc/{tx}/finish.",
  deposited: "Done: the USDC arrived on Stellar and went into the vault in one transaction.",
  delivered_as_usdc: "Done, as plain USDC: the beneficiary chose to take it without the vault.",
} as const;

export function buildServer(deposits: Deposits, origin: string): Server {
  const answer = async (run: () => Promise<ToolResult>): Promise<ToolResult> => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof Problem) return toolError(e.message);
      throw e;
    }
  };
  const tool = (
    name: string,
    title: string,
    description: string,
    properties: Record<string, unknown>,
    required: string[],
    run: (args: Record<string, unknown>) => Promise<ToolResult>,
  ): Tool => ({
    name,
    title,
    description,
    inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: READ_ONLY,
    run: (args) => answer(() => run(args)),
  });

  return {
    info: { name: "xebra-arrive-testnet", title: "Xebra deposits (testnet)", version: "0.1.0" },
    instructions:
      "Deposit test USDC from Arc testnet into a Stellar testnet vault. The USDC arrives on Stellar and goes into the vault in one transaction, or nothing happens. This is TESTNET: the money is not real and the vault earns nothing; say so. Use quote_deposit to price it, then create_deposit_link and give the person the link. They check the amount and the address and approve it themselves; you cannot, and no tool here signs or sends anything. When they give you the Arc transaction hash, get_deposit_status says how it went.",
    tools: [
      tool(
        "list_vaults",
        "List vaults",
        "The Stellar testnet vaults a deposit can go into.",
        {},
        [],
        async () =>
          toolOk(VAULTS.map((v) => `${v.id}: ${v.name}. ${v.note} ${v.contract}`).join("\n"), {
            vaults: VAULTS.map(({ id, name, contract, note }) => ({ id, name, contract, note })),
          }),
      ),
      tool(
        "quote_deposit",
        "Price a deposit",
        "What a deposit from Arc testnet costs and how many vault shares it gives. Nothing is sent.",
        { amount: AMOUNT, vault: VAULT },
        ["amount"],
        async (args) => {
          const q = await deposits.quote(args);
          return toolOk(
            `${q.amount} test USDC from Arc: Xebra's fee is ${q.fee}, ${q.deposited} goes into the vault for about ${q.expectedShares} shares, never fewer than ${q.minShares}. The network fee on Arc is extra.`,
            { ...q },
          );
        },
      ),
      tool(
        "create_deposit_link",
        "Create a link to approve a deposit",
        "A link to a page with the deposit filled in. The person checks it and approves it there. The link cannot move money by itself.",
        {
          amount: AMOUNT,
          vault: VAULT,
          beneficiary: {
            type: "string",
            description:
              "Stellar account (G...) that will hold the vault shares. Leave out and the page makes a test account.",
          },
        },
        ["amount"],
        async (args) => {
          const { quote, beneficiary, link } = await deposits.createLink(args, origin);
          return toolOk(
            `Open this link to check and approve the deposit: ${link}\nIt puts ${quote.deposited} of ${quote.amount} test USDC into the vault${beneficiary ? ` for ${beneficiary}. Check that address on the page` : ""}. No wallet or money is needed: the page can get test USDC.`,
            { link, ...quote, ...(beneficiary ? { beneficiary } : {}) },
          );
        },
      ),
      tool(
        "get_deposit_status",
        "Check a deposit",
        "How a deposit is getting on, from the Arc transaction hash of the send.",
        {
          tx: {
            type: "string",
            description: "Arc testnet transaction hash: 0x and 64 characters.",
          },
        },
        ["tx"],
        async (args) => {
          const s = await deposits.status(args.tx);
          const got = s.shares ? ` ${s.shares} shares for ${s.beneficiary}.` : "";
          return toolOk(`${SAYS[s.state]}${got}${s.arrival ? ` ${s.arrival}` : ""}`, { ...s });
        },
      ),
    ],
  };
}
