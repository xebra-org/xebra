"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "../../lib/i18n";
import {
  LOCALE_KEY,
  LOCALE_NAMES,
  PUBLISHED_LOCALES,
  splitLocale,
  suggestLocale,
  switchHref,
} from "../../lib/i18n/switch";
import { cn } from "../ui/cn";

/**
 * The same page in the other languages, as plain links so crawlers reach every version. It never
 * redirects: the remembered or browser language is only marked.
 */
export function LanguageSwitcher({
  locales = PUBLISHED_LOCALES,
  onPick,
  className,
}: {
  locales?: readonly Locale[];
  onPick?: () => void;
  className?: string;
}) {
  const pathname = usePathname() ?? "/";
  const current = splitLocale(pathname).locale;
  const [suggested, setSuggested] = useState<Locale | null>(null);

  useEffect(() => {
    let remembered: string | null = null;
    try {
      remembered = localStorage.getItem(LOCALE_KEY);
    } catch {}
    setSuggested(suggestLocale(remembered, navigator.languages, current, locales));
  }, [current, locales]);

  if (locales.length < 2) return null;

  const pick = (locale: Locale) => {
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {}
    onPick?.();
  };

  return (
    <nav aria-label="Language" className={className}>
      <ul className="inline-flex list-none flex-wrap rounded-full border border-line p-[3px] text-[0.8125rem]">
        {locales.map((locale) => (
          <li key={locale}>
            <Link
              href={switchHref(pathname, locale)}
              hrefLang={locale}
              aria-current={locale === current ? "true" : undefined}
              onClick={() => pick(locale)}
              className={cn(
                "inline-flex h-[34px] items-center gap-1.5 rounded-full border px-[13px] font-medium transition-colors duration-400 ease-haptic",
                locale === current
                  ? "border-accent bg-card text-ink"
                  : "border-transparent text-ink2 hover:text-ink",
              )}
            >
              <span lang={locale}>{LOCALE_NAMES[locale]}</span>
              {locale === suggested && (
                <>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
                  <span className="sr-only">(suggested)</span>
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
