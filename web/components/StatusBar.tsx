"use client";

import { useLab } from "@/context/LabContext";
import { CATALOG } from "@/lib/curriculum/catalog";
import { useProgress } from "@/lib/storage/progress-store";

export function StatusBar() {
  const { state } = useLab();
  const { progress } = useProgress();
  const done = CATALOG.filter((lab) => progress.labs[lab.slug]?.status === "completed").length;

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t border-line bg-panel px-4 text-xs text-muted tabular-nums">
      <span>{state.mode === "hardware" ? "Hardware-in-the-loop" : "Browser simulation"}</span>
      <span>
        {done} of {CATALOG.length} labs completed
      </span>
    </footer>
  );
}
