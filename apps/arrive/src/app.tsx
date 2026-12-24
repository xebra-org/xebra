import { useEffect, useState, useSyncExternalStore } from "react";
import arcLogo from "../../web/public/chains/arc.webp";
import stellarLogo from "../../web/public/chains/stellar.webp";
import icon from "../../web/public/icon.svg";
import usdcLogo from "../../web/public/tokens/usdc.svg";
import { ACTS, type Act, Demo, type State, type StepId, funding } from "./demo.js";
import { exact, short, shown } from "./amount.js";
import { ARC, STELLAR, stellarContract } from "./lib/config.js";
import type { Balances, Keys } from "./lib/net.js";
import { DEFAULT_ORDER, readOrder } from "./order.js";

const SAVED = "xebra-arrive-test-keys";
const order = readOrder(location.search);
const forOther = order?.beneficiary;
const usdc = exact((order ?? DEFAULT_ORDER).amount, 6);
const demo = new Demo(
  async () => (await import("./lib/net.js")).net,
  {
    load: () => JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as Keys | null,
    save: (keys) =>
      keys ? sessionStorage.setItem(SAVED, JSON.stringify(keys)) : sessionStorage.removeItem(SAVED),
  },
  order ?? DEFAULT_ORDER,
);

const SOURCE_ROOT = "https://github.com/xebra-org/xebra/tree/main";
const SOURCE = `${SOURCE_ROOT}/contracts/stellar-arrival`;

const FUNDED = exact(funding(order ?? DEFAULT_ORDER), 7);

/** [while it happens, once it has]. */
const WORDS: Record<StepId, readonly [string, string]> = {
  open: ["Opening two test accounts", "Two test accounts opened"],
  buy: [`Buying ${FUNDED} test USDC`, `Bought ${FUNDED} test USDC`],
  move: ["Moving it to Arc", "Sent to Arc"],
  land: ["Waiting for it on Arc", "Your test USDC is on Arc"],
  helper: ["Opening an account to finish it", "The account that will finish it is open"],
  signWallet: ["Approve twice in your wallet", "You signed on Arc"],
  sign: ["You sign on Arc", "You signed on Arc"],
  circle: ["Circle signs the transfer", "Circle signed the transfer"],
  steal: ["A stranger tries to take it", "A stranger tried to take it, and was refused"],
  arrive: ["Arriving and going into the vault", "Arrived and deposited, in one transaction"],
  signGreedy: ["You sign on Arc, asking the vault for too much", "You signed on Arc"],
  circleAgain: ["Circle signs the transfer", "Circle signed the transfer"],
  refuse: ["Trying the vault", "The vault refused, so the arrival was cancelled"],
  takePlain: ["You sign on Stellar", "The USDC is in your account"],
};

const REFUSALS: ReadonlySet<StepId> = new Set(["steal", "refuse"]);

const finished = (s: State, act: Act) => ACTS[act].every((id) => s.done.has(id));

/** Where the coin is: on Arc, held by Circle, in the vault, or in your Stellar account. */
function place(s: State): "none" | "arc" | "circle" | "vault" | "you" {
  if (s.done.has("takePlain")) return "you";
  if (s.done.has("signGreedy")) return "circle";
  if (s.act === "break") return "arc";
  if (s.done.has("arrive")) return "vault";
  if (s.done.has("sign") || s.done.has("signWallet")) return "circle";
  return s.done.has("land") ? "arc" : "none";
}

function Track({ s }: { s: State }) {
  const at = place(s);
  const refused = s.done.has("refuse") && at === "circle";
  return (
    <div className={`track at-${at}${refused ? " refused" : ""}`} aria-hidden="true">
      <div className="road" />
      <div className="fork" />
      <div className="stop arc">
        <img src={arcLogo} alt="" width={44} height={44} />
        <b>Arc</b>
      </div>
      <div className="stop circle">
        <i>C</i>
        <b>Circle</b>
      </div>
      <div className="stop vault">
        <i className="box" />
        <b>Vault</b>
      </div>
      <div className="stop you">
        <img src={stellarLogo} alt="" width={36} height={36} />
        <b>{forOther ? "Account" : "You"}</b>
      </div>
      <img className="coin" src={usdcLogo} alt="" width={26} height={26} />
    </div>
  );
}

