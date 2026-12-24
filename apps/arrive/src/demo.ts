/**
 * The demo as a list of steps, with no React in it. Each act runs its steps in order; when one
 * fails, `retry` starts again from that step, never from the beginning.
 */
import type { Hex } from "viem";
import type { Attested } from "./lib/circle.js";
import { arcTx, stellarTx } from "./lib/config.js";
import type { Accounts, Balances, Keys, Net } from "./lib/net.js";
import { DEFAULT_ORDER, type Order } from "./order.js";

/** Test USDC to get, with 7 decimals: enough for both acts, or for the one an order needs, and fees. */
export const funding = (order: Order) =>
  (order.beneficiary ? order.amount : order.amount * 2n) * 10n + 10_000_000n;

/** `wallet` is `fund` and `send` for somebody signing with their own wallet and money. */
export type Act = "fund" | "send" | "wallet" | "break" | "take";

export type StepId =
  | "open"
  | "buy"
  | "move"
  | "land"
  | "helper"
  | "sign"
  | "signWallet"
  | "circle"
  | "steal"
  | "arrive"
  | "signGreedy"
  | "circleAgain"
  | "refuse"
  | "takePlain";

export const ACTS: Record<Act, readonly StepId[]> = {
  fund: ["open", "buy", "move", "land"],
  send: ["sign", "circle", "steal", "arrive"],
  wallet: ["helper", "signWallet", "circle", "steal", "arrive"],
  break: ["signGreedy", "circleAgain", "refuse"],
  take: ["takePlain"],
};

export interface State {
  /** The act on screen: running, stopped on an error, or finished. */
  act: Act | null;
  running: boolean;
  done: ReadonlySet<StepId>;
  links: Partial<Record<StepId, string>>;
  error: string | null;
  accounts: Accounts | null;
  balances: Balances | null;
  /** Vault shares the first transfer gave. */
  shares: bigint | null;
}

const FRESH: State = {
  act: null,
  running: false,
  done: new Set(),
  links: {},
  error: null,
  accounts: null,
  balances: null,
  shares: null,
};

export interface Store {
  load(): Keys | null;
  save(keys: Keys | null): void;
}

export class Demo {
  private state = FRESH;
  private readonly listeners = new Set<() => void>();
  private net: Net | null = null;
  private keys: Keys | null = null;
  private burned: Hex | null = null;
  private message: Attested | null = null;

  constructor(
    private readonly loadNet: () => Promise<Net>,
    private readonly store: Store,
    private readonly order: Order = DEFAULT_ORDER,
  ) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  get = () => this.state;

  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  /** Test accounts from before a page reload, if they can still pay for a transfer. */
  async restore() {
    const keys = this.store.load();
    if (!keys || this.state.running) return;
    this.set({ running: true });
    try {
      const net = await this.ready();
      const balances = await net.balances(keys);
      if (balances.arc < this.order.amount) throw new Error("spent");
      this.keys = keys;
      this.set({ act: "fund", done: new Set(ACTS.fund), accounts: net.accounts(keys), balances });
    } catch {
      this.store.save(null);
    } finally {
      this.set({ running: false });
    }
  }

  startOver = () => {
    if (this.state.running) return;
    this.store.save(null);
    this.keys = null;
    this.state = FRESH;
    this.set({});
  };

  retry = () => (this.state.act ? this.run(this.state.act) : Promise.resolve());

  async run(act: Act) {
    if (this.state.running) return;
    this.set({ act, running: true, error: null });
    try {
      const net = await this.ready();
      for (const id of ACTS[act]) {
        if (this.state.done.has(id)) continue;
        const link = await this.step(id, net);
        this.set({
          done: new Set(this.state.done).add(id),
          links: link ? { ...this.state.links, [id]: link } : this.state.links,
        });
      }
      // The act is over: the next one can start, and an unread balance is not a failed transfer.
      this.set({ running: false, balances: null });
      const keys = this.keys;
      const balances =
        keys && this.state.accounts ? await net.balances(keys).catch(() => null) : null;
      if (balances && keys === this.keys) this.set({ balances });
    } catch (e) {
      this.set({
        running: false,
        error: e instanceof Error ? e.message : "Something went wrong. Try again.",
      });
    }
  }

  private async ready(): Promise<Net> {
    this.net ??= await this.loadNet();
    return this.net;
  }

  private async step(id: StepId, net: Net): Promise<string | undefined> {
    if (id === "open") {
      const keys = net.newKeys();
      await net.open(keys);
      this.keys = keys;
      this.set({ accounts: net.accounts(keys) });
      return undefined;
    }
    if (id === "helper") {
      const keys = net.newKeys();
      await net.openStranger(keys);
      this.keys = keys;
      return undefined;
    }
    const keys = this.keys;
    if (!keys) throw new Error("The test accounts are gone. Start over.");
    switch (id) {
      case "buy":
        return stellarTx(await net.buyUsdc(keys, funding(this.order)));
      case "move":
        return stellarTx(await net.sendToArc(keys, funding(this.order)));
      case "land":
        await net.landedOnArc(keys);
        this.store.save(keys);
        return undefined;
      case "sign":
      case "signGreedy":
        this.burned = await net.burn(keys, this.order, { greedy: id === "signGreedy" });
        return arcTx(this.burned);
      case "signWallet":
        this.burned = await net.burnFromWallet(keys, this.order);
        return arcTx(this.burned);
      case "circle":
      case "circleAgain":
        if (!this.burned) throw new Error("There is no transfer to sign. Start over.");
        this.message = await net.attested(this.burned);
        return undefined;
    }
    const message = this.message;
    if (!message) throw new Error("There is no signed transfer. Start over.");
    switch (id) {
      case "steal":
        await net.tryToTake(keys, message);
        return undefined;
      case "arrive": {
        const { hash, receipt } = await net.arrive(keys, message);
        if (receipt.outcome !== "deposited") throw new Error("The USDC did not reach the vault.");
        this.set({ shares: receipt.shares });
        return stellarTx(hash);
      }
      case "refuse":
        await net.vaultRefuses(keys, message);
        return undefined;
      case "takePlain":
        return stellarTx((await net.arrivePlain(keys, message)).hash);
    }
  }
}
