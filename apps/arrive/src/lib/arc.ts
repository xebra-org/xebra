import { type ArrivalBurnArgs, buildArrivalBurn } from "@xebra/sdk/arrival";
import {
  type Account,
  type EIP1193Provider,
  type Hex,
  type Transport,
  type WalletClient,
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  http,
  parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { shown } from "../amount.js";
import { ARC, STELLAR } from "./config.js";

export const chain = defineChain({
  id: ARC.id,
  name: "Arc testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC.rpc] } },
});
export const client = createPublicClient({ chain, transport: http() });

export const usdcAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
]);
export const messengerAbi = parseAbi([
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

export const testWallet = (key: Hex) =>
  createWalletClient({ account: privateKeyToAccount(key), chain, transport: http() });

type Wallet = WalletClient<Transport, typeof chain, Account>;

/** The visitor's own wallet, on Arc testnet and holding enough for `amount` (6 decimals). */
export async function ownWallet(provider: EIP1193Provider, amount: bigint): Promise<Wallet> {
  const wallet = createWalletClient({ chain, transport: custom(provider) });
  const [address] = await wallet.requestAddresses();
  if (!address) throw new Error("Your wallet did not share an account.");
  await wallet.switchChain({ id: ARC.id }).catch(async () => {
    await wallet.addChain({ chain });
    await wallet.switchChain({ id: ARC.id });
  });
  const held = await arcUsdc(address);
  // Arc's network fee is paid in USDC too.
  if (held < amount + 50_000n) {
    throw new Error(
      `That wallet holds ${shown(held, 6)} USDC on Arc testnet, not enough for this. Use test money instead, or get some at faucet.circle.com.`,
    );
  }
  return createWalletClient({ account: address, chain, transport: custom(provider) });
}

/** Approves Circle's contract, then burns. Returns the burn's transaction hash. */
export async function burnOnArc(wallet: Wallet, args: ArrivalBurnArgs): Promise<Hex> {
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
