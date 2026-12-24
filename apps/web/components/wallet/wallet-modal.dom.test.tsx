import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WalletProvider, useWallets } from "./wallet-provider";

// No real wallets: one EVM wallet whose answer each test controls.
const connectEvm = vi.hoisted(() => vi.fn());

vi.mock("../../lib/stellar-wallet", () => ({
  createStellarWalletKit: () => ({}),
  probeStellarWallet: async () => false,
}));
vi.mock("../../lib/wallets/stellar", () => ({
  connectStellar: vi.fn(),
  keepDetected: (_previous: unknown, next: unknown) => next,
  stellarEntries: async () => [],
}));
vi.mock("../../lib/wallets/evm", () => ({
  applyEvmEvent: vi.fn(),
  connectEvm,
  evmEntries: () => [{ key: "evm:injected", family: "evm", name: "Test wallet", installed: true }],
  legacyProvider: () => ({ request: vi.fn() }),
  parseChainId: vi.fn(),
  watchEvmWallets: () => () => {},
}));
vi.mock("../../lib/wallets/solana", () => ({
  broadcastSolana: vi.fn(),
  connectSolana: vi.fn(),
  sendSolanaTransaction: vi.fn(),
  solanaEntries: () => [],
  watchSolanaWallets: () => () => {},
}));
vi.mock("../../lib/wallets/sui", () => ({
  connectSuiFromModal: vi.fn(),
  disconnectSui: vi.fn(),
  suiModalEntries: () => [],
  watchSuiWallets: () => () => {},
}));
vi.mock("../../lib/wallets/aptos", () => ({
  aptosEntries: () => [],
  connectAptos: vi.fn(),
  disconnectAptos: vi.fn(),
  isAptosWallet: () => false,
}));
vi.mock("../../lib/format-error", () => ({ reportError: () => "The wallet said no." }));

function Opener() {
  const { open } = useWallets();
  return (
    <button type="button" onClick={() => open(["evm", "sui"])}>
      Open wallets
    </button>
  );
}

const openModal = () => fireEvent.click(screen.getByRole("button", { name: "Open wallets" }));
const wallet = () => screen.getByRole("button", { name: /Test wallet/ }) as HTMLButtonElement;
const tab = (name: RegExp) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  // jsdom has no modal dialogs. Focus and Escape are the browser's job: see e2e/wallet-modal.spec.ts.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  render(
    <WalletProvider>
      <Opener />
    </WalletProvider>,
  );
});

afterEach(() => {
  cleanup();
  connectEvm.mockReset();
  vi.useRealTimers();
});

describe("WalletModal", () => {
  it("clears an error when the tab is switched", async () => {
    connectEvm.mockRejectedValue(new Error("no"));
    openModal();
    await act(async () => {
      fireEvent.click(wallet());
    });
    expect(screen.getByRole("alert").textContent).toBe("The wallet said no.");

    tab(/Sui/);
    expect(screen.queryByRole("alert")).toBeNull();
    tab(/EVM/i);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("gives up on a wallet that never answers and can be used again", async () => {
    vi.useFakeTimers();
    connectEvm.mockReturnValue(new Promise(() => {}));
    openModal();
    await act(async () => {
      fireEvent.click(wallet());
    });
    expect(screen.getByText("Check your wallet…")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText("Check your wallet…")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("The wallet did not answer.");
    expect(wallet().disabled).toBe(false);
  });

  it("lets the person cancel a connection that is still waiting", async () => {
    connectEvm.mockReturnValue(new Promise(() => {}));
    openModal();
    await act(async () => {
      fireEvent.click(wallet());
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Check your wallet…")).toBeNull();
    expect(wallet().disabled).toBe(false);
  });

  it("is not left locked when closed and reopened mid-connection", async () => {
    connectEvm.mockReturnValue(new Promise(() => {}));
    openModal();
    await act(async () => {
      fireEvent.click(wallet());
    });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    openModal();
    expect(wallet().disabled).toBe(false);
  });
});
