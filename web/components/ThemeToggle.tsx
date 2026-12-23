"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getTheme, setTheme, subscribeTheme } from "@/lib/theme";

export function ThemeToggle() {
  // The server renders "dark"; React swaps in the real theme right after hydration.
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "dark" as const);
  const next = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className="grid size-9 place-items-center rounded-md border border-line-hover text-muted hover:border-muted hover:text-fg"
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}
