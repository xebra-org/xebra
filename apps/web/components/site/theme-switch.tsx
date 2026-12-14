"use client";

import { useEffect, useState } from "react";
import { cn } from "../ui/cn";

type Choice = "system" | "light" | "dark";
const KEY = "xebra-theme";

/**
 * System, Light or Dark. System is the default and means the page follows the device; a choice is
 * kept in this browser only (the same key app/layout.tsx reads before first paint).
 */
export function ThemeSwitch() {
  const [choice, setChoice] = useState<Choice>("system");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "light" || saved === "dark") setChoice(saved);
    } catch {}
  }, []);

  const pick = (c: Choice) => {
    setChoice(c);
    try {
      if (c === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, c);
    } catch {}
    if (c === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = c;
  };

  return (
    <fieldset className="flex items-center gap-1 rounded-full border border-line bg-field p-1">
      <legend className="sr-only">Theme</legend>
      {(["system", "light", "dark"] as const).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={choice === c}
          onClick={() => pick(c)}
          className={cn(
            "min-h-8 rounded-full px-3 text-[0.8125rem] font-medium capitalize transition-colors duration-400 ease-haptic",
            choice === c ? "bg-card text-bone shadow-[var(--shadow)]" : "text-ink2 hover:text-bone",
          )}
        >
          {c}
        </button>
      ))}
    </fieldset>
  );
}

/** Footer groups fold on phones and always stand open from 768px up. */
export function FooterGroupsOpener() {
  useEffect(() => {
    const wide = matchMedia("(min-width: 768px)");
    const apply = () => {
      for (const d of document.querySelectorAll<HTMLDetailsElement>("footer details[data-group]")) {
        d.open = wide.matches;
      }
    };
    apply();
    wide.addEventListener("change", apply);
    return () => wide.removeEventListener("change", apply);
  }, []);
  return null;
}
