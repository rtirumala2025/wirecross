import type { Edge, EdgeChangeset, Node, NodeChangeset } from "@xyflow/react";

/* ---------- Scenarios and topology ---------- */

export const SCENARIO_IDS = ["uart-snooping", "ssh-credentials", "lock-replay"] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

export type SecurityStatus = "vulnerable" | "hardened" | "inspecting";
export type DeviceKind = "arduino" | "raspberry-pi" | "router";

export interface DetailRow {
  label: string;
  value: string;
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
  | { type: "subscribe"; scenarioId: ScenarioId };

export type LogEntry = PacketFrame & { id: number };

/* ---------- Scenario definition ---------- */

export interface MissionBrief {
  systemContext: string;
  attackObjective: string;
  defenseObjective: string;
  hints: string[];
  /** The first thing to inspect. */
  start: { nodeId: string; label: string };
}

export interface PatchFeedback {
  tone: "info" | "success" | "failure";
  message: string;
}

export interface PatchResult {
  passed: boolean;
  message: string;
}

/** The capabilities a scenario module is given to drive the lab. */
export interface ScenarioApi {
  appendLog: (frame: PacketFrame) => void;
  setNodeStatus: (nodeId: string, status: SecurityStatus) => void;
  setEdgeStatus: (edgeId: string, status: SecurityStatus) => void;
  setEdgeTraffic: (edgeId: string, active: boolean) => void;
}

export interface ScenarioAction {
  id: string;
  label: string;
  /** Omitted until the scenario logic exists; the button renders disabled. */
  run?: (api: ScenarioApi) => void;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  index: string;
  title: string;
  shortTitle: string;
  nodes: HardwareNodeType[];
  edges: SignalEdgeType[];
  targetFile: string;
  defaultPatchCode: string;
  brief: MissionBrief;
  actions: ScenarioAction[];
  initialLogs: PacketFrame[];
  /** Omitted until the scenario logic exists; deploying never reports success. */
  verifyPatch?: (code: string) => PatchResult;
}

/* ---------- Lab state ---------- */

export type LabMode = "simulation" | "hardware";
export type WsStatus = "disconnected" | "connected";
export type PanelTab = "inspector" | "patch" | "brief";
export type ElementRef = { kind: "node" | "edge"; id: string };

export interface LabState {
  activeScenarioId: ScenarioId;
  /** Bumped on every scenario load or reset so the canvas remounts and refits. */
  revision: number;
  mode: LabMode;
  wsUrl: string;
  wsStatus: WsStatus;
  selectedElement: ElementRef | null;
  activeTab: PanelTab;
  nodes: HardwareNodeType[];
  edges: SignalEdgeType[];
  snifferLogs: LogEntry[];
  nextLogId: number;
  patchCode: string;
  /** Code left behind in scenarios that are not active. Lasts until reload. */
  patchDrafts: Partial<Record<ScenarioId, string>>;
  patchFeedback: PatchFeedback | null;
  completedScenarios: ScenarioId[];
  storageHydrated: boolean;
}

export type LabAction =
  | { type: "LOAD_SCENARIO"; id: ScenarioId }
  | { type: "SET_MODE"; mode: LabMode }
  | { type: "SET_WS_URL"; url: string }
  | { type: "SET_WS_STATUS"; status: WsStatus }
  | { type: "SELECT"; element: ElementRef | null }
  | { type: "DESELECT"; element: ElementRef }
  | { type: "SET_TAB"; tab: PanelTab }
  | { type: "NODES_CHANGE"; changes: NodeChangeset<HardwareNodeType> }
  | { type: "EDGES_CHANGE"; changes: EdgeChangeset<SignalEdgeType> }
  | { type: "SET_NODE_STATUS"; id: string; status: SecurityStatus }
  | { type: "SET_EDGE_STATUS"; id: string; status: SecurityStatus }
  | { type: "SET_EDGE_TRAFFIC"; id: string; active: boolean }
  | { type: "APPEND_LOG"; frame: PacketFrame }
  | { type: "CLEAR_LOGS" }
  | { type: "SET_PATCH_CODE"; code: string }
  | { type: "RESET_PATCH_CODE" }
  | { type: "SET_PATCH_FEEDBACK"; feedback: PatchFeedback | null }
  | { type: "COMPLETE_SCENARIO"; id: ScenarioId }
  | { type: "HYDRATE_COMPLETED"; ids: ScenarioId[] };
