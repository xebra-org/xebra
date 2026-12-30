// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSync, stopHere } from "../../lib/receiver-sync";
import { CannotProveError } from "../../lib/wallets/sign-proof";
import { WalletContext, type WalletContextValue } from "../wallet/wallet-context";
import { ReceiverSyncPanel } from "./receiver-sync";

const G = "GCTKQAVT2YZBOJTZI2BZQG3O7NCZLS5D5UBCV7NHTR4Y2XG5OBC3BDQ5";
const prove = vi.fn();
const open = vi.fn();
let row: unknown;
let saving: Promise<void> | null;

const panel = (connected: boolean) => {
  const value = {
    connections: connected
      ? {
          stellar: {
            family: "stellar",
            walletKey: "stellar:freighter",
            walletName: "Freighter",
            address: G,
          },
        }
      : {},
    prove,
    open,
  } as unknown as WalletContextValue;
  return render(
    <WalletContext.Provider value={value}>
      <ReceiverSyncPanel />
    </WalletContext.Provider>,
  );
};

beforeEach(() => {
  row = null;
  saving = null;
  prove.mockReset().mockResolvedValue(new Uint8Array(64).fill(1));
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    if (init.method === "PUT") await saving;
    if (init.method === "PUT")
      row = { blob: JSON.parse(init.body as string).blob, rev: 1, born: 1 };
    if (init.method === "DELETE") row = null;
    return Response.json({ row });
  });
});
afterEach(() => {
  cleanup();
  stopHere();
  vi.unstubAllGlobals();
});

describe("ReceiverSyncPanel", () => {
  it("offers a wallet when none is connected", () => {
    panel(false);
    fireEvent.click(screen.getByRole("button", { name: "Connect a wallet" }));
    expect(open).toHaveBeenCalled();
  });

  it("keeps the list with the wallet, then stops or deletes", async () => {
    panel(true);
    fireEvent.click(screen.getByRole("button", { name: "Keep with Freighter GCTKQA…BDQ5" }));
    await screen.findByText(/Kept with your Stellar wallet GCTKQA…BDQ5/);
    expect(prove).toHaveBeenCalledWith("stellar");
    const remove = screen.getByRole("button", { name: "Delete the saved copy" });
    await waitFor(() => expect((remove as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(remove);
    await screen.findByText("Deleted. These names are now on this device only.");
    expect(row).toBeNull();
  });

  it("says it is kept with the wallet only once it is saved", async () => {
    let finish = () => {};
    saving = new Promise((done) => {
      finish = done;
    });
    panel(true);
    fireEvent.click(screen.getByRole("button", { name: /Keep with/ }));
    await waitFor(() => expect(readSync()).not.toBeNull());
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.queryByText(/Kept with your/)).toBeNull();
    expect(screen.getByText(/Kept on this device only/)).toBeTruthy();
    finish();
    await screen.findByText(/Kept with your Stellar wallet/);
  });

  it.each([
    [{ code: 4001, message: "User rejected the request" }, /You didn't sign/],
    [new CannotProveError(), /can't be used for this/],
    [new Error("boom"), /nothing was changed. Try again/],
  ])("says what happened when it could not (%#)", async (err, words) => {
    prove.mockRejectedValue(err);
    panel(true);
    fireEvent.click(screen.getByRole("button", { name: /Keep with/ }));
    await screen.findByText(words);
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: /Keep with/ }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(row).toBeNull();
  });
});
