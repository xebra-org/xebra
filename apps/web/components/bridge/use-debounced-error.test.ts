import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AMOUNT_ERROR_DELAY_MS, createAmountErrorDelay } from "./use-debounced-error";

describe("createAmountErrorDelay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows format errors immediately without waiting", () => {
    const shown: Array<string | null> = [];
    const ctrl = createAmountErrorDelay((m) => shown.push(m));
    ctrl.update("Type the amount in numbers, like 25 or 25.50.", null);
    expect(shown.at(-1)).toBe("Type the amount in numbers, like 25 or 25.50.");
    ctrl.dispose();
  });

  it("waits 600 ms before showing minimum/balance errors and cancels when typing continues", () => {
    const shown: Array<string | null> = [];
    const ctrl = createAmountErrorDelay((m) => shown.push(m));

    // User types "1" (below minimum): should stay quiet while typing.
    ctrl.update(null, "The smallest transfer is about 2 USDC.");
    expect(shown.at(-1)).toBeNull();

    // After 300 ms, user types "5" -> "15" (valid): minimum error never flashes.
    vi.advanceTimersByTime(300);
    ctrl.update(null, null);
    vi.advanceTimersByTime(AMOUNT_ERROR_DELAY_MS);
    expect(shown.at(-1)).toBeNull();

    // If user stops on "1", the error appears after 600 ms.
    ctrl.update(null, "The smallest transfer is about 2 USDC.");
    vi.advanceTimersByTime(AMOUNT_ERROR_DELAY_MS - 1);
    expect(shown.at(-1)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(shown.at(-1)).toBe("The smallest transfer is about 2 USDC.");
    ctrl.dispose();
  });

  it("shows a pending minimum/balance error immediately on blur", () => {
    const shown: Array<string | null> = [];
    const ctrl = createAmountErrorDelay((m) => shown.push(m));
    ctrl.update(null, "Not enough USDC in your wallet.");
    expect(shown.at(-1)).toBeNull();
    ctrl.blur();
    expect(shown.at(-1)).toBe("Not enough USDC in your wallet.");
    ctrl.dispose();
  });
});
