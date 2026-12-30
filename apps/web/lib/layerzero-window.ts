/**
 * How long a LayerZero send usually takes, in words, from what was measured on 21 December 2026
 * (the median of recent sends). Out of Stellar it is about half an hour whatever the destination;
 * into Stellar it depends on the chain it starts on. A chain we have not measured gets the
 * cautious figure, never a guess that sounds exact.
 */
const LZ_MEASURED: Readonly<Record<string, string>> = {
  polygon: "about 2 minutes",
  ethereum: "about 20 minutes",
  arbitrum: "about 20 minutes",
  plasma: "about 30 minutes",
  ink: "about 50 minutes",
};
const LZ_FROM_STELLAR = "about half an hour";
export const LZ_UNMEASURED = "up to an hour";

export function layerZeroWindow(from: string, to: string): string {
  if (from === "stellar") return LZ_FROM_STELLAR;
  if (to === "stellar") return LZ_MEASURED[from] ?? LZ_UNMEASURED;
  return LZ_UNMEASURED;
}
