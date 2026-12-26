"use client";

import { LabProvider } from "@/context/LabContext";
import type { LabSpec } from "@/lib/engine/types";
import { LabWorkspace } from "./LabWorkspace";

/** The one runner for every lab: topology, panels and coach, all driven by the LabSpec. */
export function LabEngine({ lab }: { lab: LabSpec }) {
  return (
    // Keyed so moving between labs starts from a clean board.
    <LabProvider key={lab.slug} lab={lab}>
      <LabWorkspace />
    </LabProvider>
  );
}
