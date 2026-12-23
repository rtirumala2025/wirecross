"use client";

import type { KeyboardEvent } from "react";
import { useLab } from "@/context/LabContext";
import type { PanelTab } from "@/lib/types";
import { InspectorTab } from "./InspectorTab";
import { MissionBriefTab } from "./MissionBriefTab";
import { PatchEditorTab } from "./PatchEditorTab";

/** Ordered as the learner's journey. */
const TABS: { id: PanelTab; label: string }[] = [
  { id: "brief", label: "Brief" },
  { id: "inspector", label: "Inspect" },
  { id: "patch", label: "Patch" },
];

export function SidePanel() {
  const { state, dispatch } = useLab();
  const activeIndex = TABS.findIndex((tab) => tab.id === state.activeTab);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(activeIndex + step + TABS.length) % TABS.length];
    dispatch({ type: "SET_TAB", tab: next.id });
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <aside
      className={`flex w-[380px] shrink-0 flex-col border-l border-line bg-panel ${
        // Code needs more room than prose.
        state.activeTab === "patch" ? "xl:w-[480px]" : "xl:w-[440px]"
      }`}
    >
      <div className="shrink-0 p-3">
        <div
          role="tablist"
          aria-label="Lab panels"
          onKeyDown={onKeyDown}
          className="relative flex h-8 rounded-lg bg-elevated p-0.5"
        >
          <span
            aria-hidden
            className="ease-standard absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-segment transition-transform duration-200 motion-reduce:transition-none"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          />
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
                className={`relative flex-1 rounded-md text-[13px] font-medium ${
                  active ? "text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
      <div
        id="lab-panel"
        role="tabpanel"
        aria-labelledby={`tab-${state.activeTab}`}
        // Keyed so scroll position and open hints reset with the scenario.
        key={`${state.revision}-${state.activeTab}`}
        className="panel-enter min-h-0 flex-1 overflow-y-auto"
      >
        {state.activeTab === "brief" && <MissionBriefTab />}
        {state.activeTab === "inspector" && <InspectorTab />}
        {state.activeTab === "patch" && <PatchEditorTab />}
      </div>
    </aside>
  );
}
