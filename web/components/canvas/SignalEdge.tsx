"use client";

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import { memo } from "react";
import { useLab } from "@/context/LabContext";
import type { SignalEdgeType } from "@/lib/types";
import { STATUS_STYLES } from "./status";

function SignalWire({
  id,
  data,
  selected,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: EdgeProps<SignalEdgeType>) {
  const { dispatch } = useLab();
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });
  if (!data) return null;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={20}
        style={{
          stroke: selected ? "var(--color-copper)" : STATUS_STYLES[data.status].stroke,
          strokeWidth: selected ? 2 : 1.5,
        }}
      />
      {data.active && (
        <circle r={3.5} fill="var(--color-gold)" className="pointer-events-none motion-reduce:hidden">
          <animateMotion dur="2.4s" repeatCount="indefinite" path={path} />
        </circle>
      )}
      <EdgeLabelRenderer>
        <button
          type="button"
          onClick={() => dispatch({ type: "SELECT", element: { kind: "edge", id } })}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            // Selecting a node lifts its wires to z-index 1000; stay above them.
            zIndex: 1001,
          }}
          className={`nodrag nopan pointer-events-auto absolute flex flex-col items-center rounded-md border bg-panel px-2 py-0.5 font-mono text-[11px] leading-4 whitespace-nowrap ${
            selected ? "border-copper text-copper" : "border-line text-muted hover:border-line-hover"
          }`}
        >
          <span>{data.protocol}</span>
          <span className={`uppercase ${STATUS_STYLES[data.status].text}`}>
            {STATUS_STYLES[data.status].label}
          </span>
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

export const SignalEdge = memo(SignalWire);
