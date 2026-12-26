"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, useSyncExternalStore } from "react";
import { ConnectionNotice } from "@/components/ConnectionNotice";
import { StatusBar } from "@/components/StatusBar";
import { focusCoachOpener, focusWhenShown } from "./focus";
import { TopBar } from "@/components/TopBar";
import { TopologyCanvas } from "@/components/canvas/TopologyCanvas";
import { stackHeight } from "@/components/canvas/stacked";
import { SidePanel } from "@/components/panel/SidePanel";
import { useLab } from "@/context/LabContext";
import { useSetting, writeSetting } from "@/lib/storage/local-setting";
import type { PanelTab } from "@/lib/types";
import { CoachDrawer } from "./CoachDrawer";

const WIDTH_KEY = "wirecross.panelWidth";
const MIN_WIDTH = 340;
const MAX_WIDTH = 760;

const clampWidth = (width: number) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

/** Cmd/Ctrl+Enter deploys from anywhere in the lab, and Escape closes the coach. */
function useLabShortcuts() {
  const { state, dispatch, deployPatch } = useLab();

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (event.repeat) return;
        dispatch({ type: "SET_TAB", tab: "patch" });
        dispatch({ type: "COACH", open: false });
        deployPatch();
        focusWhenShown("patch-diagnostics");
      } else if (event.key === "Escape" && state.coachOpen) {
        dispatch({ type: "COACH", open: false });
        focusCoachOpener(state.activeTab);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.coachOpen, state.activeTab, dispatch, deployPatch]);
}

/** Below Tailwind's `lg`, where the coach covers the whole workspace. */
const NARROW = "(max-width: 1023px)";

function watchNarrow(onChange: () => void) {
  const query = matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Phone and tablet navigation: one view at a time. */
function ViewTabs() {
  const { state, dispatch } = useLab();
  const views: { label: string; tab: PanelTab | "coach" }[] = [
    { label: "Topology", tab: "brief" },
    { label: "Telemetry", tab: "inspector" },
    { label: "Patch", tab: "patch" },
    { label: "Coach", tab: "coach" },
  ];
  const current = state.coachOpen ? "coach" : state.activeTab;

  return (
    <nav aria-label="Lab views" className="flex shrink-0 border-b border-line bg-panel lg:hidden">
      {views.map(({ label, tab }) => (
        <button
          key={tab}
          id={`view-${tab}`}
          type="button"
          aria-current={current === tab ? "true" : undefined}
          onClick={() => {
            dispatch({ type: "COACH", open: tab === "coach" });
            if (tab !== "coach") dispatch({ type: "SET_TAB", tab });
          }}
          className={`h-11 flex-1 border-b-2 text-[13px] font-medium ${
            current === tab ? "border-copper text-fg" : "border-transparent text-muted"
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

/** Drag, or use the arrow keys, to trade canvas for panel on wide screens. */
function SplitHandle({ width }: { width: number | null }) {
  const measure = (handle: HTMLElement) => handle.nextElementSibling?.getBoundingClientRect().width ?? MIN_WIDTH;
  const set = (next: number) => writeSetting(WIDTH_KEY, String(clampWidth(next)));

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    set(window.innerWidth - event.clientX);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowLeft" ? 24 : event.key === "ArrowRight" ? -24 : 0;
    if (!step) return;
    event.preventDefault();
    set((width ?? measure(event.currentTarget)) + step);
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize side panel"
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={width ?? 460}
      tabIndex={0}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
      onDoubleClick={() => writeSetting(WIDTH_KEY, null)}
      onKeyDown={onKeyDown}
      className="hidden w-1.5 shrink-0 cursor-col-resize touch-none border-l border-line bg-panel hover:bg-line-hover lg:block"
    />
  );
}

/** Topology, panel and coach, arranged side by side or one view at a time. */
export function LabWorkspace() {
  const { lab, state } = useLab();
  useLabShortcuts();

  const saved = Number(useSetting(WIDTH_KEY));
  const width = saved ? clampWidth(saved) : null;
  const topology = state.activeTab === "brief";
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false);
  const coachCovers = narrow && state.coachOpen;

  // On narrow screens the topology view scrolls as one page, and keeps its place.
  const scroller = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  useLayoutEffect(() => {
    if (topology && scroller.current) scroller.current.scrollTop = position.current;
  }, [topology]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <h1 className="sr-only">{lab.title} · WireCross lab</h1>
      <TopBar />
      <ViewTabs />
      <ConnectionNotice className="border-b" />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scroller}
          inert={coachCovers}
          onScroll={(event) => {
            if (topology) position.current = event.currentTarget.scrollTop;
          }}
          className={`relative flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden ${topology ? "max-lg:overflow-y-auto" : ""}`}
          style={width ? ({ "--panel-width": `${width}px` } as CSSProperties) : undefined}
        >
          <main
            className={`h-(--stack-height) shrink-0 sm:h-[22rem] lg:h-auto lg:min-w-0 lg:flex-1 lg:shrink ${
              // Kept at full size while hidden: React Flow cannot draw into a box with no area.
              // (and it marks its own nodes visible, so every descendant has to be overridden).
              topology ? "" : "max-lg:invisible max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:**:invisible!"
            }`}
            style={{ "--stack-height": `${stackHeight(lab.nodes.length)}px` } as CSSProperties}
            aria-label="Device topology"
          >
            <TopologyCanvas />
          </main>
          <SplitHandle width={width} />
          <SidePanel />
        </div>
        <CoachDrawer />
      </div>
      <div className="hidden lg:block">
        <StatusBar />
      </div>
    </div>
  );
}
