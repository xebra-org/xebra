import Link from "next/link";
import { CONTACT_EMAIL, SOURCE_URL, X_URL } from "../../lib/site";
import { XebraWordmark } from "../brand/xebra-mark";
import { FooterGroupsOpener, ThemeSwitch } from "./theme-switch";

/**
 * The footer: a "Transfer stuck?" band, a brand column, five link groups and a legal row.
 * Wide but not edge to edge (72rem). On phones the groups fold into tap-to-open rows.
 *
 * Every link resolves to something real. A footer of `href="#"` placeholders is worse than no
 * footer: on a page that moves money, a dead link is the moment a person decides the rest of the
 * screen might be decorative too.
 */
export function SiteFooter({
  wrapperContractId,
  contractLabel = "Stellar contract",
}: {
  wrapperContractId: string | null;
  /** Kept for callers that used to choose the column width; the footer is one width now. */
  wide?: boolean;
  contractLabel?: string;
}) {
  const groups: { title: string; links: { href: string; label: string }[] }[] = [
    {
      title: "Move money",
      links: [
        { href: "/", label: "Send USDC" },
        { href: "/claim", label: "Claim a transfer" },
        { href: "/transfers", label: "Transfers" },
      ],
    },
    {
      title: "Where you can send",
      links: [
        { href: "/usdc-to-stellar", label: "To Stellar" },
        { href: "/usdc-to-sui", label: "To Sui" },
        { href: "/routes", label: "All networks" },
      ],
    },
    {
      title: "Understand",
      links: [
        { href: "/how-it-works", label: "How it works" },
        { href: "/fees", label: "Fees" },
        { href: "/security", label: "Security" },
        { href: "/faq", label: "Questions" },
      ],
    },
    {
      title: "Guides",
      links: [
        { href: "/usdc-from-stellar", label: "USDC from Stellar" },
        { href: "/usdc-from-sui", label: "USDC from Sui" },
        { href: "/near-intents", label: "NEAR Intents" },
      ],
    },
    {
      title: "Build",
      links: [
        { href: "https://docs.xebra.exchange", label: "Docs" },
        { href: "https://www.npmjs.com/package/@xebra/sdk", label: "SDK" },
        { href: SOURCE_URL, label: "Source code" },
        ...(wrapperContractId
          ? [
              {
                href: `https://stellar.expert/explorer/public/contract/${wrapperContractId}`,
                label: contractLabel,
              },
            ]
          : []),
        {
          href: "https://developers.circle.com/stablecoins/cctp-getting-started",
          label: "Circle docs",
        },
      ],
    },
  ];

  return (
    <footer className="mt-20 border-t border-line bg-page">
      <div className="mx-auto w-full max-w-[72rem] px-5 pt-9">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b border-line pb-8">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">Transfer stuck?</h2>
            <p className="mt-1 max-w-[26rem] text-sm text-ink2">
              Once Circle signs it, anyone can finish it. So can you.
            </p>
          </div>
          <Link
            href="/claim"
            className="flex h-[52px] w-full items-center justify-center rounded-full border border-line bg-field px-7 text-[0.9375rem] font-semibold transition-colors duration-400 ease-haptic hover:bg-line sm:w-auto"
          >
            Claim a transfer
          </Link>
        </div>

        <div className="grid gap-7 py-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
          <div>
            <Link href="/" aria-label="Xebra home" className="inline-flex min-h-9 items-center">
              <XebraWordmark />
            </Link>
            <p className="mt-3 max-w-[17rem] text-sm text-ink2 [text-wrap:pretty]">
              Moves real USDC between networks. Xebra never keeps your money.
            </p>
            <ul className="mt-3.5 flex gap-2">
              <Social href={X_URL} label="Xebra on X">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </Social>
              <Social href={SOURCE_URL} label="Xebra on GitHub">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </Social>
              <Social href={`mailto:${CONTACT_EMAIL}`} label="Email Xebra">
                <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zm1.8.3 7.2 5.4 7.2-5.4H4.8z" />
              </Social>
            </ul>
          </div>

          <nav
            aria-label="Footer"
            className="grid content-start md:grid-cols-3 md:gap-x-4 md:gap-y-7 lg:grid-cols-5"
          >
            {groups.map((g) => (
              <details
                key={g.title}
                className="group/col border-t border-line md:border-0"
                data-group
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between md:pointer-events-none md:mb-1.5 md:min-h-0 [&::-webkit-details-marker]:hidden">
                  <h3 className="text-sm font-semibold md:text-xs md:font-medium md:text-ink2">
                    {g.title}
                  </h3>
                  <span aria-hidden="true" className="text-lg text-ink2 md:hidden">
                    <span className="group-open/col:hidden">+</span>
                    <span className="hidden group-open/col:inline">&minus;</span>
                  </span>
                </summary>
                <ul className="grid grid-cols-2 gap-x-4 pb-2.5 md:block md:pb-0">
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <FooterLink href={l.href}>{l.label}</FooterLink>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </nav>
          <FooterGroupsOpener />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-line py-5">
          <div className="flex flex-wrap items-center gap-x-4 text-[0.8125rem] text-ink2">
            <p>&copy; 2026 Xebra</p>
            <Link
              href="/terms"
              className="inline-flex min-h-8 items-center underline-offset-[3px] hover:underline"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-8 items-center underline-offset-[3px] hover:underline"
            >
              Privacy
            </Link>
          </div>
          <ThemeSwitch />
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: string }) {
  const cls =
    "flex min-h-9 items-center text-[0.9375rem] font-medium leading-tight underline-offset-4 hover:underline";
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={cls}>
      {children}
    </a>
  );
}

function Social({
  href,
  label,
  children,
}: { href: string; label: string; children: React.ReactNode }) {
  const web = !href.startsWith("mailto:");
  return (
    <li>
      <a
        href={href}
        aria-label={label}
        {...(web ? { target: "_blank", rel: "noreferrer noopener" } : { title: href.slice(7) })}
        className="grid h-10 w-10 place-items-center rounded-full border border-line text-ink2 transition-colors duration-400 ease-haptic hover:bg-field hover:text-bone"
      >
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className="h-[17px] w-[17px]"
        >
          {children}
        </svg>
      </a>
    </li>
  );
}
