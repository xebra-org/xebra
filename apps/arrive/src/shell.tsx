import type { ReactNode } from "react";
import icon from "../../web/public/icon.svg";

const PAGES = [
  ["/", "Deposit"],
  ["/batch", "Pay many"],
] as const;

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
            <a key={href} href={href} aria-current={href === at ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}
