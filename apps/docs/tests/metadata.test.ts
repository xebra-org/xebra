import { describe, expect, it } from "vitest";
import { pageMetadata } from "../lib/metadata";

const page = (url: string, slugs: string[]) => ({
  url,
  slugs,
  data: { title: "Quickstart", description: "Send your first transfer." },
});

describe("pageMetadata", () => {
  // Search Console reported the docs home as "duplicate without user-selected canonical".
  it("names the docs home as its own canonical address", () => {
    expect(pageMetadata(page("/docs", [])).alternates?.canonical).toBe("/docs");
  });

  it("does the same for every other page, with its title, description and image", () => {
    const meta = pageMetadata(page("/docs/quickstart", ["quickstart"]));
    expect(meta.alternates?.canonical).toBe("/docs/quickstart");
    expect(meta.title).toBe("Quickstart");
    expect(meta.description).toBe("Send your first transfer.");
    expect(meta.openGraph?.images).toBe("/og/docs/quickstart/image.png");
  });
});
