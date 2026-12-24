# Proposal: content pages in other languages

FAQ, fees, how it works and security are generated from code (`apps/web/lib/seo/docs.ts`,
`faq.ts`) so their facts follow the contracts. A translation has to keep that.

## Approach

1. **One template per locale, one set of values.** Each sentence becomes a message with `{name}`
   placeholders. Figures (fee, minimum, caps, the as-of date) are inserted from `facts.ts` and are
   never typed into a catalog.
2. **Builders take a locale.** `buildDocs(locale)` and `buildFaq(locale)` return the same structure
   as today, with `en` as the default so current callers do not change.
3. **Numbers and dates** are formatted per locale at insertion time.
4. **FAQ JSON-LD** is built from the same localised items as the visible page and carries
   `inLanguage`.
5. **`llms.txt`, `llms-full.txt` and the `/md` copies stay English.** They keep calling the builders
   with the default.

## Guards

- A test that no catalog message contains a digit that belongs to a fee, limit or date.
- A test that every locale's template has the same placeholders as English (the catalog tests
  already check this).
- An English snapshot of each page before the change.

## Order of work

FAQ first (it carries the JSON-LD), then fees, how it works, security.

## Open questions

- Should a page fall back to English as a whole when its locale is incomplete, rather than mixing
  languages? Suggested: yes.
- Who reviews the translations? The glossary says unreviewed machine translations are not merged.
