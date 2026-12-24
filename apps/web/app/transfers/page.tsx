import Link from "next/link";
import { redirect } from "next/navigation";
import { CHAIN_NAMES } from "../../components/bridge/chain-glyph";
import { SiteFooter } from "../../components/site/site-footer";
import { ContentHeader } from "../../components/site/site-nav";
import { env } from "../../lib/env";
import { formatInteger, formatUsdcDisplay, formatUtcDateTime } from "../../lib/format-locale";
import { type MessageKey, t as msg, pluralKey } from "../../lib/i18n";
import { rich } from "../../lib/i18n/rich";
import { readRecordJson } from "../../lib/server/transfers-store";
import { pageMetadata } from "../../lib/site";
import {
  type RecordedTransfer,
  TRANSFERS_RECORD_PATH,
  recordResultFrom,
} from "../../lib/transfers-record";
import { finishHref } from "./finish-link";
import { resolveHashLookup } from "./hash-lookup";
import { receiptHref } from "./receipt";
import { sourcesOff } from "./sources-off";

// The record is rewritten through the day; read it again every half hour.
export const revalidate = 1800;

export const metadata = pageMetadata({
  title: msg("transfers.metaTitle"),
  description: msg("transfers.metaDescription"),
  path: "/transfers",
});

const SOURCE_CODE =
  "https://github.com/xebra-org/xebra/blob/main/apps/web/scripts/lib/record-run.mjs";

const chainName = (id: string | null) =>
  id === null ? null : ((CHAIN_NAMES as Record<string, string>)[id] ?? id);

const usdc = (n: number | null) =>
  n === null ? null : formatUsdcDisplay(n, { minDecimals: 2, maxDecimals: n < 1 ? 4 : 2 });

/** An amount with its coin where the coin is not USDC (the page's own unit, so USDC stays bare). */
const withCoin = (n: number | null, coin: string) => {
  const text = usdc(n);
  return text !== null && coin !== "USDC" ? `${text} ${coin}` : text;
};

function proofLabel(t: RecordedTransfer): string {
  if (t.proof === "layerzero") return msg("transfers.proof.layerzero");
  if (t.proof === "contract") return msg("transfers.proof.contract");
  if (t.proof === "fee-in-burn") return msg("transfers.proof.feeInBurn");
  if (t.proof === "relayed") return msg("transfers.proof.relayed");
  if (t.proof === "listed") return msg("transfers.proof.listed");
  return msg(t.tagged ? "transfers.proof.tagged" : "transfers.proof.fee");
}

const count = (n: number, one: MessageKey, few: MessageKey, many: MessageKey) =>
  msg(pluralKey(n, one, few, many), undefined, { count: formatInteger(n) });

const transferCount = (n: number) =>
  count(
    n,
    "transfers.count.transferOne",
    "transfers.count.transferFew",
    "transfers.count.transferMany",
  );

const when = (iso: string) => formatUtcDateTime(iso);

