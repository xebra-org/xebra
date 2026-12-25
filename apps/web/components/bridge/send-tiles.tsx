"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { coinDisplay } from "../../lib/coins";
import { formatUsdcDisplay } from "../../lib/format-locale";
import { t } from "../../lib/i18n";
import { type Ends, type RouteMap, chainGroups, choose, pickable } from "../../lib/route-map";
import { usePageVisible } from "../../lib/use-page-visible";
import { CHAIN_NAMES, type Chain, ChainGlyph } from "./chain-glyph";
import { Chevron, PickDialog, PickRow, usePickList } from "./pick-list";

const NAMES = CHAIN_NAMES as Record<string, string>;
const nameOf = (k: string) => NAMES[k] ?? k;

/**
 * From and To: two tiles that open one searchable list of every network, ordered Your money /
 * Popular / All networks A-Z. What the list offers comes from the live route map; a network that
 * cannot make the route is not listed (never greyed out). Picking the other side's network swaps
 * them when the reverse route exists.
 *
 * Between the tiles, a stream of the coin being sent runs From -> To on a zebra crossing.
 */
export function SendTiles({
  map,
  ends,
  onChange,
  balances,
  coin = "USDC",
  disabled = false,
}: {
  map: RouteMap;
  ends: Ends;
  onChange: (next: Ends) => void;
  /** USDC held per network by the connected wallets, when known. Fills "Your money". */
  balances?: Readonly<Record<string, number>>;
  /** The coin being sent, drawn between the tiles. */
  coin?: string;
  /** A transfer is being signed or shown: the route cannot change under it. */
  disabled?: boolean;
}) {
  const visible = usePageVisible();
  const search = useRef<HTMLInputElement>(null);
  const [side, setSide] = useState<"from" | "to" | null>(null);
  const [query, setQuery] = useState("");
  const list = usePickList({ search, onClosed: () => setSide(null) });

  // A new From or To starts the stream again from the source.
  const road = useRef<HTMLDivElement>(null);
  const routeKey = `${ends.from}>${ends.to}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: restart on a new route only
  useEffect(() => {
    const r = road.current;
    if (!r) return;
    r.classList.remove("flow");
    void r.offsetWidth;
    r.classList.add("flow");
  }, [routeKey]);

  const open = (which: "from" | "to", el: HTMLElement) => {
    setSide(which);
    setQuery("");
    list.open(el, which === "from" ? "left" : "right");
  };

  const groups = useMemo(
    () =>
      side
        ? chainGroups(pickable(map, ends, side), {
            names: NAMES,
            ...(side === "from" && balances ? { balances } : {}),
            query,
          })
        : [],
    [side, map, ends, balances, query],
  );

  const pick = (chain: string) => {
    if (!side) return;
    onChange(choose(map, ends, side, chain));
    list.close();
  };

  const other = side === "from" ? ends.to : ends.from;
  const tile = (which: "from" | "to") => (
    <div className="min-w-0">
      <p id={`${which}-label`} className="mb-1.5 text-sm font-medium leading-5 text-ink2">
        {t(which === "from" ? "route.from" : "route.to")}
      </p>
      <button
        type="button"
        id={`${which}-tile`}
        className="hop-tile"
        aria-haspopup="dialog"
        aria-expanded={side === which}
        aria-labelledby={`${which}-label ${which}-name`}
        disabled={disabled}
        onClick={(e) => open(which, e.currentTarget)}
      >
        <ChainGlyph
          chain={ends[which] as Chain}
          className="h-7 w-7 max-[379px]:h-[1.375rem] max-[379px]:w-[1.375rem]"
        />
        <span id={`${which}-name`} className="name">
          {nameOf(ends[which])}
        </span>
        {!disabled && <Chevron />}
      </button>
    </div>
  );

  return (
    <div className="hop">
      {tile("from")}
      <div
        ref={road}
        className={`hop-road flow${visible ? "" : " still"}`}
        aria-hidden="true"
        data-testid="coin-stream"
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties}>
            <img
              src={coinDisplay(coin)?.logoPath ?? "/tokens/usdc.svg"}
              alt=""
              width={14}
              height={14}
              draggable={false}
            />
          </i>
        ))}
      </div>
      {tile("to")}

      <PickDialog
        list={list}
        title={t(side === "from" ? "route.sendFrom" : "route.sendTo")}
        // Enter in the search takes the first match.
        onEnter={(rows) => {
          if (query.trim()) rows[0]?.click();
        }}
      >
        <div className="mx-1 flex flex-none items-center gap-2.5 rounded-[1.125rem] border border-line bg-field px-3.5 focus-within:border-accent">
          <svg
            viewBox="0 0 24 24"
            className="h-[18px] w-[18px] flex-none text-ink2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input
            ref={search}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("route.search")}
            aria-label={t("route.search")}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            className="h-11 min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-ink2"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-[calc(10px+env(safe-area-inset-bottom))]">
          {groups.length === 0 ? (
            <output className="block px-2.5 py-6 text-center text-sm text-ink2">
              {t("route.noMatch")}
            </output>
          ) : (
            groups.map((g) => (
              <div key={g.title}>
                <h3 className="px-2.5 pb-1 pt-3.5 text-xs font-semibold text-ink2">{g.title}</h3>
                <ul aria-label={g.title}>
                  {g.keys.map((k) => {
                    const here = side ? ends[side] === k : false;
                    const swaps = !here && k === other;
                    return (
                      <PickRow
                        key={k}
                        id={k}
                        chosen={here}
                        logo={<ChainGlyph chain={k as Chain} className="h-7 w-7" />}
                        name={nameOf(k)}
                        note={
                          swaps
                            ? t(side === "from" ? "route.swapsWithTo" : "route.swapsWithFrom")
                            : undefined
                        }
                        aside={
                          g.title === "Your money" &&
                          balances?.[k] !== undefined && (
                            <span className="tabular whitespace-nowrap text-sm text-ink2">
                              {t("send.usdcAmount", undefined, {
                                amount: formatUsdcDisplay(balances[k]),
                              })}
                            </span>
                          )
                        }
                        onPick={() => pick(k)}
                      />
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </PickDialog>
    </div>
  );
}
