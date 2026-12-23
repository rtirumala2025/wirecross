"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CircuitBoard, Microchip, Router, type LucideIcon } from "lucide-react";
import { memo } from "react";
import type { DeviceKind, HardwareNodeType } from "@/lib/types";
import { STATUS_STYLES } from "./status";

export const DEVICE_ICONS: Record<DeviceKind, LucideIcon> = {
  arduino: Microchip,
  "raspberry-pi": CircuitBoard,
  router: Router,
};

function HardwareNodeCard({ data, selected }: NodeProps<HardwareNodeType>) {
  const Icon = DEVICE_ICONS[data.kind];
  const status = STATUS_STYLES[data.status];

  return (
    <div
      className={`w-[220px] rounded-lg border bg-panel p-3 ${
        selected ? "border-copper" : "border-line hover:border-line-hover"
      }`}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="flex-1 truncate text-[13px] font-semibold">{data.title}</span>
        <span
          role="img"
          aria-label={status.label}
          title={status.label}
          className={`size-2 shrink-0 rounded-full ${status.dot}`}
        />
      </div>
      <p className="mt-1 text-xs text-muted">{data.role}</p>
      <ul className="mt-2 flex flex-wrap gap-1">
        {data.interfaces.map((tag) => (
          <li
            key={tag}
            className="rounded border border-line bg-terminal px-1.5 py-0.5 font-mono text-[10px] text-muted tabular-nums"
          >
            {tag}
          </li>
        ))}
      </ul>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

export const HardwareNode = memo(HardwareNodeCard);
