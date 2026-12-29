import type { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit";
import type { WalletAccount } from "@wallet-standard/base";
import { createContext, useContext } from "react";
import type { SuiWalletEntry } from "../../lib/wallets/sui";
import type { Connection, Family } from "../../lib/wallets/types";

/** What `<WalletProvider>` offers. Apart from it, so a part of the page can read the wallets without
 *  loading every wallet library. */
export interface WalletContextValue {
  connections: Partial<Record<Family, Connection>>;
  /** Stellar signing goes through the kit; null until the client has mounted. */
  stellarKit: StellarWalletsKit | null;
  /**
   * The connected Sui wallet and the account it shared, for signing a Sui transfer. Null while no
   * Sui wallet is connected; `connections.sui` is the same connection as everywhere else.
   */
  sui: SuiSigner | null;
  /**
   * Opens the modal on the given families (Stellar, Solana, EVM and Sui when omitted; Aptos only
   * when the page asks for it, since the server decides whether Aptos is on).
   */
  open: (families?: readonly Family[]) => void;
  disconnect: (family: Family) => Promise<void>;
  /**
   * Asks the EVM wallet which network it is on and records the answer. Wallets announce a switch
   * themselves; this is for after asking one to switch, since not every wallet announces.
   */
  syncEvmChain: () => Promise<void>;
  /**
   * Has the connected Solana wallet sign a transaction the server built (base64) and puts it on the
   * network. Resolves with its signature once sent, not once confirmed. Throws when no Solana wallet
   * is connected or the person declines.
   */
  sendSolana: (transactionBase64: string) => Promise<string>;
  /**
   * Has the connected wallet of this family sign the text that opens its saved receivers. It moves
   * no money. Throws `CannotProveError` for a wallet that cannot be used for this.
   */
  prove: (family: Family) => Promise<Uint8Array>;
}

export interface SuiSigner {
  wallet: SuiWalletEntry;
  account: WalletAccount;
}

export const WalletContext = createContext<WalletContextValue | null>(null);

/** The wallets, or null where the page has no provider (a part rendered on its own). */
export const useOptionalWallets = (): WalletContextValue | null => useContext(WalletContext);

export function useWallets(): WalletContextValue {
  const v = useOptionalWallets();
  if (!v) throw new Error("useWallets must be used inside <WalletProvider>.");
  return v;
}
