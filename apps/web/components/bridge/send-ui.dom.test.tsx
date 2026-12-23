import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AddressField,
  AmountField,
  CoinChooser,
  DonePass,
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
  const field = (props: Record<string, unknown> = {}) => (
    <SendBody>
      <AmountField id="send-amount" value="5" onChange={() => {}} {...props} />
    </SendBody>
  );

  it("is a plain label, not a control, while a route carries one coin", () => {
    render(field({ coins: ["USDC"], onCoinChange: () => {} }));
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("is a native select of the route's coins when it carries more, and tells the page the choice", () => {
    const onCoinChange = vi.fn();
    render(field({ coin: "USDC", coins: ["USDC", "USDT0"], onCoinChange }));
    const select = screen.getByRole("combobox", { name: "Coin you send" });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["USDC", "USDT0"]);
    fireEvent.change(select, { target: { value: "USDT0" } });
    expect(onCoinChange).toHaveBeenCalledWith("USDT0");
  });

  it("stays a label when the page does not listen for a change", () => {
    render(field({ coins: ["USDC", "USDT0"] }));
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("can be switched off with the rest of the field", () => {
    render(field({ coins: ["USDC", "USDT0"], onCoinChange: () => {}, disabled: true }));
    expect((screen.getByRole("combobox") as HTMLSelectElement).disabled).toBe(true);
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

describe("CoinChooser", () => {
  it("offers the coins the route carries, and nothing when it carries only one", () => {
    const { container, rerender } = render(
      <CoinChooser coin="USDC" coins={["USDC", "USDT0", "PYUSD"]} onChange={() => undefined} />,
    );
    const select = screen.getByLabelText("Coin you send") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["USDC", "USDT0", "PYUSD"]);
    rerender(<CoinChooser coin="USDC" coins={["USDC"]} onChange={() => undefined} />);
    expect(container.querySelector("select")).toBeNull();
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
