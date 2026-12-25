import { DOCS_URL } from "../../site";

/**
 * The two "stuck transfer" guides that the docs site has in Spanish and Portuguese
 * (`apps/docs/content/docs/guides/*.es.mdx`, `*.pt.mdx`). The docs call Brazilian Portuguese `pt`.
 * A translated page links to its own language's copy, never to the English one.
 */
export type GuidePage = "my-transfer-is-stuck" | "claim-a-stuck-transfer";

export function guideUrl(docsLanguage: "es" | "pt", page: GuidePage): string {
  return `${DOCS_URL}/${docsLanguage}/docs/guides/${page}`;
}
