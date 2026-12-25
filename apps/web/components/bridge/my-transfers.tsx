"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { t as msg } from "../../lib/i18n";
import {
  MAX_MINE,
  MY_TRANSFERS_EVENT,
  type MyTransfer,
  askArrived,
  mergeWithRecord,
  noteArrived,
  readMine,
  sentAgo,
} from "../../lib/my-transfers";
import {
  type RecordedTransfer,
  TRANSFERS_RECORD_PATH,
  recordResultFrom,
} from "../../lib/transfers-record";
import { usePageVisible } from "../../lib/use-page-visible";
import { CHAIN_NAMES, type Chain, ChainGlyph } from "./chain-glyph";
import { useBeneficiaries } from "./use-beneficiaries";

/**
 * "Recent transfers" under the send card (f.html `#recent`): what the connected wallets sent,
 * newest first, "On the way" until it arrives. Read from Xebra's public record by sending wallet,
 * merged with what this device saw leave in the minutes before the record has it. Before a wallet
 * is connected it asks for one; with none sent yet it says where they will show. Never examples.
 */
const SHOWN = 4;
/** How often a transfer still on the way is asked about while the page is in view. */
const ASK_MS = 60_000;

/** Next visible row count when revealing more transfers in steps. */
export function nextVisibleCount(current: number, total: number, step: number = SHOWN): number {
  return Math.min(total, current + step);
}
const name = (c: string) => CHAIN_NAMES[c as Chain] ?? c;
const short = (a: string) =>
  a.length > 13 ? `${a.slice(0, a.startsWith("0x") ? 6 : 4)}…${a.slice(-4)}` : a;

export function MyTransfers({
  senders,
  onConnect,
}: {
  /** The addresses of the wallets connected now. */
  senders: readonly string[];
  onConnect: () => void;
}) {
  const [all, setAll] = useState<MyTransfer[] | null>(null);
  const book = useBeneficiaries();
  useEffect(() => {
    const read = () => setAll(readMine());
    read();
    window.addEventListener(MY_TRANSFERS_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(MY_TRANSFERS_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  // The public record, read once a wallet is connected: it names the sender of each transfer it
  // has read from the chains, so a wallet's sends show on any device. Null until it answers; a
  // record that cannot be read leaves only what this device saw.
  const [record, setRecord] = useState<readonly RecordedTransfer[] | null>(null);
  const connected = senders.length > 0;
  useEffect(() => {
    if (!connected) return;
    let live = true;
    (async () => {
      try {
        const r = await fetch(TRANSFERS_RECORD_PATH);
        if (!r.ok) return;
        const result = recordResultFrom(await r.json());
        if (live && result.ok) setRecord(result.record.transfers);
      } catch {
        // A record that cannot be read leaves what this device saw.
      }
    })();
    return () => {
      live = false;
    };
  }, [connected]);

  const [shown, setShown] = useState(SHOWN);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const rowRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const allRows = useMemo(
    () => (all ? mergeWithRecord(all, record ?? [], senders, MAX_MINE) : []),
    [all, record, senders],
  );
  // Rows the API says have arrived, whatever the record or this device last knew.
  const [landed, setLanded] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(
    () => allRows.slice(0, shown).map((t) => (landed.has(t.tx) ? { ...t, arrived: true } : t)),
    [allRows, shown, landed],
  );
  const visible = usePageVisible();
  const waiting = useRef<MyTransfer[]>([]);
  waiting.current = rows.filter((t) => !t.arrived);
  const waitingKey = waiting.current.map((t) => t.tx).join();
  useEffect(() => {
    if (!visible || waitingKey === "") return;
    let live = true;
    const ask = async () => {
      for (const t of waiting.current) {
        if (!live) return;
        if (!(await askArrived(t))) continue;
        noteArrived(t.tx);
        if (live) setLanded((cur) => new Set(cur).add(t.tx));
      }
    };
    void ask();
    const timer = setInterval(ask, ASK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [visible, waitingKey]);
  const hasMore = shown < allRows.length;

  useEffect(() => {
    if (focusIndex === null) return;
    rowRefs.current[focusIndex]?.focus();
    setFocusIndex(null);
  }, [focusIndex]);

  // Server render and first paint: nothing read yet, so nothing claimed.
  if (all === null) return null;

  const nameFor = (t: MyTransfer) => {
    const b = book.list.find((x) =>
      t.receiver.startsWith("0x")
        ? x.address.toLowerCase() === t.receiver.toLowerCase()
        : x.address === t.receiver,
    );
    // The record does not say who received it; then the row names the chain it went to.
    return b?.name || (t.receiver ? short(t.receiver) : name(t.to));
  };

  return (
    <section className="xs-recent" aria-labelledby="recent-h">
      <div className="rh">
        <h2 id="recent-h">{msg("recent.title")}</h2>
      </div>
      <div className="list">
        {senders.length === 0 ? (
          <div className="blank">
            <p>{msg("recent.connectPrompt")}</p>
            <button type="button" className="sm" onClick={onConnect}>
              {msg("recent.connect")}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="blank">
            <p>{msg("recent.empty")}</p>
          </div>
        ) : (
          rows.map((t, i) =>
            t.href.startsWith("https://") ? (
              <a
                key={t.tx}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                className="tx"
                href={t.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Row t={t} done={t.arrived} to={nameFor(t)} />
              </a>
            ) : (
              <Link
                key={t.tx}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                className="tx"
                href={t.href}
              >
                <Row t={t} done={t.arrived} to={nameFor(t)} />
              </Link>
            ),
          )
        )}
      </div>
      {hasMore && (
        <div style={{ marginTop: 8, textAlign: "center" }}>
          <button
            type="button"
            className="sm"
            onClick={() => {
              const firstNew = shown;
              setShown((prev) => nextVisibleCount(prev, allRows.length));
              setFocusIndex(firstNew);
            }}
          >
            {msg("recent.showMore", undefined, { count: String(allRows.length - shown) })}
          </button>
        </div>
      )}
    </section>
  );
}

const amountOf = ({ amount, coin = "USDC" }: MyTransfer) => {
  if (!amount) return coin;
  return coin === "USDC" ? msg("send.usdcAmount", undefined, { amount }) : `${amount} ${coin}`;
};

/** One row: the pair of chains, what went to whom, and whether it has arrived. */
function Row({ t, done, to }: { t: MyTransfer; done: boolean; to: string }) {
  return (
    <>
      <span className="pair" aria-hidden="true">
        <ChainGlyph chain={t.from as Chain} />
        <ChainGlyph chain={t.to as Chain} />
      </span>
      <span className="what">
        <b className="num">
          <span>{amountOf(t)}</span> <span>{msg("recent.to", undefined, { name: to })}</span>
        </b>
        <small>
          <span>{msg("recent.route", undefined, { from: name(t.from), to: name(t.to) })}</span>{" "}
          <span>· {sentAgo(t.at)}</span>
        </small>
      </span>
      {done ? (
        <span className="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {msg("pass.arrived")}
        </span>
      ) : (
        <span className="status wait">
          <span className="dot" aria-hidden="true" />
          {msg("moving.title")}
        </span>
      )}
    </>
  );
}