const short = (tx: string) => (tx.length > 14 ? `${tx.slice(0, 6)}...${tx.slice(-6)}` : tx);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tx?: string }>;
}) {
  const result = recordResultFrom(await readRecordJson());
  const params = await searchParams;
  const lookup = resolveHashLookup(result, params.tx);
  if (lookup.kind === "found") redirect(lookup.href);
  const totals = result.ok ? result.record.totals : null;
  return (
    <>
      <ContentHeader current="/transfers" />
      <main id="content" className="mx-auto w-full max-w-4xl px-4 pt-14 sm:px-5 sm:pt-20">
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-bone sm:text-4xl">
          {totals && totals.transfers > 0
            ? msg("transfers.heading", undefined, {
                transfers: transferCount(totals.transfers),
                chains: count(
                  totals.chains,
                  "transfers.count.chainOne",
                  "transfers.count.chainFew",
                  "transfers.count.chainMany",
                ),
              })
            : msg("transfers.headingEmpty")}
        </h1>
        <p className="mt-4 max-w-[60ch] text-[0.9375rem] leading-relaxed text-pretty text-bone/60">
          {msg("transfers.intro")}
        </p>

        <form
          method="get"
          action="/transfers"
          className="mt-8 flex flex-col gap-2 sm:flex-row sm:items-center"
          aria-label={msg("transfers.lookup.form")}
        >
          <label htmlFor="tx-lookup" className="sr-only">
            {msg("transfers.lookup.label")}
          </label>
          <input
            id="tx-lookup"
            name="tx"
            type="text"
            defaultValue={params.tx ?? ""}
            placeholder={msg("transfers.lookup.placeholder")}
            autoComplete="off"
            spellCheck={false}
            className="w-full flex-1 border border-bone/20 bg-transparent px-3 py-2 text-sm text-bone placeholder:text-bone/40"
          />
          <button
            type="submit"
            className="border border-bone/30 px-4 py-2 text-sm font-medium text-bone hover:border-bone/60"
          >
            {msg("transfers.lookup.submit")}
          </button>
        </form>
        {(lookup.kind === "missing" || lookup.kind === "unreadable") && (
          <output className="mt-3 block text-sm text-bone/70">
            {msg(
              lookup.kind === "missing"
                ? "transfers.lookup.missing"
                : "transfers.lookup.unreadable",
            )}
            <Link href={lookup.claimHref} className="underline">
              {msg("transfers.lookup.claim")}
            </Link>
            .
          </output>
        )}

        {!result.ok ? (
          <div className="mt-12 border border-bone/15 p-5 text-sm leading-relaxed text-bone/70">
            {msg("transfers.unreadable")}
          </div>
        ) : (
          <>
            <dl className="mt-12 grid grid-cols-2 gap-6 border-y border-bone/10 py-6 sm:grid-cols-4">
              <Stat
                label={msg("transfers.stat.transfers")}
                value={formatInteger(result.record.totals.transfers)}
              />
              <Stat
                label={msg("transfers.stat.moved")}
                value={usdc(result.record.totals.usdcSent) ?? "0"}
              />
              <Stat
                label={msg("transfers.stat.chains")}
                value={formatInteger(result.record.totals.chains)}
              />
              <Stat
                label={msg("transfers.stat.routes")}
                value={formatInteger(result.record.totals.routes)}
              />
            </dl>

            {result.record.transfers.length === 0 ? (
              <p className="mt-10 text-sm text-bone/60">{msg("transfers.empty")}</p>
            ) : (
              <TransferList transfers={result.record.transfers} off={sourcesOff()} />
            )}

            {Object.entries(result.record.contracts)
              .filter(([, c]) => c.counted > c.listed)
              .map(([chain, c]) => (
                <p key={chain} className="mt-6 max-w-[65ch] text-xs leading-relaxed text-bone/50">
                  {msg(
                    pluralKey(
                      c.listed,
                      "transfers.counted.listedOne",
                      "transfers.counted.listedFew",
                      "transfers.counted.listedMany",
                    ),
                    undefined,
                    {
                      chain: chainName(chain) ?? chain,
                      transfers: transferCount(c.counted),
                      listed: String(c.listed),
                    },
                  )}{" "}
                  {c.counted - c.listed === 1
                    ? msg("transfers.counted.otherOne")
                    : msg(
                        // Exactly one has its own sentence. 21 is "one" in Russian, but it
                        // still needs its number.
                        pluralKey(
                          c.counted - c.listed,
                          "transfers.counted.otherMany",
                          "transfers.counted.otherFew",
                          "transfers.counted.otherMany",
                        ),
                        undefined,
                        { count: String(c.counted - c.listed) },
                      )}
                </p>
              ))}
            {Object.keys(result.record.contracts).length === 0 &&
              Object.entries(result.record.coverage).map(([source, since]) => (
                <p key={source} className="mt-6 text-xs text-bone/50">
                  {msg("transfers.coverage", undefined, {
                    chain: chainName(source) ?? source,
                    date: when(since),
                  })}
                </p>
              ))}
            <p className="mt-2 text-xs text-bone/40">
              {msg("transfers.lastRead", undefined, { date: when(result.record.updatedAt) })}
            </p>
          </>
        )}

        <section className="mt-16 max-w-[65ch] space-y-3 text-sm leading-relaxed text-bone/60">
          <h2 className="text-base font-medium text-bone">{msg("transfers.proofHeading")}</h2>
          <p>
            <span className="text-bone">{msg("transfers.explain.contractTerm")}</span>{" "}
            {msg("transfers.explain.contract")}
          </p>
          <p>
            <span className="text-bone">{msg("transfers.explain.feeInBurnTerm")}</span>{" "}
            {rich("transfers.explain.feeInBurn", {
              note: <code className="font-mono text-bone/80">xebra</code>,
            })}
          </p>
          <p>
            <span className="text-bone">{msg("transfers.explain.taggedTerm")}</span>{" "}
            {msg("transfers.explain.tagged")}
          </p>
          <p>
            <span className="text-bone">{msg("transfers.explain.relayedTerm")}</span>{" "}
            {msg("transfers.explain.relayed")}
          </p>
          <p>
            <span className="text-bone">{msg("transfers.explain.listedTerm")}</span>{" "}
            {msg("transfers.explain.listed")}
          </p>
          <p>
            {rich("transfers.source", {
              code: (
                <a href={SOURCE_CODE} className="text-signal underline underline-offset-2">
                  {msg("transfers.source.code")}
                </a>
              ),
              file: (
                <a
                  href={TRANSFERS_RECORD_PATH}
                  className="text-signal underline underline-offset-2"
                >
                  {msg("transfers.source.file")}
                </a>
              ),
              fees: (
                <Link href="/fees" className="text-signal underline underline-offset-2">
                  {msg("transfers.source.fees")}
                </Link>
              ),
            })}
          </p>
        </section>
      </main>
      <SiteFooter
        wrapperContractId={env.cctpWrapperContractId}
        contractLabel={msg("transfers.stellarContract")}
        wide
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-bone/45">{label}</dt>
      <dd className="mt-1 font-mono text-2xl tabular-nums text-bone">{value}</dd>
    </div>
  );
}

