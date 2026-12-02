import type { DeepLink } from "@xebra/sdk/core";

/**
 * What a link may fill into a form that sends to `destinations`.
 *
 * All or nothing on the destination: when the link names one this form does not offer, the amount and
 * recipient were written for a route that is not on screen, so none of it is filled in.
 */
export function linkFields<D extends string>(
  link: DeepLink,
  destinations: readonly D[],
): { to?: D; amount?: string; recipient?: string } {
  const to = destinations.find((d) => d === link.to);
  if (link.to && !to) return {};
  return {
    ...(to ? { to } : {}),
    ...(link.amount ? { amount: link.amount } : {}),
    ...(link.recipient ? { recipient: link.recipient } : {}),
  };
}
