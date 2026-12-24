/**
 * Deploys the batch router and its own copy of the bridge contract to Stellar testnet:
 *
 *   pnpm --filter @xebra/arrive deploy:batch
 *
 * Both run code already on testnet, named by hash: the bridge is byte for byte the one on mainnet
 * (deployments/mainnet.json, cctpWrapperV2), the router is contracts/stellar-batch-router. The admin is
 * a throwaway key that is not kept, so nobody can change these copies. Run it again, and put the ids it
 * prints in deployments/testnet.json, if Circle's testnet fees outgrow the caps below.
 */
import { createHash } from "node:crypto";
import { Keypair, contract, rpc } from "@stellar/stellar-sdk";
import { STELLAR } from "../src/lib/config.js";
import { friendbot } from "../src/lib/stellar.js";
import { CHAINS } from "../src/payments.js";

const WRAPPER_WASM = "b5227c305b916c80a81d675dd8fbd8103e7d62e91c501e044ec93e365e686cd8";

const admin = Keypair.random();
await friendbot(admin.publicKey());
const who = admin.publicKey();
const options = {
  rpcUrl: STELLAR.rpc,
  networkPassphrase: STELLAR.passphrase,
  publicKey: who,
  ...contract.basicNodeSigner(admin, STELLAR.passphrase),
};

async function deploy(wasmHash: string, args: object): Promise<string> {
  const tx = await contract.Client.deploy(args as never, { ...options, wasmHash, format: "hex" });
  const { result } = await tx.signAndSend();
  return result.options.contractId;
}

const server = new rpc.Server(STELLAR.rpc);
const routerWasm = createHash("sha256")
  .update(await server.getContractWasmByContractId(STELLAR.batchRouter))
  .digest("hex");

const wrapper = await deploy(WRAPPER_WASM, {
  usdc: STELLAR.usdc,
  token_messenger: STELLAR.tokenMessenger,
  admin: who,
  pauser: who,
  fee_recipient: STELLAR.reader,
  // Mainnet prices: 0.01%, at least 0.01 USDC, plus what Circle asks to deliver.
  params: {
    fee_bps: 1,
    min_fee: 100_000n,
    account_fee: 0n,
    min_transfer: 10_000_000n,
    max_transfer: 100_000_000_000_000n,
    max_cctp_fee_bps: 20,
  },
  domains: Object.values(CHAINS).map(({ domain }) => ({
    domain,
    evm_style: true,
    forward: true,
    max_forward_fee: 10_000_000n, // 1 USDC
    account_creation: false,
    max_forward_fee_new_account: 0n,
  })),
});
console.log("wrapper", wrapper);
console.log("router ", await deploy(routerWasm, { wrapper }), "wasm", routerWasm);