function Steps({ s, act }: { s: State; act: Act }) {
  const now = s.error || s.running ? ACTS[act].find((id) => !s.done.has(id)) : undefined;
  return (
    <ol className="steps" aria-live="polite">
      {ACTS[act].map((id) => {
        const done = s.done.has(id);
        const state = done
          ? REFUSALS.has(id)
            ? "no"
            : "yes"
          : id === now
            ? s.error
              ? "bad"
              : "now"
            : "later";
        const link = s.links[id];
        return (
          <li key={id} className={state}>
            <span className="mark" aria-hidden="true" />
            <span>{WORDS[id][done ? 1 : 0]}</span>
            {link && (
              <a href={link} target="_blank" rel="noreferrer">
                See it<span className="vh">: {WORDS[id][1]}</span>
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Seconds({ from, to }: { from: number; to: number }) {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="num">
      {left}s of about {to}s
    </span>
  );
}

const TAKES: Record<Act, number> = { fund: 35, send: 20, wallet: 45, break: 12, take: 8 };

interface Next {
  title: string;
  text: string;
  button?: string;
  go?: () => void;
  /** Offered only where the money is the visitor's own to send. */
  wallet?: true;
}

/** The one thing to do next, and the words above it. */
function next(s: State): Next {
  if (finished(s, "take")) {
    return {
      title: "Safe, even when the vault failed",
      text: "You took plain USDC instead. That choice needs your signature, so nobody can force it on you.",
      button: "Start over",
      go: demo.startOver,
    };
  }
  if (finished(s, "break")) {
    return {
      title: "The vault said no. Nothing is lost.",
      text: "No USDC reached Stellar, and your transfer is still waiting. Try again later, or take it without the vault.",
      button: "Take it as plain USDC",
      go: () => demo.run("take"),
    };
  }
  if (finished(s, "send") || finished(s, "wallet")) {
    const shares = s.shares === null ? "" : `${shown(s.shares, 7)} `;
    if (forOther) {
      return {
        title: `${short(forOther)} holds ${shares}more vault shares`,
        text: "Deposited. You can close this page.",
      };
    }
    return {
      title: `You hold ${shares}vault shares`,
      text: "You only signed on Arc and never touched Stellar. Now see what happens when the vault fails.",
      button: "Break the vault",
      go: () => demo.run("break"),
    };
  }
  if (finished(s, "fund")) {
    return {
      title: `Send ${usdc} USDC into the vault`,
      text: "You only sign on Arc. On Stellar it arrives and goes into the vault in the same transaction.",
      button: `Send ${usdc} USDC`,
      go: () => demo.run("send"),
    };
  }
  const start = { button: "Get test USDC", go: () => demo.run("fund") };
  if (forOther) {
    return {
      ...start,
      title: `Put ${usdc} USDC into the vault`,
      text: "Check the account above first: it gets the vault shares, and that cannot be changed once you approve.",
      wallet: true,
    };
  }
  return {
    ...start,
    title: "Try it with test money",
    text: `No wallet needed. The page opens test accounts for you and gets ${FUNDED} test USDC.`,
  };
}

function Accounts({ s }: { s: State }) {
  if (!s.accounts || forOther || !finished(s, "fund")) return null;
  const show = (which: keyof Balances, decimals: number) =>
    s.balances ? shown(s.balances[which], decimals) : "…";
  const rows = [
    ["USDC on Arc", show("arc", 6), `${ARC.explorer}/address/${s.accounts.arc}`, s.accounts.arc],
    [
      "USDC on Stellar",
      show("usdc", 7),
      `https://stellar.expert/explorer/testnet/account/${s.accounts.you}`,
      s.accounts.you,
    ],
    ["Vault shares", show("shares", 7), stellarContract(STELLAR.vault), STELLAR.vault],
  ] as const;
  return (
    <section className="card rows" aria-labelledby="yours">
      <h2 id="yours">Your test accounts</h2>
      <dl>
        {rows.map(([name, value, href, id]) => (
          <div key={name}>
            <dt>
              {name}
              <a href={href} target="_blank" rel="noreferrer" className="mono">
                {short(id)}
              </a>
            </dt>
            <dd className="num">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Stage({ s }: { s: State }) {
  const busy = s.act !== null && (s.running || s.error !== null) && !finished(s, s.act);
  const todo = next(s);
  return (
    <section className="card" aria-label="The demo">
      <Track s={s} />
      {forOther && (
        <p className="payee">
          <span className="soft">Vault shares go to</span>
          <span className="mono">{forOther}</span>
        </p>
      )}
      {s.act && <Steps s={s} act={s.act} />}
      <div className="todo">
        {busy && s.act ? (
          s.error ? (
            <>
              <p className="err" role="alert">
                {s.error}
              </p>
              <button type="button" onClick={demo.retry}>
                Try again
              </button>
              {s.act === "wallet" && !s.done.has("signWallet") && (
                <button type="button" className="second" onClick={() => demo.run("fund")}>
                  Use test money instead
                </button>
              )}
            </>
          ) : (
            <p className="soft">
              <Seconds key={s.act} from={0} to={TAKES[s.act]} />
            </p>
          )
        ) : (
          <>
            <h2>{todo.title}</h2>
            <p className="soft">{todo.text}</p>
            {todo.button && (
              <button type="button" onClick={todo.go} disabled={s.running}>
                {todo.button}
              </button>
            )}
            {todo.wallet && "ethereum" in window && (
              <button
                type="button"
                className="second"
                onClick={() => demo.run("wallet")}
                disabled={s.running}
              >
                Use my own wallet
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function BrokenLink() {
  return (
    <section className="card">
      <h2>This link is not right</h2>
      <p className="soft">
        The amount or the Stellar account in it cannot be read, so nothing was started. Ask for a
        new link, or <a href="/">try the demo</a>.
      </p>
    </section>
  );
}

export function App() {
  const s = useSyncExternalStore(demo.subscribe, demo.get);
  useEffect(() => {
    void demo.restore();
  }, []);
  return (
    <>
      <header>
        <a href="https://xebra.exchange" className="brand">
          <img src={icon} alt="" width={28} height={28} />
          Xebra
        </a>
        <span className="tag">Testnet demo</span>
      </header>
      <main>
        <h1>Send USDC from another chain. It lands in the vault.</h1>
        <p className="lead">
          Today you bridge first and deposit after, on a chain where you may not even have gas. Here
          both happen in one Stellar transaction, or nothing does.
        </p>

        {order ? <Stage s={s} /> : <BrokenLink />}

        <Accounts s={s} />

        <section className="how">
          <h2>How it works</h2>
          <ol>
            <li>
              <b>You sign one transfer on Arc.</b> It says who the money is for, which vault to use
              and the fewest shares you accept.
            </li>
            <li>
              <b>Circle signs it.</b> Only our arrival contract can now turn it into USDC on
              Stellar. A stranger going to Circle directly is refused.
            </li>
            <li>
              <b>Anyone can press the button.</b> Here a separate test account does, and pays the
              network fee. It cannot change who gets the money or where it goes.
            </li>
            <li>
              <b>If the vault fails, everything is undone.</b> The transfer stays unused until it
              works, or until you sign to take plain USDC.
            </li>
          </ol>
        </section>

        <section className="how">
          <h2>Use it from an app or an assistant</h2>
          <p>
            Any wallet, app or vault can ask for a deposit with one request. The answer is the
            transactions to sign, and a link like this page for a person to approve. We never hold a
            key.
          </p>
          <pre className="mono">{`curl ${location.origin}/v1/deposits -d '{
  "from": "arc",
  "amount": "5",
  "beneficiary": "G..."
}'`}</pre>
          <p>
            Assistants do the same over MCP: ask one to put 5 USDC into the vault and it gives you a
            link. It cannot approve anything itself.
          </p>
          <pre className="mono">
            {`claude mcp add --transport http xebra-testnet ${location.origin}/mcp`}
          </pre>
          <p className="links">
            <a href={`${SOURCE_ROOT}/apps/arrive#the-api`}>How to use the API</a>
          </p>
        </section>

        <section className="how">
          <h2>What is real here</h2>
          <p>
            The transfers are real transactions on Arc testnet and Stellar testnet, through Circle's
            own contracts. Each pays Xebra's fee, 0.01% plus 0.01 test USDC. The stranger's attempt
            and the failed deposit are run against the live network and refused there before
            anything is sent. The vault is a DeFindex vault with no strategy, so it earns nothing.
            The contract has no owner and no pause. It is not audited and not on mainnet.
          </p>
          <p className="links">
            <a href={SOURCE}>Contract source and proof</a>
            <a href={stellarContract(STELLAR.arrival)}>Contract on Stellar testnet</a>
          </p>
        </section>
      </main>
    </>
  );
}
