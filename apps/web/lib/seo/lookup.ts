import type { Doc } from "./docs";

/** Every page, and whether the Stellar contract's destinations were read when listing them. */
export type DocList = { docs: Doc[]; complete: boolean };

/**
 * A page from the list, or undefined when there is none. Throws instead when the contract could not
 * be read: a missing page may then be a real one, and a 404 would be cached over its good copy for a
 * day. An error leaves the cached copy in place.
 */
export function docOrFail(
  { docs, complete }: DocList,
  wanted: (doc: Doc) => boolean,
): Doc | undefined {
  const doc = docs.find(wanted);
  if (!doc && !complete) throw new Error("the Stellar contract could not be read; try again");
  return doc;
}
