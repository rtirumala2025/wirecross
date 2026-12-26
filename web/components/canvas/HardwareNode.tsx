"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo, type ComponentType } from "react";
import {
  ArduinoIcon,
  GatewayIcon,
  HostTerminalIcon,
  LogicProbeIcon,
  MacMiniIcon,
  RaspberryPiIcon,
  SshServiceIcon,
  type HardwareIconProps,
} from "@/components/icons/HardwareIcons";
import type { DeviceKind, HardwareNodeType } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

export const DEVICE_ICONS: Record<DeviceKind, ComponentType<HardwareIconProps>> = {
  arduino: ArduinoIcon,
  "raspberry-pi": RaspberryPiIcon,
  router: GatewayIcon,
  "logic-probe": LogicProbeIcon,
  host: HostTerminalIcon,
  service: SshServiceIcon,
  "mac-mini": MacMiniIcon,
};

// Level with the card title (its row centre sits 38px down), so wires stay straight when card heights differ.
const SIDE_HANDLE = { top: 38 };

function HardwareNodeCard({ data, selected }: NodeProps<HardwareNodeType>) {
  const Icon = DEVICE_ICONS[data.kind];

  return (
    <div
      className={`ease-standard w-[260px] rounded-xl border bg-panel p-4 transition-[border-color,box-shadow] duration-200 ${
        selected ? "border-copper ring-2 ring-copper/35" : "border-line hover:border-line-hover"
      }`}
    >
      <Handle id="in" type="target" position={Position.Left} isConnectable={false} style={SIDE_HANDLE} />
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-elevated">
          <Icon status={data.status} className="size-10 text-muted" />
        </span>
        <span className="truncate text-[15px] font-semibold">{data.title}</span>
      </div>
      <p className="mt-2 text-[13px] text-muted">{data.role}</p>
      {/* A badge marks a security state; a device nobody has judged needs none. */}
      {data.status !== "inspecting" && (
        <div className="mt-2">
          <StatusBadge status={data.status} />
        </div>
      )}
      <ul className="mt-3 flex flex-wrap gap-1">
        {data.interfaces.map((tag) => (
          <li
            key={tag}
            className="rounded border border-line bg-terminal px-1.5 py-0.5 font-mono text-xs text-muted tabular-nums"
          >
            {tag}
          </li>
        ))}
      </ul>
      <Handle id="out" type="source" position={Position.Right} isConnectable={false} style={SIDE_HANDLE} />
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} className="opacity-0" />
      <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} className="opacity-0" />
      {/* Used by the stacked phone layout when a wire runs upwards. */}
      <Handle id="up-out" type="source" position={Position.Top} isConnectable={false} className="opacity-0" />
      <Handle id="up-in" type="target" position={Position.Bottom} isConnectable={false} className="opacity-0" />
    </div>
  );
}

export const HardwareNode = memo(HardwareNodeCard);
