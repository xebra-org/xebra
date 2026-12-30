"use client";

import { useCallback, useEffect, useState } from "react";
import { CHANGED_EVENT, shortAddress } from "../../lib/beneficiaries";
import { t } from "../../lib/i18n";
import {
  SYNC_EVENT,
  SYNC_KEY,
  deleteCopy,
  hasUnsaved,
  keepWithWallet,
  readSync,
  stopHere,
  syncBehind,
  syncReceivers,
} from "../../lib/receiver-sync";
import { deriveVault } from "../../lib/receiver-vault";
import { classifyWalletError } from "../../lib/wallet-error";
import { CannotProveError, PROOF_FAMILIES, canProve } from "../../lib/wallets/sign-proof";
import { type Connection, FAMILY_LABEL } from "../../lib/wallets/types";
import { useOptionalWallets } from "../wallet/wallet-context";

const SAVE_AFTER_MS = 1_500;
const RETRY_MS = 30_000;
const LOOK_AGAIN_MS = 60_000;

/** Runs the sync for the page: on load, after a change, and when the tab is looked at again. */
export function ReceiverSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    let gone = false;
    const run = () => {
      last = Date.now();
      syncReceivers().then(
        () => !gone && hasUnsaved() && later(SAVE_AFTER_MS),
        () => !gone && readSync() && later(RETRY_MS),
      );
    };
    const later = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(run, ms);
    };
    const onChange = () => hasUnsaved() && later(SAVE_AFTER_MS);
    const onLook = () => {
      if (document.visibilityState === "visible" && readSync() && Date.now() - last > LOOK_AGAIN_MS)
        run();
    };
    if (readSync()) run();
    window.addEventListener(CHANGED_EVENT, onChange);
    document.addEventListener("visibilitychange", onLook);
    return () => {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener(CHANGED_EVENT, onChange);
      document.removeEventListener("visibilitychange", onLook);
    };
  }, []);
  return null;
}

/** The wallet this device keeps its receivers with, if any, and whether saving is behind. */
export function useReceiverSync() {
  const [state, setState] = useState<{
    linked: Pick<Connection, "family" | "address"> | null;
    behind: boolean;
  }>({ linked: null, behind: false });
  useEffect(() => {
    const read = () => {
      const sync = readSync();
      // Not before the first save is done: until then the names are still on this device only.
      const vault = sync?.base ? sync.vault : null;
      setState({
        linked: vault ? { family: vault.family, address: vault.address } : null,
        behind: syncBehind(),
      });
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SYNC_KEY || e.key === null) read();
    };
    read();
    window.addEventListener(SYNC_EVENT, read);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SYNC_EVENT, read);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return state;
}

function useKeepers(): Connection[] {
  const connections = useOptionalWallets()?.connections;
  return PROOF_FAMILIES.flatMap((f) => {
    const c = connections?.[f];
    return c && canProve(c) ? [c] : [];
  });
}

/** Whether a connected wallet could keep the receivers. */
export const useCanKeep = (): boolean => useKeepers().length > 0;

type Note = "sync.deleted" | "sync.failed" | "sync.declined" | "sync.cannot";

/** At the foot of the saved receivers: where they are kept, and the way to change it. */
export function ReceiverSyncPanel() {
  const wallets = useOptionalWallets();
  const { linked, behind } = useReceiverSync();
  const keepers = useKeepers().filter(
    (c) => !(linked?.family === c.family && linked.address === c.address),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);

  const attempt = useCallback(async (what: string, work: () => Promise<Note | null>) => {
    setBusy(what);
    setNote(null);
    try {
      setNote(await work());
    } catch (err) {
      if (err instanceof CannotProveError) setNote("sync.cannot");
      else setNote(classifyWalletError(err).kind === "declined" ? "sync.declined" : "sync.failed");
    } finally {
      setBusy(null);
    }
  }, []);

  if (!wallets) return <p className="foot">{t("saved.keptHere")}</p>;

  return (
    <div className="rcv-keep">
      <p>
        {linked
          ? t("sync.on", undefined, {
              chain: FAMILY_LABEL[linked.family],
              address: shortAddress(linked.address),
            })
          : `${t("saved.keptHere")} ${t(keepers.length > 0 ? "sync.pitch" : "sync.connectOffer")}`}
      </p>
      {linked && behind ? <output>{t("sync.behind")}</output> : null}
      <div className="rcv-keep-do">
        {keepers.map((c) => (
          <button
            key={c.family}
            type="button"
            className="sm"
            disabled={busy !== null}
            onClick={() =>
              attempt(c.family, async () => {
                await keepWithWallet(
                  await deriveVault(c.family, c.address, await wallets.prove(c.family)),
                );
                return null;
              })
            }
          >
            {busy === c.family
              ? t("sync.waiting")
              : t("sync.keepWith", undefined, {
                  wallet: c.walletName,
                  address: shortAddress(c.address),
                })}
          </button>
        ))}
        {!linked && keepers.length === 0 ? (
          <button type="button" className="sm" onClick={() => wallets.open(PROOF_FAMILIES)}>
            {t("sync.connect")}
          </button>
        ) : null}
        {linked ? (
          <>
            <button type="button" className="sm" disabled={busy !== null} onClick={stopHere}>
              {t("sync.stop")}
            </button>
            <button
              type="button"
              className="sm"
              disabled={busy !== null}
              onClick={() =>
                attempt("delete", async () => {
                  await deleteCopy();
                  return "sync.deleted";
                })
              }
            >
              {t("sync.delete")}
            </button>
          </>
        ) : null}
      </div>
      <output>{note ? t(note) : null}</output>
    </div>
  );
}
