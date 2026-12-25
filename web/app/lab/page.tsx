import { StatusBar } from "@/components/StatusBar";
import { TopBar } from "@/components/TopBar";
import { TopologyCanvas } from "@/components/canvas/TopologyCanvas";
import { SidePanel } from "@/components/panel/SidePanel";
import { LabProvider } from "@/context/LabContext";

export default function Home() {
  return (
    <LabProvider>
      <div className="flex h-dvh w-screen flex-col overflow-hidden">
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
