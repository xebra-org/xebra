import type { ReactNode } from "react";
import icon from "../../web/public/icon.svg";

const PAGES = [
  ["/", "Deposit"],
  ["/batch", "Pay many"],
] as const;

/** Where the demo starts: `/arrive` on xebra.exchange, the root when run from the repository. */
export const ROOT = /^\/arrive(\/|$)/.test(location.pathname) ? "/arrive" : "";

/** The frame both pages share. */
export function Shell({ at, children }: { at: "/" | "/batch"; children: ReactNode }) {
  return (
    <>
      <header>
        <a href="https://xebra.exchange" className="brand">
          <img src={icon} alt="" width={28} height={28} />
          Xebra
          <span className="tag">Testnet</span>
        </a>
        <nav>
          {PAGES.map(([href, name]) => (
            <a
              key={href}
              href={href === "/" ? ROOT || "/" : ROOT + href}
              aria-current={href === at ? "page" : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}
