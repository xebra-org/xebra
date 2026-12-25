import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SendCoins } from "./coin-picker";
import {
  AddressField,
  AmountField,
  DonePass,
  MovingScreen,
  ReviewScreen,
  SendBody,
} from "./send-ui";

afterEach(() => {
  cleanup();
});

describe("AmountField", () => {
  it("sets aria-invalid, aria-describedby, and role='alert' when an error is shown", () => {
    render(
      <SendBody>
        <AmountField
          id="send-amount"
          value="0.01"
          onChange={() => {}}
          error="Minimum transfer is 1 USDC."
        />
      </SendBody>,
    );

    const input = screen.getByLabelText("You send");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("send-amount-err");

    const alert = screen.getByRole("alert");
    expect(alert.id).toBe("send-amount-err");
    expect(alert.textContent).toBe("Minimum transfer is 1 USDC.");
  });

  it("omits error aria attributes and renders hint and Max action when valid", () => {
    const onMax = vi.fn();
    render(
      <SendBody>
        <AmountField
          id="send-amount"
          value="25"
          onChange={() => {}}
          hint="Up to 100 USDC per transfer."
          balance={{ text: "42.50", onMax }}
        />
      </SendBody>,
    );

    const input = screen.getByLabelText("You send");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Up to 100 USDC per transfer.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(onMax).toHaveBeenCalledTimes(1);
  });
});

