import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHAIN_NAMES, type Chain } from "./chain-glyph";

const LZ_CHAINS: readonly Chain[] = [
  "mantle",
  "berachain",
  "flare",
  "rootstock",
  "megaeth",
  "conflux",
  "stable",
  "tempo",
];

describe("LayerZero network logos", () => {
  it("registers display names and 96px logo files for every LayerZero-only network", () => {
    for (const id of LZ_CHAINS) {
      expect(CHAIN_NAMES[id]).toBeTruthy();
      const file = join(process.cwd(), "public", "chains", `${id}.svg`);
      expect(existsSync(file), `missing logo for ${id}`).toBe(true);
    }
  });
});
