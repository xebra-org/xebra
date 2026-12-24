/** Everything the demo asks of the two networks. Loaded on the first click: it is most of the page's weight. */
import { Keypair } from "@stellar/stellar-sdk";
import type { Hex } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import { arcUsdc, arrivalBurn, burnOnArc } from "./arc.js";
import { type Attested, attested } from "./circle.js";
import { ARC } from "./config.js";
import * as stellar from "./stellar.js";
import { until } from "./wait.js";

/** Throwaway test accounts. The keys are worth nothing and stay in this browser tab. */
export interface Keys {
  arc: Hex;
  you: string;
  stranger: string;
}

export interface Accounts {
  arc: Hex;
  you: string;
}

export interface Balances {
  /** USDC on Arc, 6 decimals. */
  arc: bigint;
  /** USDC on Stellar, 7 decimals. */
  usdc: bigint;
  /** Vault shares, 7 decimals. */
  shares: bigint;
}

const pair = (secret: string) => Keypair.fromSecret(secret);

export const net = {
  newKeys: (): Keys => ({
    arc: generatePrivateKey(),
    you: Keypair.random().secret(),
    stranger: Keypair.random().secret(),
  }),
  accounts: (k: Keys): Accounts => ({
    arc: privateKeyToAddress(k.arc),
    you: pair(k.you).publicKey(),
  }),
  async open(k: Keys) {
    await Promise.all(
      [k.you, k.stranger].map((secret) => stellar.friendbot(pair(secret).publicKey())),
    );
  },
  buyUsdc: (k: Keys, amount: bigint) => stellar.buyUsdc(pair(k.you), amount),
  sendToArc: (k: Keys, amount: bigint) =>
    stellar.sendToArc(pair(k.you), privateKeyToAddress(k.arc), amount),
  async landedOnArc(k: Keys) {
    await until(async () => ((await arcUsdc(privateKeyToAddress(k.arc))) > 0n ? true : undefined), {
      everyMs: 2000,
      forMs: 240_000,
      otherwise: "The test USDC has not reached Arc yet. Try again in a minute.",
    });
  },
  async balances(k: Keys): Promise<Balances> {
    const [arc, held] = await Promise.all([
      arcUsdc(privateKeyToAddress(k.arc)),
      stellar.balances(pair(k.you).publicKey()),
    ]);
    return { arc, ...held };
  },
  /** `amount` has 6 decimals. `greedy` asks the vault for a thousand times what it gives. */
  async burn(k: Keys, amount: bigint, { greedy }: { greedy: boolean }): Promise<Hex> {
    const beneficiary = pair(k.you).publicKey();
    const quote = await stellar.sharesFor(beneficiary, amount * 10n);
    // The fee leaves before the deposit, and the vault's price can move while the transfer travels.
    const minShares = greedy ? quote * 1000n : (quote * 98n) / 100n;
    return burnOnArc(k.arc, arrivalBurn({ beneficiary, amount, minShares }));
  },
  attested: (burn: Hex) => attested(ARC.domain, burn),
  tryToTake: (k: Keys, m: Attested) => stellar.tryToTake(pair(k.stranger).publicKey(), m),
  arrive: (k: Keys, m: Attested) => stellar.arrive(pair(k.stranger), m),
  /** Resolves only when the vault's part is what failed: any other failure is thrown on. */
  async vaultRefuses(k: Keys, m: Attested): Promise<void> {
    try {
      await stellar.arrive(pair(k.stranger), m);
    } catch (e) {
      if (e instanceof stellar.Refused && e.calls.includes("deposit")) return;
      throw e;
    }
    throw new Error("The vault accepted an impossible deposit. This must never happen.");
  },
  arrivePlain: (k: Keys, m: Attested) => stellar.arrivePlain(pair(k.you), m),
};

export type Net = typeof net;
