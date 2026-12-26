"use client";

import {
  Background,
  BackgroundVariant,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeChangeset,
  type EdgeTypes,
  type NodeChangeset,
  type NodeTypes,
} from "@xyflow/react";
import { Maximize, Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { useLab } from "@/context/LabContext";
import { focusWhenShown } from "@/components/lab/focus";
import type { ElementRef, HardwareNodeType, SignalEdgeType } from "@/lib/types";
import { HardwareNode } from "./HardwareNode";
import { SignalEdge } from "./SignalEdge";
import { stack } from "./stacked";
import { STATUS_STYLES } from "./status";

// Module scope keeps these referentially stable across renders.
const nodeTypes: NodeTypes = { hardwareNode: HardwareNode };
const edgeTypes: EdgeTypes = { signalEdge: SignalEdge };
const wideFit = { padding: "8%", maxZoom: 1.5 } as const;
// Phones show cards at their real size, with room below for the controls.
const narrowFit = { padding: { top: "12px", right: "12px", bottom: "56px", left: "12px" }, maxZoom: 1 } as const;

const NARROW = "(max-width: 639px)";
function useNarrow() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(NARROW);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const motion = (ms: number) => (reducedMotion() ? 0 : ms);

const RESET_POPOVER = "reset-confirm";

function CanvasControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const fitViewOptions = useNarrow() ? narrowFit : wideFit;
  const { lab, state, resetLab: reset } = useLab();
  const edited = state.patchCode !== lab.patch.starter;

  const controls = [
    { label: "Zoom in", icon: Plus, run: () => zoomIn({ duration: motion(200) }) },
    { label: "Zoom out", icon: Minus, run: () => zoomOut({ duration: motion(200) }) },
    {
      label: "Fit view",
      icon: Maximize,
      run: () => fitView({ ...fitViewOptions, duration: motion(300) }),
    },
    {
      label: "Reset lab",
      icon: RotateCcw,
      // Ask first only when there is code to lose.
      run: () =>
        edited ? document.getElementById(RESET_POPOVER)?.showPopover() : reset(),
    },
  ];

  return (
    <Panel position="bottom-left">
      <div className="flex gap-2 rounded-lg border border-line bg-panel p-1">
        {controls.map(({ label, icon: Icon, run }) => (
          <button
            key={label}
            type="button"
            onClick={run}
            aria-label={label}
            title={label}
            className="grid size-8 place-items-center max-sm:size-10 rounded-md text-muted hover:bg-elevated hover:text-fg"
          >
            <Icon className="size-4" aria-hidden />
          </button>
        ))}
      </div>
      <ConfirmPopover
        id={RESET_POPOVER}
        title="Reset this lab?"
        message="Your code changes will be lost. Earned XP stays."
        onConfirm={reset}
        className="bottom-24 left-3"
      />
    </Panel>
  );
}

/** React Flow only fits on mount, so refit when the canvas itself changes size. */
function useRefitOnResize(fitViewOptions: typeof wideFit | typeof narrowFit) {
  const ref = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!ref.current) return;
    // The observer reports once on observe; the mount fit should not animate.
    let initial = true;
    const observer = new ResizeObserver(() => {
      void fitView({ ...fitViewOptions, duration: initial ? 0 : motion(300) });
      initial = false;
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fitView, fitViewOptions]);

  return ref;
}

function Flow() {
  const { state, isOffline, dispatch } = useLab();
  const narrow = useNarrow();
  const fitViewOptions = narrow ? narrowFit : wideFit;
  const containerRef = useRefitOnResize(fitViewOptions);
  const { selectedElement } = state;

  const layout = useMemo(
    () => (narrow ? stack(state.nodes, state.edges) : { nodes: state.nodes, edges: state.edges }),
    [narrow, state.nodes, state.edges],
  );
  // LabContext owns selection; React Flow's flag is derived from it.
  const nodes = useMemo(
    () =>
      layout.nodes.map((node) => ({
        ...node,
        ariaLabel: `${node.data.title}, ${STATUS_STYLES[node.data.status].label}`,
        selected: selectedElement?.kind === "node" && selectedElement.id === node.id,
      })),
    [layout.nodes, selectedElement],
  );
  const titleOf = useCallback(
    (id: string) => layout.nodes.find((node) => node.id === id)?.data.title ?? id,
    [layout.nodes],
  );
  const edges = useMemo(
    () =>
      layout.edges.map((edge) => ({
        ...edge,
        data: edge.data && { ...edge.data, active: edge.data.active && !isOffline },
        // Screen readers get device names, not ids. The label button is the control.
        ariaLabel: `Wire between ${titleOf(edge.source)} and ${titleOf(edge.target)}`,
        selected: selectedElement?.kind === "edge" && selectedElement.id === edge.id,
      })),
    [layout.edges, selectedElement, isOffline, titleOf],
  );

  const select = useCallback(
    (kind: ElementRef["kind"], id: string) => dispatch({ type: "SELECT", element: { kind, id } }),
    [dispatch],
  );

  // Selection changes cover keyboard users, who never fire the click handlers.
  const syncSelection = useCallback(
    (kind: ElementRef["kind"], changes: { id: string; selected: boolean }[]) => {
      for (const { id, selected } of changes) {
        if (selected) select(kind, id);
        else dispatch({ type: "DESELECT", element: { kind, id } });
      }
    },
    [dispatch, select],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<HardwareNodeType>) => {
      dispatch({ type: "NODES_CHANGE", changes });
      syncSelection("node", changes.getByType("select"));
    },
    [dispatch, syncSelection],
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<SignalEdgeType>) => {
      dispatch({ type: "EDGES_CHANGE", changes });
      syncSelection("edge", changes.getByType("select"));
    },
    [dispatch, syncSelection],
  );

  return (
    <ReactFlow<HardwareNodeType, SignalEdgeType>
      ref={containerRef}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={(_, node) => select("node", node.id)}
      // Enter opens the inspector even when the device is already selected.
      onKeyDown={(event) => {
        const id = event.key === "Enter" && (event.target as HTMLElement).closest(".react-flow__node")?.getAttribute("data-id");
        if (!id) return;
        select("node", id);
        focusWhenShown("selection-title");
      }}
      onEdgeClick={(_, edge) => select("edge", edge.id)}
      onPaneClick={() => dispatch({ type: "SELECT", element: null })}
      nodesConnectable={false}
      edgesReconnectable={false}
      deleteKeyCode={null}
      // Each wire's label button is its one tab stop.
      edgesFocusable={false}
      ariaLabelConfig={{ "node.a11yDescription.default": "Press Enter to inspect this device." }}
      // On phones a drag scrolls the page.
      nodesDraggable={!narrow}
      panOnDrag={!narrow}
      preventScrolling={!narrow}
      fitView
      fitViewOptions={fitViewOptions}
      minZoom={0.3}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="var(--color-line)" />
      {isOffline && (
        <Panel position="top-left" className="m-3">
          <p role="status" className="max-w-xs rounded-md border border-line-hover bg-panel px-3 py-2 text-[13px] text-muted">
            No hardware connected. The web app cannot talk to the bridge yet, so this topology shows the
            lab&apos;s simulated state, not live traffic.
          </p>
        </Panel>
      )}
      <CanvasControls />
    </ReactFlow>
  );
}

export function TopologyCanvas() {
  const { state } = useLab();
  return (
    // Remounting per scenario load discards React Flow's internal state and refits.
    <ReactFlowProvider key={state.revision}>
      <Flow />
    </ReactFlowProvider>
  );
}
