"use client";

import { MessageCircleQuestion } from "lucide-react";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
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

  // Each tab keeps its own scroll position until the lab is reset.
  const body = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, number>());
  const view = `${state.revision}-${state.activeTab}`;
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = positions.current.get(view) ?? 0;
  }, [view]);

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
      className={`flex w-full flex-col border-line bg-panel max-lg:border-t lg:w-(--panel-width,400px) lg:max-w-[60vw] lg:shrink-0 ${
        state.activeTab === "brief" ? "max-lg:shrink-0" : "min-h-0 flex-1 lg:flex-none"
      } ${
        // Code needs more room than prose.
        state.activeTab === "patch" ? "xl:w-(--panel-width,480px)" : "xl:w-(--panel-width,440px)"
      }`}
    >
      <div className="flex shrink-0 items-center gap-2 p-3 max-lg:hidden">
        <div
          role="tablist"
          aria-label="Lab panels"
          onKeyDown={onKeyDown}
          className="relative flex h-8 flex-1 rounded-lg bg-elevated p-0.5 max-sm:h-11"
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
                className={`relative flex-1 rounded-md text-[13px] font-medium ${active ? "text-fg" : "text-muted hover:text-fg"}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          id="coach-toggle"
          type="button"
          aria-expanded={state.coachOpen}
          aria-controls="coach-drawer"
          onClick={() => dispatch({ type: "COACH", open: !state.coachOpen })}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-line-hover px-2.5 text-[13px] font-medium hover:border-muted"
        >
          <MessageCircleQuestion className="size-4" aria-hidden />
          Coach
        </button>
      </div>
      <div
        ref={body}
        id="lab-panel"
        role="tabpanel"
        aria-labelledby={`tab-${state.activeTab}`}
        onScroll={(event) => positions.current.set(view, event.currentTarget.scrollTop)}
        className="min-h-0 flex-1 overflow-y-auto max-lg:pt-2"
      >
        {state.activeTab === "brief" && <MissionBriefTab />}
        {state.activeTab === "inspector" && <InspectorTab />}
        {state.activeTab === "patch" && <PatchEditorTab />}
      </div>
    </aside>
  );
}
