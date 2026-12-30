import type { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit";
import { Account, Keypair, Operation, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { Connection, Eip1193Provider, Family } from "./types";

/**
 * Asks a wallet to sign the fixed text that opens its saved receivers (`lib/receiver-vault.ts`),
 * and returns the 64 signature bytes. Nothing here can move money: three of the four are messages,
 * and the Stellar one is a transaction the network can never accept.
 *
 * Every text below is frozen. Changing one changes the signature, and with it the list it opens.
 */

const SITE = "xebra.exchange";
const WORDS =
  "Open my saved receivers on Xebra. This moves no money. Only sign this on xebra.exchange.";

/** This wallet cannot give the same signature twice, or cannot sign a message at all. */
export class CannotProveError extends Error {
  constructor() {
    super("This wallet can't be used to keep receivers. They stay on this device.");
    this.name = "CannotProveError";
  }
}

/** Which connections can be asked. Veil's address is a contract, and Aptos is not built yet. */
export function canProve(c: Pick<Connection, "family" | "address"> | undefined): boolean {
  if (!c) return false;
  if (c.family === "stellar") return StrKey.isValidEd25519PublicKey(c.address);
  return c.family === "evm" || c.family === "solana" || c.family === "sui";
}

export const proofText = (address: string) => `${WORDS}\n\nWallet: ${address}`;

/** Sign-In with Ethereum's layout, so a wallet can warn when another site asks for it. `address` is
 *  in its checksummed form, so the text is the same whichever way the wallet wrote it. */
export const evmProofText = (address: string) =>
  [
    `${SITE} wants you to sign in with your Ethereum account:`,
    address,
    "",
    WORDS,
    "",
    `URI: https://${SITE}`,
    "Version: 1",
    "Chain ID: 1",
    "Nonce: savedreceivers1",
    "Issued At: 2026-12-29T00:00:00.000Z",
  ].join("\n");

const bytesOf = (hex: string) =>
  Uint8Array.from(hex.replace(/^0x/, "").match(/../g) ?? [], (x) => Number.parseInt(x, 16));

const only64 = (signature: Uint8Array | undefined): Uint8Array => {
  if (signature?.length !== 64) throw new CannotProveError();
  return new Uint8Array(signature);
};

export async function proveEvm(provider: Eip1193Provider, address: string): Promise<Uint8Array> {
  // Loaded here because only this needs it: the page itself runs without viem's crypto.
  const { getAddress, recoverMessageAddress, stringToHex } = await import("viem");
  const message = evmProofText(getAddress(address));
  const signature = await provider.request({
    method: "personal_sign",
    params: [stringToHex(message), address],
  });
  // A contract wallet's signature is not from the address itself, and may differ each time.
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    throw new CannotProveError();
  }
  const signer = await recoverMessageAddress({
    message,
    signature: signature as `0x${string}`,
  }).catch(() => null);
  if (signer?.toLowerCase() !== address.toLowerCase()) throw new CannotProveError();
  // The last byte is written as 0/1 by some wallets and 27/28 by others.
  return only64(bytesOf(signature).slice(0, 64));
}

type SignMessage = {
  signMessage(input: { account: WalletAccount; message: Uint8Array }): Promise<
    ReadonlyArray<{ signature: Uint8Array }>
  >;
};

export async function proveSolana(wallet: Wallet, address: string): Promise<Uint8Array> {
  const feature = wallet.features["solana:signMessage"] as SignMessage | undefined;
  const account = wallet.accounts.find((a) => a.address === address);
  if (!feature || !account) throw new CannotProveError();
  const [signed] = await feature.signMessage({
    account,
    message: new TextEncoder().encode(proofText(address)),
  });
  return only64(signed?.signature);
}

type SignPersonal = {
  signPersonalMessage(input: {
    account: WalletAccount;
    message: Uint8Array;
    chain?: string;
  }): Promise<{ signature: string }>;
};

export async function proveSui(wallet: Wallet, account: WalletAccount): Promise<Uint8Array> {
  const feature = wallet.features["sui:signPersonalMessage"] as SignPersonal | undefined;
  if (!feature) throw new CannotProveError();
  const { signature } = await feature.signPersonalMessage({
    account,
    message: new TextEncoder().encode(proofText(account.address)),
    chain: "sui:mainnet",
  });
  const bytes = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
  // The first byte is the kind of key: 0 to 2 are plain keys. Multisig, zkLogin (a Google or Apple
  // sign-in) and passkeys sign differently every time.
  if (bytes[0] === undefined || bytes[0] > 2) throw new CannotProveError();
  return only64(bytes.slice(1, 65));
}

/**
 * LOBSTR signs transactions but not messages, so every Stellar wallet signs a transaction and the
 * same account opens the same list from any of them. As in SEP-10, its sequence number is 0, which
 * no account can ever use, so it is worthless to anyone who gets hold of it.
 */
export function stellarProofTx(address: string, networkPassphrase: string) {
  return new TransactionBuilder(new Account(address, "-1"), { fee: "100", networkPassphrase })
    .addOperation(
      Operation.manageData({ name: `${SITE} saved receivers`, value: "Moves no money" }),
    )
    .setTimeout(0)
    .build();
}

export async function proveStellar(
  kit: Pick<StellarWalletsKit, "signTransaction">,
  address: string,
  networkPassphrase: string,
): Promise<Uint8Array> {
  const tx = stellarProofTx(address, networkPassphrase);
  const { signedTxXdr } = await kit.signTransaction(tx.toXDR(), { networkPassphrase, address });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase);
  const key = Keypair.fromPublicKey(address);
  // Checked against the text we asked for: a wallet that signed anything else opens nothing.
  const own = signed.signatures.find((s) => key.verify(tx.hash(), s.signature()));
  return only64(own?.signature());
}

/** The families a list can be kept for, for the wallet picker. */
export const PROOF_FAMILIES: readonly Family[] = ["stellar", "solana", "evm", "sui"];
