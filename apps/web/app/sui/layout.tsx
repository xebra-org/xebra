import type React from "react";
import { pageMetadata } from "../../lib/site";

export const metadata = pageMetadata({
  title: "Send USDC from Sui",
  description:
    "Bridge native USDC from Sui to Stellar, Solana and EVM chains over Circle's CCTP. No wrapped tokens, no custody, and every transfer claimable.",
  path: "/sui",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
