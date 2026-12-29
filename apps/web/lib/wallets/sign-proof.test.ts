import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { hexToString } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import {
  CannotProveError,
  canProve,
  evmProofText,
  proveEvm,
  proveSolana,
  proveStellar,
  proveSui,
  stellarProofTx,
} from "./sign-proof";

const evmWallet = (sign: (message: string) => Promise<unknown>) => ({
  request: async ({ params }: { method: string; params?: unknown[] }) =>
    sign(hexToString(params?.[0] as `0x${string}`)),
});

describe("EVM", () => {
  const account = privateKeyToAccount(generatePrivateKey());

  it("gives the same bytes each time, whichever way the wallet writes the last one", async () => {
    const one = await proveEvm(
      evmWallet((message) => account.signMessage({ message })),
      account.address,
    );
    const two = await proveEvm(
      evmWallet(async (message) => {
        const s = await account.signMessage({ message });
        return s.slice(0, 130) + (s.endsWith("1b") ? "00" : "01");
      }),
      account.address.toLowerCase(),
    );
    expect(one).toHaveLength(64);
    expect(two).toEqual(one);
  });

  it("refuses a contract wallet and a signature from another account", async () => {
    await expect(
      proveEvm(
        evmWallet(async () => `0x${"ab".repeat(300)}`),
        account.address,
      ),
    ).rejects.toBeInstanceOf(CannotProveError);
    const other = privateKeyToAccount(generatePrivateKey());
    await expect(
      proveEvm(
        evmWallet((message) => other.signMessage({ message })),
        account.address,
      ),
    ).rejects.toBeInstanceOf(CannotProveError);
  });

  it("names the site and keeps its words", () => {
    // Frozen: a changed text is a changed signature, and a lost list.
    expect(evmProofText("0x1111111111111111111111111111111111111111")).toMatchInlineSnapshot(`
      "xebra.exchange wants you to sign in with your Ethereum account:
      0x1111111111111111111111111111111111111111

      Open my saved receivers on Xebra. This moves no money. Only sign this on xebra.exchange.

      URI: https://xebra.exchange
      Version: 1
      Chain ID: 1
      Nonce: savedreceivers1
      Issued At: 2026-12-29T00:00:00.000Z"
    `);
  });
});

describe("Stellar", () => {
  const key = Keypair.random();
  const kit = (signer: Keypair) => ({
    signTransaction: async (xdr: string) => {
      const tx = TransactionBuilder.fromXDR(xdr, Networks.PUBLIC);
      tx.sign(signer);
      return { signedTxXdr: tx.toXDR() };
    },
  });

  it("asks for a transaction no account can ever send", () => {
    const tx = stellarProofTx(key.publicKey(), Networks.PUBLIC);
    expect(tx.sequence).toBe("0");
    expect(tx.operations.map((o) => o.type)).toEqual(["manageData"]);
    expect(stellarProofTx(key.publicKey(), Networks.PUBLIC).toXDR()).toBe(tx.toXDR());
  });

  it("gives the account's own signature, the same each time", async () => {
    const one = await proveStellar(kit(key), key.publicKey(), Networks.PUBLIC);
    expect(one).toHaveLength(64);
    expect(await proveStellar(kit(key), key.publicKey(), Networks.PUBLIC)).toEqual(one);
  });

  it("refuses a signature from another account", async () => {
    await expect(
      proveStellar(kit(Keypair.random()), key.publicKey(), Networks.PUBLIC),
    ).rejects.toBeInstanceOf(CannotProveError);
  });
});

describe("Solana and Sui", () => {
  const account = { address: "abc", publicKey: new Uint8Array(), chains: [], features: [] };
  const wallet = (features: object) => ({ features, accounts: [account] }) as never;

  it("takes a Solana wallet's signature, and refuses one that cannot sign messages", async () => {
    const w = wallet({
      "solana:signMessage": { signMessage: async () => [{ signature: new Uint8Array(64) }] },
    });
    expect(await proveSolana(w, "abc")).toHaveLength(64);
    await expect(proveSolana(wallet({}), "abc")).rejects.toBeInstanceOf(CannotProveError);
  });

  it("takes a Sui key's signature, and refuses zkLogin", async () => {
    const key = new Ed25519Keypair();
    const signing = (signature: () => Promise<string>) =>
      wallet({
        "sui:signPersonalMessage": {
          signPersonalMessage: async () => ({ signature: await signature() }),
        },
      });
    const real = signing(
      async () => (await key.signPersonalMessage(new TextEncoder().encode("x"))).signature,
    );
    expect(await proveSui(real, account as never)).toHaveLength(64);
    const zk = signing(async () => btoa(String.fromCharCode(5, ...new Uint8Array(200))));
    await expect(proveSui(zk, account as never)).rejects.toBeInstanceOf(CannotProveError);
  });
});

describe("canProve", () => {
  it("leaves out Veil's contract address, Aptos and no wallet", () => {
    expect(canProve({ family: "stellar", address: Keypair.random().publicKey() })).toBe(true);
    expect(
      canProve({
        family: "stellar",
        address: "CCPVTWII2TW6VVSVA4JQ2KFHICGBG4QVAHPIGUPSIW3E4VNPUI4Y2WQR",
      }),
    ).toBe(false);
    expect(canProve({ family: "aptos", address: "0x1" })).toBe(false);
    expect(canProve(undefined)).toBe(false);
  });
});
