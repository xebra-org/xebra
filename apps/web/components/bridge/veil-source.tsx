"use client";

import { useState } from "react";
import type { VeilSpendSource } from "../../lib/veil-spending";
import { cn } from "../ui/cn";
import { Field, Input } from "../ui/field";
import { PickerLabel } from "./chain-picker";

/**
 * Which of a Veil wallet's two balances to send: the wallet address (C…), or the spending account
 * (G…) that Veil's own Send uses. The second needs its address pasted once, because Veil shares
 * only the wallet address when it connects.
 *
 * The same two-up radio group as the speed picker, with the paste field under it.
 */
export function VeilSource({
  wallet,
  source,
  onSourceChange,
  address,
  onAddressChange,
  problem,
  holds,
  checking,
  disabled,
}: {
  /** The connected Veil wallet (C…). */
  wallet: string;
  source: VeilSpendSource;
  onSourceChange: (source: VeilSpendSource) => void;
  /** What is in the spending address field. */
  address: string;
  onAddressChange: (value: string) => void;
  /** Why the pasted address cannot be used, or the account cannot send yet. */
  problem: string | null;
  /** The USDC the spending account holds, formatted, once it has been read. */
  holds: string | null;
  checking: boolean;
  disabled?: boolean;
}) {
  // A half-typed address is not an error yet: say what is wrong once the field is left, or at once
  // for something that is clearly a different thing (another kind of address, or a secret key).
  const [left, setLeft] = useState(false);
  const text = address.trim();
  const showProblem = left || text === "" || text.length >= 56 || !text.startsWith("G");

  const options: Array<{ id: VeilSpendSource; name: string; detail: string }> = [
    { id: "wallet", name: "Wallet balance", detail: `${wallet.slice(0, 4)}…${wallet.slice(-4)}` },
    { id: "spending", name: "Spending account", detail: "Your G… address" },
  ];

  return (
    <div className="mb-6">
      <PickerLabel>Which Veil balance to send</PickerLabel>
      <fieldset
        disabled={disabled}
        className="grid min-w-0 grid-cols-2 gap-1 rounded-tray border-0 bg-obsidian-sunken p-1 ring-1 ring-inset ring-bone/[0.06] disabled:opacity-50"
      >
        <legend className="sr-only">Which Veil balance to send</legend>
        {options.map((option) => {
          const chosen = option.id === source;
          return (
            <label
              key={option.id}
              className="relative block min-w-0 cursor-pointer has-[:disabled]:cursor-not-allowed"
            >
              <input
                type="radio"
                name="veil-source"
                value={option.id}
                checked={chosen}
                onChange={() => onSourceChange(option.id)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "block rounded-[0.875rem] px-3.5 py-2.5",
                  "transition-colors duration-400 ease-haptic active:scale-[0.99]",
                  "peer-focus-visible:ring-1 peer-focus-visible:ring-bone/40",
                  chosen ? "bg-bone/[0.1]" : "hover:bg-bone/[0.04]",
                )}
              >
                <span
                  className={cn(
                    "block text-sm font-medium tracking-[-0.01em]",
                    chosen ? "text-bone" : "text-bone/45",
                  )}
                >
                  {option.name}
                </span>
                <span
                  className={cn(
                    "tabular mt-0.5 block truncate text-[0.6875rem] leading-snug",
                    chosen ? "text-bone/55" : "text-bone/30",
                  )}
                >
                  {option.detail}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {source === "wallet" ? (
        <p className="mt-2.5 text-xs leading-relaxed text-bone/35">
          Sends the USDC held by your Veil wallet address (C…), shown in Veil as funds in your
          contract wallet.
        </p>
      ) : (
        <Field
          id="veil-spending"
          label="Your spending address"
          className="mt-4"
          error={showProblem ? problem : null}
          hint={
            checking
              ? "Checking that account…"
              : holds !== null
                ? `That account holds ${holds} USDC. This browser remembers the address.`
                : "In Veil, open Receive and copy the Spending address. It starts with G. This browser remembers it."
          }
        >
          <Input
            id="veil-spending"
            spellCheck={false}
            autoComplete="off"
            disabled={disabled}
            value={address}
            onChange={(e) => {
              setLeft(false);
              onAddressChange(e.target.value);
            }}
            onBlur={() => setLeft(true)}
            placeholder="G…"
            invalid={showProblem && Boolean(problem)}
            className="h-14 font-mono text-sm"
          />
        </Field>
      )}
    </div>
  );
}
