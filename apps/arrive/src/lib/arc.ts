import { type ArrivalBurnArgs, buildArrivalBurn } from "@xebra/sdk/arrival";
import {
  type Hex,
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ARC, STELLAR } from "./config.js";

const chain = defineChain({
  id: ARC.id,
  name: "Arc testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC.rpc] } },
});
const client = createPublicClient({ chain, transport: http() });

const usdcAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
]);
const messengerAbi = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

/** USDC on Arc, 6 decimals. */
export const arcUsdc = (address: Hex) =>
  client.readContract({
    address: ARC.usdc,
    abi: usdcAbi,
    functionName: "balanceOf",
    args: [address],
  });

/** Xebra's inbound price: 0.01% plus 0.01 USDC, in Stellar's 7 decimals. */
export const arrivalFee = (amount: bigint) => amount / 1000n + 100_000n;

export function arrivalBurn(p: {
  beneficiary: string;
  amount: bigint;
  minShares: bigint;
}): ArrivalBurnArgs {
  return buildArrivalBurn({
    arrival: STELLAR.arrival,
    usdc: STELLAR.usdc,
    beneficiary: p.beneficiary,
    fee: arrivalFee(p.amount),
    deposit: { adapter: STELLAR.adapter, minShares: p.minShares },
    amount: p.amount,
    burnToken: ARC.usdc,
  });
}

/** Approves Circle's contract, then burns. Returns the burn's transaction hash. */
export async function burnOnArc(key: Hex, args: ArrivalBurnArgs): Promise<Hex> {
  const wallet = createWalletClient({
    account: privateKeyToAccount(key),
    chain,
    transport: http(),
  });
  const landed = async (hash: Hex) => {
    const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90_000 });
    if (receipt.status !== "success") throw new Error("Arc testnet refused the transfer.");
    return hash;
  };
  await landed(
    await wallet.writeContract({
      address: ARC.usdc,
      abi: usdcAbi,
      functionName: "approve",
      args: [ARC.tokenMessenger, args[0]],
    }),
  );
  return landed(
    await wallet.writeContract({
      address: ARC.tokenMessenger,
      abi: messengerAbi,
      functionName: "depositForBurnWithHook",
      args,
    }),
  );
}
