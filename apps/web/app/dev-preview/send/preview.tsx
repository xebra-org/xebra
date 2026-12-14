"use client";

import { useSearchParams } from "next/navigation";
import {
  CoinLogo,
  DonePass,
  MovingScreen,
  ReviewScreen,
  SendBody,
} from "../../../components/bridge/send-ui";

const ADDR = "GEXAMPLEFRIENDADDRESSNOTREALNOTREALNOTREALNOTREALNOTREAL";

export function Preview() {
  const state = useSearchParams().get("s") ?? "check";
  return (
    <main id="content" className="mx-auto w-full max-w-xl px-3 pt-8">
      <p className="mb-3 text-center text-xs text-ink2">Development preview. Example figures.</p>
      <section
        id="bridge"
        className="rounded-[1.5rem] border border-line bg-card shadow-[var(--shadow)]"
      >
        <SendBody>
          {state === "check" && (
            <ReviewScreen
              from="base"
              to="stellar"
              address={ADDR}
              rows={[
                {
                  label: "You pay",
                  value: (
                    <>
                      <CoinLogo /> 25.00 USDC
                    </>
                  ),
                },
                { label: "Xebra fee", value: "− 0.0125 USDC" },
              ]}
              receive={{ amount: "24.9875" }}
              after={[
                { label: "Network fee", value: "+ about $0.01 in ETH", wrap: true },
                { label: "Arrives in", value: "15 to 20 minutes" },
              ]}
              result={{
                tone: "info",
                title: "Ready to send",
                text: "Arrives in 15 to 20 minutes.",
              }}
              payLabel="Pay 25.00 USDC"
              onPay={() => {}}
              onBack={() => {}}
              checks={["The address can receive USDC", "The route is live"]}
            />
          )}
          {state === "moving" && (
            <MovingScreen
              lede="About 15 to 20 minutes. Nothing for you to do."
              done={2}
              nowLine="Waiting for Circle"
              stuck="Your USDC is not lost. Once Circle signs it, anyone can finish it on the claim page."
            />
          )}
          {state === "done" && (
            <DonePass
              from="base"
              to="stellar"
              address={ADDR}
              got={{ label: "They got about", amount: "24.98" }}
              paid="25.00 USDC"
              fees="0.0125 USDC"
              date="13 Dec"
              onAgain={() => {}}
              share={{ text: "Example share text." }}
              details={["Transaction: example only"]}
            />
          )}
        </SendBody>
      </section>
    </main>
  );
}
