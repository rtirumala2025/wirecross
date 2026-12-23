"use client";

import { useLab } from "@/context/LabContext";
import { SCENARIO_LIST } from "@/lib/scenarios/registry";

export function StatusBar() {
  const { state } = useLab();

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t border-line bg-canvas px-4 text-xs text-muted tabular-nums">
      <span>{state.mode === "hardware" ? "Hardware-in-the-loop" : "Simulation engine"}</span>
      <span>
        {state.completedScenarios.length} of {SCENARIO_LIST.length} scenarios patched
      </span>
    </footer>
  );
}
