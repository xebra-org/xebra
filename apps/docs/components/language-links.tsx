import { languageNames } from "@/lib/i18n";
import Link from "next/link";

/** The other languages of a page. Renders nothing for a page that was not translated. */
export function LanguageLinks({
  current,
  translations,
}: {
  current: string;
  translations: { lang: string; url: string }[];
}) {
  const others = translations.filter((t) => t.lang !== current);
  if (others.length === 0) return null;
  return (
    <nav aria-label="Languages" className="flex flex-wrap gap-4 text-sm">
      {others.map((t) => (
        <Link key={t.lang} href={t.url} hrefLang={t.lang} lang={t.lang} className="underline">
          {languageNames[t.lang]}
        </Link>
      ))}
    </nav>
  );
}
