"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CHECK_PENDING, CHECK_STEP } from "../../../components/bridge/progress-words";
import { DonePass, MovingScreen, chainName } from "../../../components/bridge/send-ui";
import { getDelivery } from "../../../lib/circle-status";
import { t as msg } from "../../../lib/i18n";
import { type Stamp, receiptActions, stampFor } from "../receipt";

type Props = {
  transfer: {
    source: string;
    to: string | null;
    sourceTx: string;
    sourceTxUrl: string;
    deliveryTxUrl: string | null;
    /** The coin sent. Absent: USDC. */
    coin?: string;
  };
  figures: { sent: string | null; fees: string | null; date: string; arrival: string | null };
  /** The CCTP domain to ask Circle with, `"stellar"` for a Stellar burn, `null` when it cannot be asked. */
  domain: number | "stellar" | null;
  /** The claim page link, when it can finish this transfer. */
  finish: string | null;
  shareUrl: string;
};

const POLL_MS = 20_000;

/**
 * The receipt. A delivery the record already has is final. Otherwise Circle is asked how it is
 * getting on, and asked again while it is moving, so the page never calls it arrived on a guess.
 */
export function ReceiptView({ transfer: t, figures, domain, finish, shareUrl }: Props) {
  const coin = t.coin ?? "USDC";
  const recorded = t.deliveryTxUrl !== null;
  const [stamp, setStamp] = useState<Stamp | "checking">(recorded ? "arrived" : "checking");
  // Bumped by Try again: asks Circle afresh.
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks again on Try again
  useEffect(() => {
    if (recorded) return;
    if (domain === null) {
      setStamp("unknown");
      return;
    }
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const view = await getDelivery(t.sourceTx, domain === "stellar" ? undefined : domain);
      if (stop) return;
      const next = stampFor({
        recorded: false,
        state: view.status === "known" ? view.state : null,
      });
      setStamp(next);
      if (next === "moving") timer = setTimeout(ask, POLL_MS);
    };
    void ask();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [recorded, domain, t.sourceTx, attempt]);

  const back = (
    <Link href="/transfers" className="back">
      {msg("receipt.all")}
    </Link>
  );
  const details = [
    <a key="src" href={t.sourceTxUrl} target="_blank" rel="noopener noreferrer">
      {msg("receipt.sourceTx", undefined, {
        tx: `${t.sourceTx.slice(0, 6)}…${t.sourceTx.slice(-4)}`,
      })}
    </a>,
    ...(t.deliveryTxUrl
      ? [
          <a key="mint" href={t.deliveryTxUrl} target="_blank" rel="noopener noreferrer">
            {msg("receipt.deliveryTx")}
          </a>,
        ]
      : []),
  ];
  const strip = [
    ...(figures.fees ? [{ label: msg("receipt.fees"), value: figures.fees }] : []),
    ...(figures.arrival ? [{ label: msg("receipt.arrival"), value: figures.arrival }] : []),
    { label: msg("receipt.date"), value: figures.date },
  ];

  if (stamp === "arrived") {
    return (
      <div className="xs">
        {back}
        <DonePass
          title={msg("receipt.title")}
          from={t.source}
          to={t.to ?? ""}
          address=""
          got={
            figures.sent
              ? {
                  label: msg("receipt.sent"),
                  amount: figures.sent.replace(` ${coin}`, ""),
                  coin,
                }
              : null
          }
          date={figures.date}
          strip={strip}
          stamp={msg("receipt.arrived")}
          actions={
            <Link href="/#bridge" className="primary">
              {msg("receipt.sendUsdc")}
            </Link>
          }
          share={{ text: msg("receipt.shareText").replace("USDC", coin), url: shareUrl }}
          details={details}
        />
      </div>
    );
  }

  const from = chainName(t.source);
  const to = t.to ? chainName(t.to) : null;
  const title = msg(
    stamp === "finish"
      ? "receipt.needsFinishing"
      : stamp === "moving"
        ? "receipt.onTheWay"
        : "receipt.title",
  );
  const nowLine =
    stamp === "checking"
      ? msg("receipt.checking")
      : stamp === "moving"
        ? CHECK_PENDING
        : stamp === "finish"
          ? msg("receipt.failed")
          : stamp === "signed"
            ? msg("receipt.signed")
            : msg(domain === null ? "receipt.cannotAsk" : "receipt.checkFailed");
  const sent = figures.sent ? `${figures.sent} ` : "";
  const actions = receiptActions(stamp, finish, domain !== null);
  return (
    <div className="xs">
      {back}
      <MovingScreen
        coin={coin}
        title={title}
        lede={
          to
            ? msg("receipt.ledeTo", undefined, { sent, from, to, date: figures.date })
            : msg("receipt.lede", undefined, { sent, from, date: figures.date })
        }
        steps={[
          msg("receipt.step.approve"),
          msg("receipt.step.leaves", undefined, { chain: from }),
          CHECK_STEP,
          msg("receipt.step.receive"),
        ]}
        done={stamp === "finish" || stamp === "signed" ? 3 : 2}
        nowLine={nowLine}
        stuck={msg("receipt.stuck")}
      >
        {actions.finish && finish && (
          <Link href={finish} className="primary mt-4">
            {msg("receipt.finish")}
          </Link>
        )}
        {actions.retry && (
          <button
            type="button"
            className="primary mt-4"
            onClick={() => {
              setStamp("checking");
              setAttempt((n) => n + 1);
            }}
          >
            {msg("receipt.retry")}
          </button>
        )}
        <details className="more">
          <summary>{msg("receipt.details")}</summary>
          <ul className="num">
            {details.map((d) => (
              <li key={d.key}>{d}</li>
            ))}
          </ul>
        </details>
      </MovingScreen>
    </div>
  );
}