function TransferList({
  transfers,
  off,
}: { transfers: RecordedTransfer[]; off: ReadonlySet<string> }) {
  const finish = (t: RecordedTransfer) => finishHref(t, off);
  return (
    <div className="mt-10">
      {transfers.some((t) => finish(t)) && (
        <p className="mb-8 max-w-[65ch] text-sm leading-relaxed text-pretty text-ink2">
          {rich("transfers.unrecorded", {
            finish: <span className="font-medium text-bone">{msg("transfers.finish")}</span>,
          })}
        </p>
      )}
      {/* Wide screens: a table. */}
      <table className="hidden w-full text-left text-sm md:table">
        <thead>
          <tr className="text-xs text-bone/45">
            <th className="pb-3 font-normal">{msg("transfers.column.when")}</th>
            <th className="pb-3 font-normal">{msg("transfers.column.route")}</th>
            <th className="pb-3 text-right font-normal">{msg("transfers.column.sent")}</th>
            <th className="pb-3 text-right font-normal">{msg("transfers.column.fee")}</th>
            <th className="pb-3 pl-6 font-normal">{msg("transfers.column.proof")}</th>
            <th className="pb-3 font-normal">{msg("transfers.column.transactions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-bone/[0.07]">
          {transfers.map((t) => (
            <tr key={t.id} className="text-bone/80">
              <td className="py-3 pr-4 whitespace-nowrap text-bone/60">{when(t.at)}</td>
              <td className="py-3 pr-4">
                <Link href={receiptHref(t)} className={ROUTE_LINK}>
                  {route(t)}
                </Link>
              </td>
              <td className="py-3 text-right font-mono tabular-nums">
                {withCoin(t.amount, t.coin) ?? "-"}
              </td>
              <td className="py-3 text-right font-mono tabular-nums">
                {withCoin(t.xebraFee, t.coin) ?? "-"}
              </td>
              <td className="py-3 pl-6 text-bone/60">{proofLabel(t)}</td>
              <td className="py-3 whitespace-nowrap">
                <TxLinks t={t} />
                <FinishLink href={finish(t)} className="mt-2 flex w-fit" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones: one block per transfer. */}
      <ul className="space-y-6 md:hidden">
        {transfers.map((t) => (
          <li key={t.id} className="border-l border-bone/15 pl-4 text-sm">
            <p className="text-bone">
              <Link href={receiptHref(t)} className={ROUTE_LINK}>
                {route(t)}
              </Link>
            </p>
            <p className="mt-1 font-mono tabular-nums text-bone/80">
              {usdc(t.amount)
                ? msg("transfers.amount", undefined, { amount: usdc(t.amount) ?? "", coin: t.coin })
                : msg("transfers.noAmount")}
              {usdc(t.xebraFee)
                ? msg("transfers.fee", undefined, { amount: usdc(t.xebraFee) ?? "" })
                : ""}
            </p>
            <p className="mt-1 text-xs text-bone/50">
              {msg("transfers.rowMeta", undefined, { date: when(t.at), proof: proofLabel(t) })}
            </p>
            <p className="mt-1">
              <TxLinks t={t} />
            </p>
            <FinishLink href={finish(t)} className="mt-3 flex w-full sm:w-fit" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function route(t: RecordedTransfer): string {
  const from = chainName(t.source) ?? t.source;
  const to = chainName(t.to);
  return to
    ? msg("transfers.route", undefined, { from, to })
    : msg("transfers.routeFrom", undefined, { from });
}

/** The route opens the transfer's receipt. */
const ROUTE_LINK =
  "inline-flex min-h-6 items-center underline decoration-line underline-offset-4 hover:decoration-current";

const LINK =
  "font-mono text-xs text-signal underline underline-offset-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-signal";

/** The send, and the delivery when the record has it. */
function TxLinks({ t }: { t: RecordedTransfer }) {
  return (
    <>
      <a href={t.sourceTxUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
        {short(t.sourceTx)}
      </a>
      {t.deliveryTx && t.deliveryTxUrl ? (
        <>
          <span className="px-1.5 text-xs text-bone/55">{msg("transfers.then")}</span>
          <a href={t.deliveryTxUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
            {short(t.deliveryTx)}
          </a>
        </>
      ) : null}
    </>
  );
}

/**
 * The way into `/claim` for a transfer whose delivery the record has not seen. A link, not a
 * button: it opens the claim page, which checks with Circle and the chain before anything is signed.
 */
function FinishLink({ href, className }: { href: string | null; className: string }) {
  if (!href) return null;
  return (
    <Link
      href={href}
      className={`${className} min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-line bg-field px-4 text-sm font-semibold text-bone transition-colors duration-400 ease-haptic hover:bg-line active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal`}
    >
      {msg("transfers.finish")}
    </Link>
  );
}
