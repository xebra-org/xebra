/**
 * SuiNS names, the part both the browser and the server read: what counts as a name, and what to
 * say when one cannot be used. The lookup itself is `suins-lookup.ts`, which only the server calls.
 */

export type SuiNameResult =
  | { status: "found"; address: string }
  | { status: "not_found" | "no_address" | "expired" | "unavailable" };

const LABEL = "[a-z0-9](?:[a-z0-9-]*[a-z0-9])?";
/** `alice.sui`, `pay.alice.sui`, `@alice` or `pay@alice`: the two ways SuiNS writes a name. */
const NAME = new RegExp(`^(?:(?:${LABEL}\\.)+sui|(?:${LABEL}(?:\\.${LABEL})*)?@${LABEL})$`);

/** The name in what was typed, lower-cased as the node requires, or null if it is not one. */
export function readSuiName(input: string): string | null {
  const name = input.trim().toLowerCase();
  return name.length <= 128 && NAME.test(name) ? name : null;
}

export function suiNameProblem(
  status: Exclude<SuiNameResult["status"], "found">,
  name: string,
): string {
  switch (status) {
    case "not_found":
      return `${name} is not a registered SuiNS name. Check the spelling.`;
    case "no_address":
      return `${name} is registered but points to no address. Ask for the Sui address instead.`;
    case "expired":
      return `${name} has expired, so it cannot be used. Ask for the Sui address instead.`;
    case "unavailable":
      return `We could not look up ${name} just now. Try again, or paste the Sui address.`;
  }
}
