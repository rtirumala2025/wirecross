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
import { Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLab } from "@/context/LabContext";
import type { ElementRef, HardwareNodeType, SignalEdgeType } from "@/lib/types";
import { HardwareNode } from "./HardwareNode";
import { SignalEdge } from "./SignalEdge";

// Module scope keeps these referentially stable across renders.
const nodeTypes: NodeTypes = { hardwareNode: HardwareNode };
const edgeTypes: EdgeTypes = { signalEdge: SignalEdge };
const fitViewOptions = { padding: "8%", maxZoom: 1.25 } as const;

const LEGEND = [
  { label: "Vulnerable", color: "bg-vulnerable" },
  { label: "Hardened", color: "bg-hardened" },
  { label: "Inspecting", color: "bg-warning" },
  { label: "Selected", color: "bg-copper" },
  { label: "Traffic", color: "bg-gold" },
];

function CanvasControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const controls = [
    { label: "Zoom in", icon: Plus, run: () => zoomIn() },
    { label: "Zoom out", icon: Minus, run: () => zoomOut() },
    { label: "Fit view", icon: Maximize, run: () => fitView(fitViewOptions) },
  ];

  return (
    <Panel position="bottom-left">
      <div className="flex items-center gap-2 rounded-md border border-line bg-panel px-1.5 py-1">
        <div className="flex gap-2">
          {controls.map(({ label, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              onClick={run}
              aria-label={label}
              title={label}
              className="grid size-8 place-items-center rounded text-muted hover:bg-elevated hover:text-fg"
            >
              <Icon className="size-3.5" aria-hidden />
            </button>
          ))}
        </div>
        <ul aria-label="Legend" className="flex gap-3 border-l border-line px-2 text-[11px] text-muted">
          {LEGEND.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${item.color}`} />
              {item.label}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

/** React Flow only fits on mount, so refit when the canvas itself changes size. */
function useRefitOnResize() {
  const ref = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(() => void fitView(fitViewOptions));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fitView]);

  return ref;
}

function Flow() {
  const { state, isOffline, dispatch } = useLab();
  const containerRef = useRefitOnResize();
  const { selectedElement } = state;

  // LabContext owns selection; React Flow's flag is derived from it.
  const nodes = useMemo(
    () =>
      state.nodes.map((node) => ({
        ...node,
        selected: selectedElement?.kind === "node" && selectedElement.id === node.id,
      })),
    [state.nodes, selectedElement],
  );
  const edges = useMemo(
    () =>
      state.edges.map((edge) => ({
        ...edge,
        data: edge.data && { ...edge.data, active: edge.data.active && !isOffline },
        selected: selectedElement?.kind === "edge" && selectedElement.id === edge.id,
      })),
    [state.edges, selectedElement, isOffline],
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
      onEdgeClick={(_, edge) => select("edge", edge.id)}
      onPaneClick={() => dispatch({ type: "SELECT", element: null })}
      nodesConnectable={false}
      edgesReconnectable={false}
      deleteKeyCode={null}
      fitView
      fitViewOptions={fitViewOptions}
      minZoom={0.3}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="var(--color-line)" />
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