describe("AmountField coin picker", () => {
  // jsdom has no layout, no media queries and no modal dialogs.
  beforeAll(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.stubGlobal("scrollBy", () => {});
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  const field = (
    coins: string[] | null,
    onPick: (coin: string, amount: string) => void = () => {},
    props: Record<string, unknown> = {},
  ) => (
    <SendBody>
      <SendCoins.Provider value={coins && { coins, onPick }}>
        <AmountField id="send-amount" value="7.5" onChange={() => {}} {...props} />
      </SendCoins.Provider>
    </SendBody>
  );
  const button = (coin = "USDC") =>
    screen.getByRole("button", { name: `Coin you send: ${coin}` }) as HTMLButtonElement;
  const rows = () => screen.getAllByRole("listitem").map((r) => r.querySelector("button"));

  it("is a plain label, not a control, while a route carries one coin", () => {
    render(field(["USDC"]));
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    render(field(null));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens the same list as the network tiles, with the route's coins and their logos", () => {
    render(field(["USDC", "USDT0"]));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(button().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button());
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "Coin you send" }).className).toContain("net-list");
    expect(rows().map((r) => r?.dataset.pick)).toEqual(["USDC", "USDT0"]);
    expect(rows().map((r) => r?.querySelector("img")?.getAttribute("src"))).toEqual([
      "/tokens/usdc.svg",
      "/tokens/usdt0.svg",
    ]);
    expect(rows().map((r) => r?.getAttribute("aria-current"))).toEqual(["true", null]);
  });

  it("tells the page the choice with the amount typed, closes, and gives focus back", () => {
    const onPick = vi.fn();
    render(field(["USDC", "USDT0"], onPick));
    fireEvent.click(button());
    fireEvent.click(rows()[1] as HTMLElement);
    expect(onPick.mock.calls).toEqual([["USDT0", "7.5"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("only closes when the coin already chosen is picked", () => {
    const onPick = vi.fn();
    render(field(["USDC", "USDT0"], onPick));
    fireEvent.click(button());
    fireEvent.click(rows()[0] as HTMLElement);
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves through the coins with the arrow keys", () => {
    render(field(["USDC", "USDT0"]));
    fireEvent.click(button());
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows()[0]);
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows()[1]);
    fireEvent.keyDown(dialog, { key: "ArrowUp" });
    expect(document.activeElement).toBe(rows()[0]);
  });

  it("can be switched off with the rest of the field", () => {
    render(field(["USDC", "USDT0"], undefined, { disabled: true }));
    expect(button().disabled).toBe(true);
  });
});

describe("AddressField", () => {
  it("renders address errors with role='alert' and wires aria-invalid / aria-describedby", () => {
    render(
      <SendBody>
        <AddressField
          id="dest-addr"
          label="Their Base address"
          value="not-an-address"
          onChange={() => {}}
          receiver={{
            from: "stellar",
            to: "base",
            ok: false,
            error: "Enter a valid EVM address",
          }}
        />
      </SendBody>,
    );

    const textarea = screen.getByLabelText("Their Base address");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(textarea.getAttribute("aria-describedby")).toBe("dest-addr-error");

    const alert = screen.getByRole("alert");
    expect(alert.id).toBe("dest-addr-error");
    expect(alert.textContent).toBe("Enter a valid EVM address");
  });

  it("does not render an alert when the receiver address is valid", () => {
    render(
      <SendBody>
        <AddressField
          id="dest-addr"
          label="Their Base address"
          value="0x1111111111111111111111111111111111111111"
          onChange={() => {}}
          receiver={{
            from: "stellar",
            to: "base",
            ok: true,
            error: null,
          }}
        />
      </SendBody>,
    );

    const textarea = screen.getByLabelText("Their Base address");
    expect(textarea.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ReviewScreen", () => {
  it("renders amount, destination, checked items, and fires onPay when enabled", () => {
    const onPay = vi.fn();
    render(
      <SendBody>
        <ReviewScreen
          from="stellar"
          to="base"
          address="0x1111111111111111111111111111111111111111"
          onBack={() => {}}
          rows={[
            { label: "You send", value: "25.00 USDC" },
            { label: "Fees", value: "0.05 USDC" },
          ]}
          receive={{ label: "They get", amount: "24.95" }}
          payLabel="Send 25.00 USDC"
          onPay={onPay}
          checks={["Recipient address format verified"]}
        />
      </SendBody>,
    );

    expect(screen.getByText("You send")).toBeTruthy();
    expect(screen.getByText("25.00 USDC")).toBeTruthy();
    expect(screen.getByText("Recipient address format verified")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Send 25.00 USDC" }));
    expect(onPay).toHaveBeenCalledTimes(1);
  });
});

describe("DonePass", () => {
  const baseProps = {
    from: "stellar",
    to: "base",
    address: "0x1111111111111111111111111111111111111111",
    got: { amount: "24.95" },
    paid: "25.00 USDC",
    fees: "0.05 USDC",
    date: "18 Dec",
  };

  it("shows 'Send again' for the sender's own pass and calls onAgain", () => {
    const onAgain = vi.fn();
    render(
      <SendBody>
        <DonePass {...baseProps} onAgain={onAgain} />
      </SendBody>,
    );

    const btn = screen.getByRole("button", { name: "Send again" });
    fireEvent.click(btn);
    expect(onAgain).toHaveBeenCalledTimes(1);
  });

  it("hides 'Send again' on a public receipt pass with custom actions or without onAgain", () => {
    const onAgain = vi.fn();
    render(
      <SendBody>
        <DonePass
          {...baseProps}
          onAgain={onAgain}
          actions={<a href="/transfers">Back to transfers</a>}
        />
      </SendBody>,
    );

    expect(screen.queryByRole("button", { name: "Send again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to transfers" })).toBeTruthy();

    cleanup();
    render(
      <SendBody>
        <DonePass {...baseProps} />
      </SendBody>,
    );
    expect(screen.queryByRole("button", { name: "Send again" })).toBeNull();
  });
});

describe("MovingScreen coin", () => {
  it("walks the coin being sent, not always USDC", () => {
    const { container, rerender } = render(<MovingScreen done={1} nowLine="Sent." coin="USDT0" />);
    const logo = () => container.querySelector(".walker")?.getAttribute("src");
    expect(logo()).toBe("/tokens/usdt0.svg");
    expect(container.querySelector(".road")?.getAttribute("data-coin")).toBe("USDT0");
    rerender(<MovingScreen done={1} nowLine="Sent." />);
    expect(logo()).toBe("/tokens/usdc.svg");
  });
});

describe("AmountField decimal comma", () => {
  /** A parent that holds the dot form, as every send form does. */
  function Harness({ locale, start = "" }: { locale: "en" | "es"; start?: string }) {
    const [value, setValue] = useState(start);
    return (
      <SendBody>
        <AmountField id="send-amount" value={value} onChange={setValue} locale={locale} />
        <output data-testid="held">{value}</output>
      </SendBody>
    );
  }
  const type = (text: string) =>
    fireEvent.change(screen.getByLabelText(/You send|Tú envías/), { target: { value: text } });

  it("hands the form a dot amount while the field keeps what was typed", () => {
    render(<Harness locale="es" />);
    type("12,50");
    expect(screen.getByTestId("held").textContent).toBe("12.50");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("12,50");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks, in the page's language, about an amount that could be thousands", () => {
    render(<Harness locale="es" />);
    type("1,000");
    expect(screen.getByRole("alert").textContent).toContain("¿Querías escribir 1000 o 1,000?");
    expect(screen.getByTestId("held").textContent).toBe("1,000");
  });

  it("shows an amount set from outside (Max) in the page's decimal mark, with no question", () => {
    render(<Harness locale="es" start="1000.5" />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("1000,5");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("rewrites a typed dot into the page's comma when the person leaves the field", () => {
    render(<Harness locale="es" />);
    type("7.25");
    fireEvent.blur(screen.getByRole("textbox"));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("7,25");
    expect(screen.getByTestId("held").textContent).toBe("7.25");
  });

  it("tells an English page to use a dot", () => {
    render(<Harness locale="en" />);
    type("12,50");
    expect(screen.getByRole("alert").textContent).toBe(
      "Use a dot for decimals (for example 12.50) and no commas.",
    );
  });
});
