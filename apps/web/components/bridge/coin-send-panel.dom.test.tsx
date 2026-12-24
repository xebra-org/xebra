import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoinSendPanel } from "./coin-send-panel";

const { quote, createTransfer, balance } = vi.hoisted(() => ({
  quote: vi.fn(),
  createTransfer: vi.fn(),
  balance: vi.fn(async (): Promise<bigint | null> => null),
}));

vi.mock("@xebra/sdk", () => ({ createXebraClient: () => ({ quote, createTransfer }) }));
vi.mock("../../lib/coin-balance", () => ({ readCoinBalance: balance }));
vi.mock("../../lib/env", () => ({ env: {} }));
vi.mock("../wallet/wallet-provider", () => ({
  useWallets: () => ({
    connections: {
      stellar: { address: "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ" },
    },
    stellarKit: null,
    open: () => {},
  }),
}));

afterEach(() => {
  cleanup();
  quote.mockReset();
  createTransfer.mockReset();
  balance.mockReset().mockResolvedValue(null);
});

async function review(network: { amount: string; token: string }) {
  quote.mockResolvedValue({
    amount: "5",
    recipientGets: "4.99",
    fees: { xebra: "0.01", total: "0.01", network },
  });
  render(<CoinSendPanel from="stellar" to="ethereum" coin="USDT0" />);
  fireEvent.change(screen.getByLabelText("Their Ethereum address"), {
    target: { value: "0x1111111111111111111111111111111111111111" },
  });
  await screen.findByText("4.99");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

/** The text of the review row with this label. */
function row(label: string) {
  return screen.getByText(label).parentElement?.textContent;
}

describe("CoinSendPanel review", () => {
  it.each(["0.4212", "1.75"])("shows the quoted LayerZero fee of %s XLM", async (amount) => {
    await review({ amount, token: "XLM" });

    expect(row("LayerZero fee")).toBe(`LayerZero feeabout ${amount} XLM, in your wallet`);
  });

  it("keeps the LayerZero fee out of the coin total, so the rows add up", async () => {
    await review({ amount: "0.4212", token: "XLM" });

    expect(row("You pay")).toContain("5 USDT0");
    expect(row("Xebra fee")).toContain("− 0.01 USDT0");
    expect(screen.getByText(/^4\.99/)).toBeTruthy();
  });

  it("starts from the amount and receiver typed before the coin was chosen", () => {
    quote.mockResolvedValue({ amount: "2", recipientGets: "1.99", fees: { xebra: "0.01" } });
    const to = "0x1111111111111111111111111111111111111111";
    render(
      <CoinSendPanel
        from="stellar"
        to="monad"
        coin="USDT0"
        initialAmount="2"
        initialRecipient={to}
      />,
    );
    expect((screen.getByLabelText("You send") as HTMLInputElement).value).toBe("2");
    expect((screen.getByLabelText("Their Monad address") as HTMLTextAreaElement).value).toBe(to);
  });
});

describe("CoinSendPanel balance", () => {
  const show = () => {
    quote.mockResolvedValue({ amount: "5", recipientGets: "4.99", fees: { xebra: "0.01" } });
    render(<CoinSendPanel from="stellar" to="monad" coin="USDT0" />);
  };

  it("shows what the wallet holds, and Max fills it in", async () => {
    balance.mockResolvedValue(1_509_778n);
    show();
    expect((await screen.findByText("1.509778")).closest("p")?.textContent).toContain("Balance");
    expect(screen.getByRole("alert").textContent).toBe(
      "You have 1.509778 USDT0. Send that or less.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    expect((screen.getByLabelText("You send") as HTMLInputElement).value).toBe("1.509778");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("claims nothing when the balance could not be read", async () => {
    show();
    await screen.findByText("4.99");
    expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("CoinSendPanel errors", () => {
  it("offers to try again when the send could not be prepared", async () => {
    await review({ amount: "0.4212", token: "XLM" });
    createTransfer.mockRejectedValue(new Error("The network could not be read just now."));
    fireEvent.click(screen.getByRole("button", { name: /^Pay 5 USDT0/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(createTransfer).toHaveBeenCalledTimes(2));
  });

  it("offers to ask for the price again", async () => {
    quote.mockRejectedValueOnce(new Error("busy")).mockResolvedValue({
      amount: "5",
      recipientGets: "4.99",
      fees: { xebra: "0.01" },
    });
    render(<CoinSendPanel from="stellar" to="monad" coin="USDT0" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("4.99")).toBeTruthy();
  });
});
