"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useState } from "react";
import type { Word } from "@/lib/path/words";
import { Cards } from "./Cards";
import { Match } from "./Match";

const MODES = ["Cards", "Match"] as const;

export function WordPractice({ set, title, words }: { set: string; title: string; words: Word[] }) {
  const [mode, setMode] = useState<(typeof MODES)[number]>("Cards");
  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-line bg-panel">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <Link href="/words" aria-label="Back to all words" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</h1>
          <div role="group" aria-label="Way to practice" className="flex rounded-md bg-elevated p-0.5">
            {MODES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={mode === name}
                onClick={() => setMode(name)}
                className={`h-8 rounded px-3 text-[13px] font-medium ${mode === name ? "bg-segment" : "text-muted hover:text-fg"}`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <main className="mx-auto flex min-h-full max-w-xl flex-col px-4 py-6">
          {mode === "Cards" ? <Cards set={set} words={words} onMatch={() => setMode("Match")} /> : <Match words={words} />}
        </main>
      </div>
    </div>
  );
}
