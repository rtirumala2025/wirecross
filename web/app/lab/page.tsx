import type { Metadata } from "next";
import { Suspense } from "react";
import { StatusBar } from "@/components/StatusBar";
import { TopBar } from "@/components/TopBar";
import { TopologyCanvas } from "@/components/canvas/TopologyCanvas";
import { SidePanel } from "@/components/panel/SidePanel";
import { LabProvider } from "@/context/LabContext";
import { scenarioFromQuery } from "@/lib/scenarios/registry";

export const metadata: Metadata = {
  title: "Interactive lab · WireCross",
  alternates: { canonical: "/lab" },
};

type LabSearchParams = Promise<{ scenario?: string | string[] }>;

/** Reads the URL inside Suspense so the page shell stays shared across links. */
async function Workspace({ searchParams }: { searchParams: LabSearchParams }) {
  const { scenario } = await searchParams;
  const scenarioId = scenarioFromQuery(scenario);
  return (
    // Keyed by scenario: LabProvider reads initialScenario only on mount, so a client-side
    // link to another scenario would otherwise keep the previous one on screen.
    <LabProvider key={scenarioId} initialScenario={scenarioId}>
      <div className="flex h-dvh w-screen flex-col overflow-hidden">
        <h1 className="sr-only">WireCross interactive lab</h1>
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1" aria-label="Device topology">
            <TopologyCanvas />
          </main>
          <SidePanel />
        </div>
        <StatusBar />
      </div>
    </LabProvider>
  );
}

export default function LabPage({ searchParams }: { searchParams: LabSearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="grid h-dvh w-screen place-items-center text-[13px] text-muted">
          Loading the lab…
        </div>
      }
    >
      <Workspace searchParams={searchParams} />
    </Suspense>
  );
}
