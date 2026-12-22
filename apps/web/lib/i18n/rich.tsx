import { Fragment, type ReactNode } from "react";
import { t } from "./index";
import type { MessageKey } from "./messages/en";

/**
 * A message with elements inside it, such as a link in the middle of a sentence: each `{name}` is
 * replaced by `parts.name`, so the translator gets the whole sentence and can move the pieces.
 */
export function rich(key: MessageKey, parts: Record<string, ReactNode>): ReactNode {
  // Splitting on a captured group leaves the names at the odd places.
  return t(key)
    .split(/\{(\w+)\}/)
    .map((piece, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one fixed message never reorder
      <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>
    ));
}
