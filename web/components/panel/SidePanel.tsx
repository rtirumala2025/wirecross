"use client";

import type { KeyboardEvent } from "react";
import { useLab } from "@/context/LabContext";
import type { PanelTab } from "@/lib/types";
import { InspectorTab } from "./InspectorTab";
import { MissionBriefTab } from "./MissionBriefTab";
import { PatchEditorTab } from "./PatchEditorTab";

const TABS: { id: PanelTab; label: string }[] = [
  { id: "inspector", label: "Inspector" },
  { id: "patch", label: "Patch Editor" },
  { id: "brief", label: "Mission Brief" },
];

export function SidePanel() {
  const { state, dispatch } = useLab();

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const current = TABS.findIndex((tab) => tab.id === state.activeTab);
    const next = TABS[(current + step + TABS.length) % TABS.length];
    dispatch({ type: "SET_TAB", tab: next.id });
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-l border-line bg-panel xl:w-[440px]">
      <div role="tablist" aria-label="Lab panels" onKeyDown={onKeyDown} className="flex shrink-0 border-b border-line">
        {TABS.map((tab) => {
          const active = tab.id === state.activeTab;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="lab-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => dispatch({ type: "SET_TAB", tab: tab.id })}
              className={`h-10 flex-1 border-b-2 text-[13px] font-medium ${
                active ? "border-copper text-fg" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        id="lab-panel"
        role="tabpanel"
        aria-labelledby={`tab-${state.activeTab}`}
        // Keyed so scroll position and open hints reset with the scenario.
        key={`${state.revision}-${state.activeTab}`}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {state.activeTab === "inspector" && <InspectorTab />}
        {state.activeTab === "patch" && <PatchEditorTab />}
        {state.activeTab === "brief" && <MissionBriefTab />}
      </div>
    </aside>
  );
}
