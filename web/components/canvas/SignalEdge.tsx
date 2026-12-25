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
  const status = STATUS_STYLES[data.status];
  const StatusIcon = status.icon;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={20}
        style={{
          stroke: selected ? "var(--color-copper)" : STATUS_STYLES[data.status].stroke,
          strokeWidth: selected ? 2.5 : 2,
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
          title={`${data.protocol}: ${status.label}`}
          className={`nodrag nopan pointer-events-auto absolute flex h-6 max-sm:h-10 items-center gap-1.5 rounded-full border bg-panel px-2.5 text-xs font-medium whitespace-nowrap ${
            selected ? "border-copper text-copper" : "border-line hover:border-line-hover"
          }`}
        >
          <StatusIcon className={`size-3 ${status.text}`} aria-hidden />
          {data.shortLabel}
          <span className="sr-only">, {status.label}</span>
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

export const SignalEdge = memo(SignalWire);
