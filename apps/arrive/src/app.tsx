import { useEffect, useState, useSyncExternalStore } from "react";
import arcLogo from "../../web/public/chains/arc.webp";
import stellarLogo from "../../web/public/chains/stellar.webp";
import icon from "../../web/public/icon.svg";
import usdcLogo from "../../web/public/tokens/usdc.svg";
import { ACTS, type Act, Demo, type State, type StepId } from "./demo.js";
import { amount, short } from "./format.js";
import { ARC, STELLAR, stellarContract } from "./lib/config.js";
import type { Balances, Keys } from "./lib/net.js";

const SAVED = "xebra-arrive-test-keys";
const demo = new Demo(async () => (await import("./lib/net.js")).net, {
  load: () => JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as Keys | null,
  save: (keys) =>
    keys ? sessionStorage.setItem(SAVED, JSON.stringify(keys)) : sessionStorage.removeItem(SAVED),
});

const SOURCE = "https://github.com/xebra-org/xebra/tree/main/contracts/stellar-arrival";

/** [while it happens, once it has]. */
const WORDS: Record<StepId, readonly [string, string]> = {
  open: ["Opening two test accounts", "Two test accounts opened"],
  buy: ["Buying 5 test USDC", "Bought 5 test USDC"],
  move: ["Moving it to Arc", "Sent to Arc"],
  land: ["Waiting for it on Arc", "Your test USDC is on Arc"],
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
  if (s.done.has("sign")) return "circle";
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
        <b>You</b>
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

const TAKES: Record<Act, number> = { fund: 35, send: 20, break: 12, take: 8 };

/** The one thing to do next, and the words above it. */
function next(s: State): { title: string; text: string; button?: string; go?: () => void } {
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
  if (finished(s, "send")) {
    return {
      title: `You hold ${s.shares === null ? "" : `${amount(s.shares, 7)} `}vault shares`,
      text: "You only signed on Arc and never touched Stellar. Now see what happens when the vault fails.",
      button: "Break the vault",
      go: () => demo.run("break"),
    };
  }
  if (finished(s, "fund")) {
    return {
      title: "Send 2 USDC into the vault",
      text: "You only sign on Arc. On Stellar it arrives and goes into the vault in the same transaction.",
      button: "Send 2 USDC",
      go: () => demo.run("send"),
    };
  }
  return {
    title: "Try it with test money",
    text: "No wallet needed. The page opens test accounts for you and gets 5 test USDC.",
    button: "Get test USDC",
    go: () => demo.run("fund"),
  };
}

function Accounts({ s }: { s: State }) {
  if (!s.accounts || !finished(s, "fund")) return null;
  const show = (which: keyof Balances, decimals: number) =>
    s.balances ? amount(s.balances[which], decimals) : "…";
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

export function App() {
  const s = useSyncExternalStore(demo.subscribe, demo.get);
  useEffect(() => {
    void demo.restore();
  }, []);
  const busy = s.act !== null && (s.running || s.error !== null) && !finished(s, s.act);
  const todo = next(s);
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

        <section className="card" aria-label="The demo">
          <Track s={s} />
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
                <button type="button" onClick={todo.go} disabled={s.running}>
                  {todo.button}
                </button>
              </>
            )}
          </div>
        </section>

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
          <h2>What is real here</h2>
          <p>
            The transfers are real transactions on Arc testnet and Stellar testnet, through Circle's
            own contracts. Each pays Xebra's fee, 0.0102 test USDC. The stranger's attempt and the
            failed deposit are run against the live network and refused there before anything is
            sent. The vault is a DeFindex vault with no strategy, so it earns nothing. The contract
            has no owner and no pause. It is not audited and not on mainnet.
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
