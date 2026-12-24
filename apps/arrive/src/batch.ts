/** Paying a list of people, with no React in it. */
import type { BatchNet } from "./lib/batch-net.js";
import type { Delivery } from "./lib/circle.js";
import { stellarTx } from "./lib/config.js";
import type { PricedPayment } from "./lib/stellar.js";
import { sayError, until } from "./lib/wait.js";
import { CHAINS, type Payment } from "./payments.js";

export type Stage = "idle" | "pricing" | "funding" | "signing" | "delivering" | "done";

export interface Arrived {
  state: Delivery["state"];
  link?: string;
}

export interface BatchState {
  stage: Stage;
  /** The batch being paid, in the order of the list. */
  payments: readonly PricedPayment[];
  /** One for each payment. */
  arrived: readonly Arrived[];
  link: string | null;
  error: string | null;
  /** The last attempt was refused whole, on purpose. */
  refused: boolean;
}

const FRESH: BatchState = {
  stage: "idle",
  payments: [],
  arrived: [],
  link: null,
  error: null,
  refused: false,
};

/**
 * Which report belongs to which payment. Two payments can be identical, so each report is used once;
 * identical ones are interchangeable.
 */
export function matchDeliveries(
  payments: readonly PricedPayment[],
  found: readonly Delivery[],
): Arrived[] {
  const left = [...found];
  return payments.map((p) => {
    const i = left.findIndex(
      (d) =>
        d.domain === CHAINS[p.chain].domain &&
        d.recipient === p.address.toLowerCase() &&
        d.burned === p.price.burned,
    );
    const report = i < 0 ? undefined : left.splice(i, 1)[0];
    if (!report) return { state: "waiting" };
    return report.tx
      ? { state: report.state, link: `${CHAINS[p.chain].explorer}/tx/${report.tx}` }
      : { state: report.state };
  });
}

export class Batch {
  private state = FRESH;
  private readonly listeners = new Set<() => void>();
  /** An account opened for a batch that was then not paid: its money is still there. */
  private account: { secret: string; usdc: bigint } | null = null;

  constructor(
    private readonly loadNet: () => Promise<BatchNet>,
    private readonly everyMs = 3000,
  ) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  get = () => this.state;

  private set(patch: Partial<BatchState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  reset = () => {
    if (this.state.stage === "idle" || this.state.stage === "done") this.set(FRESH);
  };

  /**
   * Pays the list. With `spoil`, the last payment forbids any fee, which the contract cannot meet:
   * the real refusal of a real batch, to show that then nobody is paid.
   */
  async pay(list: readonly Payment[], { spoil = false } = {}) {
    if (this.state.stage !== "idle" || list.length === 0) return;
    this.set({ ...FRESH, stage: "pricing" });
    let net: BatchNet | undefined;
    let hash: string;
    try {
      net = await this.loadNet();
      const payments = await net.price([...list]);
      this.set({ stage: "funding", payments });
      const total = list.reduce((sum, p) => sum + p.amount, 0n);
      if (!this.account || this.account.usdc < total) {
        this.account = { secret: await net.open(total), usdc: total };
      }
      this.set({ stage: "signing" });
      const last = payments.length - 1;
      const sent = spoil
        ? payments.map((p, i) => (i === last ? { ...p, price: { ...p.price, fee: 0n } } : p))
        : payments;
      hash = await net.pay(this.account.secret, sent);
      this.account = null;
    } catch (e) {
      // Only the batch itself: a refused price would prove nothing.
      const signing = this.get().stage === "signing";
      const refused = spoil && signing && net?.isRefusal(e) === true;
      // The answer was lost on the way back, so the money may be gone: start from a new account.
      if (signing && !net?.isRefusal(e)) this.account = null;
      this.set({
        ...FRESH,
        refused,
        error: refused
          ? null
          : net?.isRefusal(e)
            ? `The contract refused this list, so nobody was paid. ${(e as Error).message}`
            : sayError(e),
      });
      return;
    }
    const waiting = this.state.payments.map((): Arrived => ({ state: "waiting" }));
    this.set({ stage: "delivering", link: stellarTx(hash), arrived: waiting });
    const { deliveries } = net;
    // Paid: from here on a failed read is never shown as a failed payment.
    await until(
      async () => {
        const arrived = matchDeliveries(this.state.payments, await deliveries(hash));
        this.set({ arrived });
        return arrived.every((a) => a.state !== "waiting") || undefined;
      },
      { everyMs: this.everyMs, forMs: 1_800_000, otherwise: "" },
    ).catch(() => {});
    this.set({ stage: "done" });
  }
}
