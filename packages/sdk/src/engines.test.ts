import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

/** The lowest version a `>=a.b.c` range allows, as one comparable number. */
function floor(range: string): number {
  const [major = 0, minor = 0, patch = 0] = (/>=\s*([\d.]+)/.exec(range)?.[1] ?? "0")
    .split(".")
    .map(Number);
  return major * 1e6 + minor * 1e3 + patch;
}

describe("engines.node", () => {
  const pkg = read("../package.json");

  it.each(Object.keys(pkg.dependencies))("is high enough for %s", (name) => {
    const needs: string = read(`../node_modules/${name}/package.json`).engines?.node ?? ">=0";
    expect(floor(pkg.engines.node)).toBeGreaterThanOrEqual(floor(needs));
  });
});
