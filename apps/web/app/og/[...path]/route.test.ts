import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

// The app's tsconfig leaves JSX to Next, so under vitest the route's JSX asks for a global React.
vi.stubGlobal("React", React);

const get = (path: string) =>
  GET(new Request(`https://xebra.exchange/og/${path}`), {
    params: Promise.resolve({ path: path.split("/") }),
  });

describe("GET /og/…", () => {
  it("draws a route between two EVM chains", async () => {
    const res = await get("bridge/ink-to-plume");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(1_000);
  }, 30_000);

  it("is a 404 for a pair that is not a route", async () => {
    expect((await get("bridge/ink-to-ink")).status).toBe(404);
    expect((await get("bridge/ink-to-starknet")).status).toBe(404);
  });
});
