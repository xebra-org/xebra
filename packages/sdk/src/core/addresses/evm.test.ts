import { PRESETS } from "@xebra/network-config";
import { describe, expect, it } from "vitest";
import { EVM_CHAINS } from "../chains/evm.js";
import { OFT_DEPLOYMENTS, type OftChain, type OftCoin } from "../oft/registry.js";
import { checkAddressOn, unsafeRecipientsFor } from "./evm.js";

// Foundry's first anvil account: public, with a documented EIP-55 form.
const WALLET = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

describe("checkAddressOn", () => {
  it("accepts a wallet on any chain and returns it left-padded to 32 bytes", () => {
    for (const chain of Object.values(EVM_CHAINS)) {
      const r = checkAddressOn(chain, WALLET);
      expect(r.ok, chain.id).toBe(true);
      expect([...(r.bytes as Uint8Array).slice(0, 12)]).toEqual(new Array(12).fill(0));
    }
  });

  it("names the chain the address is for, with the right article", () => {
    expect(checkAddressOn(EVM_CHAINS.base, "0x1234").error).toBe(
      "A Base address is 0x followed by 40 hex characters.",
    );
    expect(checkAddressOn(EVM_CHAINS.arbitrum, "0x1234").error).toBe(
      "An Arbitrum address is 0x followed by 40 hex characters.",
    );
    expect(
      checkAddressOn(EVM_CHAINS.polygon, "343zLQT4rL96rh6uNas2vm7gDSiv9CQ8dAFa8qvw2di5").error,
    ).toBe("That looks like a Solana address, not a Polygon one.");
  });

  it("refuses each chain's own USDC token and Circle's contracts on it", () => {
    for (const chain of Object.values(EVM_CHAINS)) {
      for (const [address, what] of Object.entries(unsafeRecipientsFor(chain))) {
        const r = checkAddressOn(chain, address);
        expect(r.ok, `${chain.id} ${address}`).toBe(false);
        expect(r.error).toContain(what);
      }
    }
  });

  it("does not refuse one chain's USDC token as a recipient on another", () => {
    // Base's USDC address is just an address on Arc. Refusing it there would be a rule with no
    // reason behind it.
    expect(checkAddressOn(EVM_CHAINS.arc, EVM_CHAINS.base.usdcAddress).ok).toBe(true);
  });

  it("refuses the zero address, burn addresses and a failed checksum everywhere", () => {
    const chain = EVM_CHAINS.arbitrum;
    expect(checkAddressOn(chain, `0x${"00".repeat(20)}`).error).toMatch(/zero address/);
    expect(checkAddressOn(chain, "0x000000000000000000000000000000000000dEaD").error).toMatch(
      /system or burn address/,
    );
    expect(checkAddressOn(chain, `${WALLET.slice(0, -1)}7`).error).toMatch(/checksum/);
  });
});

describe("checkAddressOn for Arc", () => {
  const arc = EVM_CHAINS.arc;

  it("keeps Arc's wording", () => {
    expect(checkAddressOn(arc, "0x1234").error).toBe(
      "An Arc address is 0x followed by 40 hex characters.",
    );
    expect(checkAddressOn(arc, "343zLQT4rL96rh6uNas2vm7gDSiv9CQ8dAFa8qvw2di5").error).toBe(
      "That looks like a Solana address, not an Arc one.",
    );
  });

  it("returns the address left-padded to 32 bytes, the shape the wrapper requires", () => {
    const r = checkAddressOn(arc, WALLET);
    expect(r.bytes).toHaveLength(32);
    expect(Buffer.from((r.bytes as Uint8Array).slice(12)).toString("hex")).toBe(
      WALLET.slice(2).toLowerCase(),
    );
  });

  it("is empty until the user types, without shouting an error at them", () => {
    expect(checkAddressOn(arc, "")).toEqual({ ok: false });
    expect(checkAddressOn(arc, "   ")).toEqual({ ok: false });
  });

  it("accepts all-lowercase and all-uppercase, which carry no checksum to fail, and trims", () => {
    expect(checkAddressOn(arc, WALLET.toLowerCase()).ok).toBe(true);
    expect(checkAddressOn(arc, `0x${WALLET.slice(2).toUpperCase()}`).ok).toBe(true);
    expect(checkAddressOn(arc, `  ${WALLET}\n`).ok).toBe(true);
  });

  it("refuses anything that is not 0x plus 40 hex characters, and the precompile range", () => {
    for (const bad of [
      "f39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      `${WALLET}00`,
      `0x${"zz".repeat(20)}`,
      "vitalik.eth",
    ]) {
      expect(checkAddressOn(arc, bad).ok, bad).toBe(false);
    }
    expect(checkAddressOn(arc, "0x0000000000000000000000000000000000000001").error).toMatch(
      /system or burn/,
    );
  });

  it("refuses the pinned Circle contracts and USDC token on Arc", () => {
    const { usdcAddress, tokenMessengerAddress, messageTransmitterAddress } = PRESETS.mainnet.arc;
    for (const pinned of [usdcAddress, tokenMessengerAddress, messageTransmitterAddress]) {
      expect(Object.keys(unsafeRecipientsFor(arc))).toContain(pinned.toLowerCase());
    }
  });
});

