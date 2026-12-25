import {
  type ClipboardEvent,
  type KeyboardEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import arcLogo from "../../web/public/chains/arc.webp";
import avalancheLogo from "../../web/public/chains/avalanche.webp";
import baseLogo from "../../web/public/chains/base.webp";
import optimismLogo from "../../web/public/chains/optimism.webp";
import polygonLogo from "../../web/public/chains/polygon.webp";
import { exact, shown } from "./amount.js";
import { type Arrived, Batch, type Stage } from "./batch.js";
import { STELLAR, stellarContract } from "./lib/config.js";
import {
  CHAINS,
  CHAIN_IDS,
  type ChainId,
  type Draft,
  MAX_PAYMENTS,
  type Payment,
  check,
  parseList,
} from "./payments.js";
import { Shell } from "./shell.js";

const LOGOS: Record<ChainId, string> = {
  arc: arcLogo,
  base: baseLogo,
  avalanche: avalancheLogo,
  optimism: optimismLogo,
  polygon: polygonLogo,
};
const SOURCE = "https://github.com/xebra-org/xebra/tree/main/contracts/stellar-batch-router";

const batch = new Batch(async () => (await import("./lib/batch-net.js")).batchNet);

let nextId = 0;
const row = (over: Partial<Draft> = {}): Draft => ({
  chain: "arc",
  address: "",
  amount: "3",
  ...over,
  id: nextId++,
});

/** An address nobody holds a key for. Fine for test USDC, and different on every visit. */
const someone = () =>
  `0x${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
const AMOUNTS = ["3", "4.5", "3.25", "5", "3.75"];
const example = () =>
  CHAIN_IDS.map((chain, i) => row({ chain, address: someone(), amount: AMOUNTS[i] ?? "3" }));

const SAYS: Record<Exclude<Stage, "idle" | "done">, string> = {
  pricing: "Asking the contract for the price",
  funding: "Opening a test account and buying test USDC",
  signing: "You sign once, on Stellar",
  delivering: "Sent. Circle is delivering each payment",
};

function Status({ arrived }: { arrived: Arrived | undefined }) {
  if (!arrived) return null;
  const word = { waiting: "On its way", delivered: "Delivered", failed: "Not delivered" };
  return (
    <span className={`status ${arrived.state}`}>
      <span className="mark" aria-hidden="true" />
      {word[arrived.state]}
      {arrived.link && (
        <a href={arrived.link} target="_blank" rel="noreferrer">
          See it
        </a>
      )}
    </span>
  );
}

function ChainPicker({
  label,
  value,
  locked,
  onChange,
}: {
  label: string;
  value: ChainId;
  locked: boolean;
  onChange: (chain: ChainId) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const face = (id: ChainId) => (
    <>
      <img src={LOGOS[id]} alt="" width={24} height={24} />
      {CHAINS[id].name}
    </>
  );
  const close = () => {
    setOpen(false);
    root.current?.querySelector("button")?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") return close();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLElement>("li button") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = e.key === "ArrowDown" ? 1 : -1;
    items[(at + step + items.length) % items.length]?.focus();
  };
  return (
    <div
      ref={root}
      className="chain"
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="pick"
        aria-label={`${label}: ${CHAINS[value].name}`}
        aria-expanded={open}
        onClick={(e) => {
          // Safari does not focus a clicked button, and the list closes when focus leaves it.
          e.currentTarget.focus();
          setOpen(!open);
        }}
      >
        {face(value)}
        {!locked && (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" />
          </svg>
        )}
      </button>
      {open && !locked && (
        <ul aria-label={label}>
          {CHAIN_IDS.map((id) => (
            <li key={id}>
              <button
                type="button"
                aria-current={id === value ? "true" : undefined}
                // Keeps focus here, so the list is still open when the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(id);
                  close();
                }}
              >
                {face(id)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PaymentRow({
  draft,
  n,
  locked,
  problem,
  gets,
  arrived,
  onChange,
  onRemove,
  onPaste,
}: {
  draft: Draft;
  n: number;
  locked: boolean;
  problem: string | null;
  gets: string | null;
  arrived: Arrived | undefined;
  onChange: (next: Draft) => void;
  onRemove: (() => void) | null;
  onPaste: (e: ClipboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <li className="pay">
      <fieldset disabled={locked}>
        <legend className="vh">Payment {n}</legend>
        <ChainPicker
          label={`Chain for payment ${n}`}
          value={draft.chain}
          locked={locked}
          onChange={(chain) => onChange({ ...draft, chain })}
        />
        <span className="money">
          <input
            aria-label={`Amount for payment ${n}, in USDC`}
            inputMode="decimal"
            autoComplete="off"
            value={draft.amount}
            onChange={(e) => onChange({ ...draft, amount: e.target.value })}
          />
          <span className="soft">USDC</span>
        </span>
        <input
          className="to mono"
          aria-label={`Address for payment ${n}`}
          aria-invalid={problem !== null}
          placeholder="0x address"
          autoComplete="off"
          spellCheck={false}
          value={draft.address}
          onPaste={onPaste}
          onChange={(e) => onChange({ ...draft, address: e.target.value })}
        />
        {onRemove && !locked && (
          <button
            type="button"
            className="drop"
            onClick={onRemove}
            aria-label={`Remove payment ${n}`}
          >
            ✕
          </button>
        )}
      </fieldset>
      {problem && (
        <p className="err" role="alert">
          {problem}
        </p>
      )}
      {(gets || arrived) && (
        <p className="after">
          <span className="soft num">{gets && `Gets about ${gets} USDC`}</span>
          <Status arrived={arrived} />
        </p>
      )}
    </li>
  );
}

export function BatchApp() {
  const s = useSyncExternalStore(batch.subscribe, batch.get);
  const [rows, setRows] = useState(example);
  const [tried, setTried] = useState(false);
  const [pasteProblem, setPasteProblem] = useState<string | null>(null);

  const checks = rows.map(check);
  const payments = checks.flatMap((c): Payment[] => ("payment" in c ? [c.payment] : []));
  const total = payments.reduce((sum, p) => sum + p.amount, 0n);
  const locked = s.stage !== "idle";
  const fees = s.payments.reduce((sum, p) => sum + p.price.fee, 0n);
  const people = rows.length === 1 ? "1 person" : `${rows.length} people`;
  const delivered = s.arrived.filter((a) => a.state === "delivered").length;

  const pay = (spoil: boolean) => {
    setTried(true);
    if (payments.length === rows.length) void batch.pay(payments, { spoil });
  };
  const again = () => {
    batch.reset();
    setTried(false);
    setRows(example());
  };
  /** A pasted list replaces the rows; a pasted address is left to the field. */
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!/\S[\s,;]+\S/.test(text.trim())) return;
    e.preventDefault();
    const list = parseList(text);
    if ("problem" in list) return setPasteProblem(list.problem);
    setPasteProblem(null);
    setRows(list.map((r) => row(r)));
  };

  return (
    <Shell at="/batch">
      <h1>Pay five people on five chains. Sign once.</h1>
      <p className="lead">
        One Stellar transaction carries every payment, and Circle delivers each one. If any payment
        cannot go, none of them do.
      </p>

      <section className="card" aria-label="Payments">
        <ol className="pays">
          {rows.map((draft, i) => {
            const checked = checks[i];
            const priced = s.payments[i];
            return (
              <PaymentRow
                key={draft.id}
                draft={draft}
                n={i + 1}
                locked={locked}
                problem={tried && checked && "problem" in checked ? checked.problem : null}
                gets={priced ? shown(priced.amount * 10n - priced.price.fee, 7) : null}
                arrived={s.arrived[i]}
                onChange={(next) => setRows(rows.map((r) => (r.id === next.id ? next : r)))}
                onRemove={
                  rows.length > 1 ? () => setRows(rows.filter((r) => r.id !== draft.id)) : null
                }
                onPaste={onPaste}
              />
            );
          })}
        </ol>
        {!locked && (
          <div className="more">
            {rows.length < MAX_PAYMENTS ? (
              <button type="button" className="text" onClick={() => setRows([...rows, row()])}>
                Add a payment
              </button>
            ) : (
              <span className="soft">Five fit in one signature.</span>
            )}
            <span className="soft">You can paste a list into any address.</span>
          </div>
        )}
        {pasteProblem && (
          <p className="err" role="alert">
            {pasteProblem}
          </p>
        )}

        <div className="todo" aria-live="polite">
          {s.stage === "idle" && (
            <>
              <h2>
                {s.refused
                  ? "Refused. Nobody was paid."
                  : `${exact(total, 6)} test USDC to ${people}`}
              </h2>
              <p className="soft">
                {s.refused
                  ? "One payment could not go, so the contract refused all of them and the money stayed where it was. Now send them properly."
                  : "No wallet needed. The page gets the test USDC and signs with a throwaway account."}
              </p>
              {s.error && (
                <p className="err" role="alert">
                  {s.error}
                </p>
              )}
              <button type="button" onClick={() => pay(false)}>
                {s.error ? "Try again" : `Pay ${people}`}
              </button>
              {!s.refused && rows.length > 1 && (
                <button type="button" className="second" onClick={() => pay(true)}>
                  Spoil one payment first
                </button>
              )}
            </>
          )}
          {s.stage !== "idle" && (
            <>
              <h2>
                {s.stage === "done"
                  ? delivered === rows.length
                    ? `${people} paid with one signature`
                    : `Sent. ${delivered} of ${rows.length} delivered so far`
                  : SAYS[s.stage]}
              </h2>
              <p className="soft">
                {fees > 0n && `Fees, delivery included: ${shown(fees, 7)} USDC. `}
                {s.link && (
                  <a href={s.link} target="_blank" rel="noreferrer">
                    See the one transaction
                  </a>
                )}
              </p>
              {s.stage === "delivering" && (
                <p className="soft">
                  This usually takes under a minute. You can leave: everything is already sent.
                </p>
              )}
              {s.stage === "done" && (
                <button type="button" onClick={again}>
                  Pay somebody else
                </button>
              )}
            </>
          )}
        </div>
      </section>

      <section className="how">
        <h2>How it works</h2>
        <ol>
          <li>
            <b>One signature covers the list.</b> The router contract hands each payment to Xebra's
            bridge contract inside a single transaction.
          </li>
          <li>
            <b>All or nothing.</b> If one payment is refused, the whole transaction is undone. There
            is no half-paid list to sort out.
          </li>
          <li>
            <b>The price is fixed before you sign.</b> If the fee went up in between, nothing is
            sent.
          </li>
          <li>
            <b>Circle delivers.</b> The people you pay get real USDC on their own chain and need no
            gas.
          </li>
        </ol>
      </section>

      <section className="how">
        <h2>What is real here</h2>
        <p>
          The payments are real transactions on Stellar testnet and on each destination's testnet.
          The example addresses are random, so nobody can spend what they get. "Spoil one payment"
          sets the last payment's fee limit to zero; the live contract refuses the batch before
          anything is sent. Five is Stellar's limit for one transaction. The router has no owner and
          holds no money. It is not audited and not on mainnet.
        </p>
        <p className="links">
          <a href={SOURCE}>Contract source and proof</a>
          <a href={stellarContract(STELLAR.batchRouter)}>Contract on Stellar testnet</a>
        </p>
      </section>
    </Shell>
  );
}
