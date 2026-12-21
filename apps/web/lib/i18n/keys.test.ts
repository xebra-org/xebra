import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOGS, SUPPORTED_LOCALES } from "./index";
import { en } from "./messages/en";

const WEB = join(__dirname, "../..");
const KEYS = Object.keys(en);

/** Every source file that could look a message up: tests and the catalogs themselves do not count. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "messages" ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("message keys", () => {
  // A locale ships once it has any message of its own. From then on a gap would put English in the
  // middle of a sentence, so it has to be complete. An empty catalog is a language not started.
  it.each(SUPPORTED_LOCALES)("%s has every key, or none yet", (locale) => {
    const catalog: Record<string, string | undefined> = CATALOGS[locale];
    if (Object.keys(catalog).length === 0) return;
    expect(KEYS.filter((key) => !catalog[key]?.trim())).toEqual([]);
    expect(Object.keys(catalog).filter((key) => !KEYS.includes(key))).toEqual([]);
  });

  it("uses every key somewhere in the app", () => {
    const code = ["app", "components", "lib"]
      .flatMap((dir) => sources(join(WEB, dir)))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    // A key counts as used when it appears as a whole string literal, so keys kept in a table and
    // passed to t() later are found too. Keys built from pieces would have to be listed here.
    const unused = KEYS.filter((key) => !['"', "'", "`"].some((q) => code.includes(q + key + q)));
    expect(unused, `unused in ${relative(process.cwd(), WEB) || "apps/web"}`).toEqual([]);
  });
});
