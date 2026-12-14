"use client";

import Link from "next/link";
import { type Connection, FAMILIES, FAMILY_LABEL, type Family } from "../../lib/wallets/types";
import { XebraWordmark } from "../brand/xebra-mark";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { NAV_PILL } from "./site-nav";

/** The money pages first; the rest are in the footer. */
const LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/fees", label: "Fees" },
  { href: "/security", label: "Security" },
  { href: "/transfers", label: "Transfers" },
  { href: "/claim", label: "Claim" },
  { href: "https://docs.xebra.exchange", label: "Docs" },
] as const;

/**
 * A floating glass pill, detached from the top edge.
 *
 * Not a full-bleed bar glued to the viewport: the plate below it is the product, and a bar
 * that spans the window competes with it for the role of "the object on screen". Detached
 * and inset, the nav reads as a control that belongs to the page rather than to the browser.
 *
 * The wallet lives here, not in the plate, because connecting is not a step of a transfer —
 * it is a property of the session. Putting it inside the card made the first field of a
 * money form be "which wallet", which is the wrong first question.
 */
export function TopBar({
  connections,
  walletReady,
  network,
  onConnect,
}: {
  connections: Partial<Record<Family, Connection>>;
  walletReady: boolean;
  network: string;
  onConnect: () => void;
}) {
  const connected = FAMILIES.map((f) => connections[f]).filter((c): c is Connection => Boolean(c));
  return (
    <header className="sticky top-4 z-30 mx-auto w-full max-w-3xl px-3 sm:top-6">
      <nav aria-label="Site" className={cn(NAV_PILL, "relative")}>
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="Xebra home">
            <XebraWordmark />
          </Link>
          {network !== "mainnet" && (
            <Badge tone="neutral" dot pulse className="hidden sm:inline-flex">
              {network}
            </Badge>
          )}
        </div>
        <ul className="hidden items-center gap-4 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="text-[0.8125rem] font-medium text-ink2 transition-colors duration-400 ease-haptic hover:text-bone"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <details className="group/menu ml-auto lg:hidden">
          <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-field px-3 text-[0.8125rem] font-medium [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="relative block h-3 w-4">
              <i className="absolute left-0 top-0 h-[1.5px] w-4 bg-current transition-transform duration-400 ease-haptic group-open/menu:translate-y-[5px] group-open/menu:rotate-45" />
              <i className="absolute left-0 top-[5px] h-[1.5px] w-4 bg-current transition-opacity duration-400 group-open/menu:opacity-0" />
              <i className="absolute left-0 top-[10px] h-[1.5px] w-4 bg-current transition-transform duration-400 ease-haptic group-open/menu:-translate-y-[5px] group-open/menu:-rotate-45" />
            </span>
            <span className="group-open/menu:hidden">Menu</span>
            <span className="hidden group-open/menu:inline">Close</span>
          </summary>
          <ul className="absolute inset-x-0 top-[calc(100%+8px)] rounded-[1.5rem] border border-line bg-card p-2 shadow-[var(--shadow)]">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex min-h-12 items-center rounded-xl px-3 text-[0.9375rem] font-medium hover:bg-field"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </details>

        {connected.length > 0 ? (
          <button
            type="button"
            onClick={onConnect}
            aria-label="Manage connected wallets"
            className="flex items-center gap-1.5"
          >
            {connected.map((c) => (
              <span
                key={c.family}
                title={`${FAMILY_LABEL[c.family]} · ${c.walletName} · ${c.address}`}
                className="tabular flex items-center gap-2 rounded-full border border-line bg-field py-1.5 pl-3 pr-3.5 font-mono text-xs text-bone/75"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-signal" />
                <span className="sr-only">Connected {FAMILY_LABEL[c.family]} wallet </span>
                {c.address.slice(0, 4)}…{c.address.slice(-4)}
              </span>
            ))}
          </button>
        ) : (
          <Button variant="secondary" size="sm" disabled={!walletReady} onClick={onConnect}>
            {walletReady ? "Connect" : "Loading"}
          </Button>
        )}
      </nav>
    </header>
  );
}
