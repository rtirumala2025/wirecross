/** Shared runtime contracts: the topology graph, log frames and lab state. Lab data lives in lib/engine/types.ts. */
import type { Edge, Node } from "@xyflow/react";

/* ---------- Topology ---------- */

export type SecurityStatus = "vulnerable" | "hardened" | "inspecting";
export type DeviceKind = "arduino" | "raspberry-pi" | "router" | "logic-probe" | "host" | "service" | "mac-mini";

export interface DetailRow {
  label: string;
  value: string;
  /** Shown instead of `value` once the part is hardened. */
  patched?: string;
}

export type HardwareNodeData = {
  kind: DeviceKind;
  title: string;
  role: string;
  status: SecurityStatus;
  interfaces: string[];
  details: DetailRow[];
};

export type SignalEdgeData = {
  protocol: string;
  /** Name shown on the wire itself. */
  shortLabel: string;
  status: SecurityStatus;
  /** Drives the travelling packet dot. */
  active: boolean;
  details: DetailRow[];
};

export type HardwareNodeType = Node<HardwareNodeData, "hardwareNode">;
export type SignalEdgeType = Edge<SignalEdgeData, "signalEdge">;

/* ---------- Live hardware protocol ---------- */

export type FrameDirection = "TX" | "RX" | "SYS";
export type FrameSeverity = "info" | "warn" | "alert" | "secure";

export interface PacketFrame {
  /** ISO-8601 UTC, e.g. 2026-01-01T12:00:00.000Z */
  timestamp: string;
  direction: FrameDirection;
  /** Space-separated uppercase bytes, e.g. "50 49 4E" */
  hex: string;
  ascii: string;
  raw: string;
  severity: FrameSeverity;
}

export type BridgeServerMessage =
  | { type: "frame"; frame: PacketFrame }
  | { type: "status"; serialConnected: boolean; detail?: string };

export type BridgeClientMessage =
  | { type: "write"; data: string }
  | { type: "subscribe"; scenarioId: string };

export type LogEntry = PacketFrame & { id: number };

/* ---------- Lab state ---------- */

export type LabMode = "simulation" | "hardware";
export type WsStatus = "disconnected" | "connected";
export type PanelTab = "inspector" | "patch" | "brief";
export type ElementRef = { kind: "node" | "edge"; id: string };

export interface PatchFeedback {
  tone: "info" | "success" | "failure";
  message: string;
}
