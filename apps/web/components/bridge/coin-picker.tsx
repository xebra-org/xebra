"use client";

import { createContext } from "react";
import { coinDisplay } from "../../lib/coins";
import { t } from "../../lib/i18n";
import { Chevron, PickDialog, PickRow, usePickList } from "./pick-list";

/** The coins the route on screen carries. The page provides it; `AmountField` offers them. */
export const SendCoins = createContext<{
  coins: readonly string[];
  /** The amount typed so far goes with the choice: another coin is another form. */
  onPick: (coin: string, amount: string) => void;
} | null>(null);

/** The picker's button, for the page to put focus back on once the new coin's form is drawn. */
export const COIN_PICK_ID = "coin-pick";

/** A coin's own logo from `lib/coins.ts`, or its initial when there is no logo for it. */
export function CoinLogo({ coin = "USDC" }: { coin?: string | undefined }) {
  const logo = coinDisplay(coin)?.logoPath;
  if (logo) return <img className="lg" src={logo} alt="" width={22} height={22} />;
  return (
    <span className="lg lg-initial" aria-hidden="true">
      {coin.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The coin in the amount field, on a route that carries more than one. */
export function CoinPicker({
  coin,
  coins,
  onPick,
  disabled,
}: {
  coin: string;
  coins: readonly string[];
  onPick: (coin: string) => void;
  disabled?: boolean | undefined;
}) {
  const list = usePickList({ width: 264, room: 24 + coins.length * 56 });
  const title = t("send.coin");
  return (
    <>
      <button
        type="button"
        id={COIN_PICK_ID}
        className="cpick"
        aria-haspopup="dialog"
        aria-expanded={list.isOpen}
        aria-label={`${title}: ${coin}`}
        disabled={disabled}
        onClick={(e) => list.open(e.currentTarget, "right")}
      >
        <CoinLogo coin={coin} />
        <span>{coin}</span>
        {!disabled && <Chevron />}
      </button>
      <PickDialog list={list} title={title} short>
        <ul
          aria-label={title}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-[calc(10px+env(safe-area-inset-bottom))]"
        >
          {coins.map((c) => {
            const name = coinDisplay(c)?.name;
            return (
              <PickRow
                key={c}
                id={c}
                chosen={c === coin}
                logo={<CoinLogo coin={c} />}
                name={c}
                note={name === c ? undefined : name}
                onPick={() => {
                  list.close();
                  if (c !== coin) onPick(c);
                }}
              />
            );
          })}
        </ul>
      </PickDialog>
    </>
  );
}
