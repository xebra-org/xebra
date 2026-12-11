/** Small pieces every written page is put together from. */

/** A page's Markdown copy: `/fees.md`; the home page's is `/index.md`. */
export const md = (path: string) => (path === "/" ? "/index.md" : `${path}.md`);

/** "Stellar, Sui and Solana", or with `joiner` "or". */
export function list(names: string[], joiner: "and" | "or" = "and"): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${joiner} ${names.at(-1)}`;
}
