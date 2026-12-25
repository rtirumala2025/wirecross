"use client";

import type { CSSProperties } from "react";
import { StatusBar } from "@/components/StatusBar";
import { TopBar } from "@/components/TopBar";
import { TopologyCanvas } from "@/components/canvas/TopologyCanvas";
import { stackHeight } from "@/components/canvas/stacked";
import { SidePanel } from "@/components/panel/SidePanel";
import { LabProvider } from "@/context/LabContext";
import { findLab } from "@/lib/curriculum/seed-labs";
import { CoachDrawer } from "./CoachDrawer";

/** The one runner for every lab: topology, panels and coach, all driven by the LabSpec. */
export function LabEngine({ slug }: { slug: string }) {
  const lab = findLab(slug);
  if (!lab) return null;

  return (
    // Keyed so moving between labs starts from a clean board.
    <LabProvider key={lab.slug} lab={lab}>
      <div className="flex min-h-dvh w-full flex-col lg:h-dvh lg:overflow-hidden">
        <h1 className="sr-only">{lab.title} · WireCross lab</h1>
        <TopBar />
        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
          <main
            className="h-(--stack-height) shrink-0 sm:h-[22rem] lg:h-auto lg:min-w-0 lg:flex-1"
            style={{ "--stack-height": `${stackHeight(lab.nodes.length)}px` } as CSSProperties}
            aria-label="Device topology"
          >
            <TopologyCanvas />
          </main>
          <SidePanel />
        </div>
        <StatusBar />
        <CoachDrawer />
      </div>
    </LabProvider>
  );
}
