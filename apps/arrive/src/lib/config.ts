/**
 * Every network and address the demo touches. All of them are testnet ones and there is no switch:
 * this app cannot reach mainnet.
 */
import deployments from "../../../../deployments/testnet.json";

const { stellarArrival, stellarBatchRouter } = deployments;

export const STELLAR = {
  passphrase: "Test SDF Network ; September 2015",
  rpc: "https://soroban-testnet.stellar.org",
  horizon: "https://horizon-testnet.stellar.org",
  friendbot: "https://friendbot.stellar.org",
  domain: 27,
  usdc: stellarArrival.usdc,
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  arrival: stellarArrival.contractId,
  adapter: stellarArrival.adapter,
  vault: stellarArrival.vault,
  messageTransmitter: stellarArrival.messageTransmitter,
  tokenMessenger: stellarArrival.tokenMessengerMinter,
  batchRouter: stellarBatchRouter.contractId,
  batchWrapper: stellarBatchRouter.wrapper,
  /** Any account that exists: reads are simulated in its name and nothing is signed. */
  reader: stellarArrival.feeRecipient,
} as const;

// https://developers.circle.com/cctp/references/contract-addresses
export const ARC = {
  id: 5042002,
  rpc: "https://rpc.testnet.arc.io",
  explorer: "https://testnet.arcscan.app",
  domain: 26,
  usdc: "0x3600000000000000000000000000000000000000",
  tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
} as const;

export const IRIS = "https://iris-api-sandbox.circle.com";

export const stellarTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const stellarContract = (id: string) =>
  `https://stellar.expert/explorer/testnet/contract/${id}`;
export const arcTx = (hash: string) => `${ARC.explorer}/tx/${hash}`;
