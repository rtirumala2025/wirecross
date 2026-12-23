"use client";

import { useLab } from "@/context/LabContext";
import { SCENARIO_LIST } from "@/lib/scenarios/registry";

export function StatusBar() {
  const { state, isHardened } = useLab();
  const ref = state.selectedElement;
  const selectedName =
    ref?.kind === "node"
      ? state.nodes.find((node) => node.id === ref.id)?.data.title
      : state.edges.find((edge) => edge.id === ref?.id)?.data?.protocol;

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t border-line bg-canvas px-3 font-mono text-xs whitespace-nowrap text-muted tabular-nums">
      <div className="flex min-w-0 gap-4">
        <span>SCENARIO {state.activeScenarioId}</span>
        <span className="truncate">SEL {selectedName ?? "NONE"}</span>
        <span className={isHardened ? "text-hardened" : "text-vulnerable"}>
          {isHardened ? "HARDENED" : "VULNERABLE"}
        </span>
      </div>
      <div className="flex gap-4">
        <span>{state.mode === "hardware" ? "HARDWARE-IN-THE-LOOP" : "SIMULATION ENGINE"}</span>
        <span>
          {state.completedScenarios.length}/{SCENARIO_LIST.length} Scenarios Patched
        </span>
      </div>
    </footer>
  );
}