describe("checkAddressOn: per-destination table", () => {
  const destinationRows = Object.values(EVM_CHAINS).map((chain) => ({
    chainId: chain.id,
    chain,
  }));

  it.each(destinationRows)(
    "$chainId refuses its own USDC token contract regardless of letter case",
    ({ chain }) => {
      for (const variant of [
        chain.usdcAddress,
        chain.usdcAddress.toLowerCase(),
        `0x${chain.usdcAddress.slice(2).toUpperCase()}`,
      ]) {
        const res = checkAddressOn(chain, variant);
        expect(res.ok, `${chain.id} ${variant}`).toBe(false);
        expect(res.error).toContain("USDC token contract");
      }
    },
  );

  it.each(destinationRows)(
    "$chainId refuses zero, burn, Solana, and invalid-checksum addresses while accepting a wallet",
    ({ chain }) => {
      expect(checkAddressOn(chain, WALLET).ok).toBe(true);
      expect(checkAddressOn(chain, `0x${"00".repeat(20)}`).ok).toBe(false);
      expect(checkAddressOn(chain, "0x000000000000000000000000000000000000dEaD").ok).toBe(false);
      expect(checkAddressOn(chain, "343zLQT4rL96rh6uNas2vm7gDSiv9CQ8dAFa8qvw2di5").ok).toBe(false);
    },
  );
});

describe("checkAddressOn: the contracts of the LayerZero coins", () => {
  const rows = (Object.keys(OFT_DEPLOYMENTS) as OftCoin[]).flatMap((coin) =>
    (Object.entries(OFT_DEPLOYMENTS[coin]) as [OftChain, { oft: string; token: string }][])
      .filter(([chainId]) => chainId in EVM_CHAINS)
      .flatMap(([chainId, d]) => [
        { coin, chainId, what: "token", address: d.token },
        { coin, chainId, what: "LayerZero", address: d.oft },
      ]),
  );

  it("covers every coin on every EVM chain it is on", () => {
    expect(rows.length).toBeGreaterThanOrEqual(20);
  });

  it.each(rows)("$chainId refuses the $coin $what contract, in any letter case", (row) => {
    const chain = EVM_CHAINS[row.chainId as keyof typeof EVM_CHAINS];
    for (const variant of [row.address, row.address.toLowerCase()]) {
      const res = checkAddressOn(chain, variant);
      expect(res.ok, `${row.chainId} ${variant}`).toBe(false);
      expect(res.error).toContain(`the ${row.coin}`);
    }
  });

  it("still accepts a wallet on those chains, and a coin's contract on a chain it is not on", () => {
    expect(checkAddressOn(EVM_CHAINS.ethereum, WALLET).ok).toBe(true);
    // The USDT0 contract on Ethereum is only refused on Ethereum.
    const usdt0Ethereum = OFT_DEPLOYMENTS.USDT0.ethereum?.token ?? "";
    expect(checkAddressOn(EVM_CHAINS.ethereum, usdt0Ethereum).ok).toBe(false);
    expect(checkAddressOn(EVM_CHAINS.base, usdt0Ethereum).ok).toBe(true);
  });
});
