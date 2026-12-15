import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFlash } from "./flash";

describe("createFlash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the message at once and clears it after two seconds", () => {
    const set = vi.fn();
    const { flash } = createFlash<string>(set);
    flash("Copied");
    expect(set).toHaveBeenLastCalledWith("Copied");
    vi.advanceTimersByTime(1999);
    expect(set).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(set).toHaveBeenLastCalledWith(null);
    expect(set).toHaveBeenCalledTimes(2);
  });

  it("restarts the countdown when flashed again, so the first timer cannot clear the second message", () => {
    const set = vi.fn();
    const { flash } = createFlash<string>(set);
    flash("Could not copy");
    vi.advanceTimersByTime(1500);
    flash("Copied");
    vi.advanceTimersByTime(1500);
    // 3 s since the first flash, but only 1.5 s since the second: still showing.
    expect(set).toHaveBeenLastCalledWith("Copied");
    expect(set).not.toHaveBeenCalledWith(null);
    vi.advanceTimersByTime(500);
    expect(set).toHaveBeenLastCalledWith(null);
  });

  it("does nothing after cancel, as when the screen unmounts mid-countdown", () => {
    const set = vi.fn();
    const { flash, cancel } = createFlash<string>(set);
    flash("Copied");
    cancel();
    vi.advanceTimersByTime(10_000);
    expect(set).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("can be cancelled when nothing is pending", () => {
    const { cancel } = createFlash<string>(vi.fn());
    expect(() => cancel()).not.toThrow();
  });

  it("honours a custom duration", () => {
    const set = vi.fn();
    const { flash } = createFlash<string>(set, 500);
    flash("Copied");
    vi.advanceTimersByTime(500);
    expect(set).toHaveBeenLastCalledWith(null);
  });
});
