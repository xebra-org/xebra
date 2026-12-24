import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageSwitcher } from "./language-switcher";

vi.mock("next/navigation", () => ({ usePathname: () => "/es/fees" }));

describe("LanguageSwitcher", () => {
  it("links every published language and marks the current one", () => {
    const html = renderToStaticMarkup(
      createElement(LanguageSwitcher, { locales: ["en", "es", "pt-BR"] }),
    );
    expect(html).toContain('aria-label="Language"');
    expect(html).toContain('href="/fees"');
    expect(html).toContain('href="/pt-BR/fees"');
    expect(html).toContain('<span lang="pt-BR">Português</span>');
    expect(html).toMatch(/aria-current="true"[^>]*href="\/es\/fees"/);
  });

  it("renders nothing while only English has pages", () => {
    expect(renderToStaticMarkup(createElement(LanguageSwitcher))).toBe("");
  });
});
