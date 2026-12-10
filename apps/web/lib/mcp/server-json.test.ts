import { describe, expect, it } from "vitest";
import manifest from "../../server.json";

/** The MCP registry refuses a longer one (server.schema.json, ServerDetail.description). */
const DESCRIPTION_MAX = 100;

describe("server.json", () => {
  it("fits the MCP registry's limits", () => {
    expect(manifest.description.length).toBeGreaterThan(0);
    expect(manifest.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(manifest.title.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(manifest.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  });
});
