/** Turns a LabSpec into a live topology and runs its actions as timed log output. */
import { createFrame } from "@/lib/frames";
import type { HardwareNodeType, PacketFrame, SecurityStatus, SignalEdgeType } from "@/lib/types";
import type { LabActionSpec, LabEdgeSpec, LabSpec, Line } from "./types";

const LINE_DELAY_MS = 350;

export function buildNodes(lab: LabSpec, patched: boolean): HardwareNodeType[] {
  return lab.nodes.map(({ id, x, y, status, ...data }) => ({
    id,
    type: "hardwareNode",
    position: { x, y },
    data: {
      ...data,
      status: patched && lab.hardening.nodeIds.includes(id) ? "hardened" : (status ?? "inspecting"),
    },
  }));
}

/** Stacked devices wire bottom to top; side by side devices wire right to left. */
function handles(lab: LabSpec, edge: LabEdgeSpec) {
  const from = lab.nodes.find((n) => n.id === edge.from);
  const to = lab.nodes.find((n) => n.id === edge.to);
  if (from && to && Math.abs(to.x - from.x) < 150) return { sourceHandle: "bottom", targetHandle: "top" };
  return { sourceHandle: "out", targetHandle: "in" };
}

export function buildEdges(lab: LabSpec, patched: boolean): SignalEdgeType[] {
  return lab.edges.map((edge) => {
    const hardened = patched && lab.hardening.edgeIds.includes(edge.id);
    const status: SecurityStatus = hardened ? "hardened" : (edge.status ?? "inspecting");
    return {
      id: edge.id,
      type: "signalEdge",
      source: edge.from,
      target: edge.to,
      ...handles(lab, edge),
      data: {
        protocol: edge.protocol,
        shortLabel: edge.label,
        status,
        active: !hardened && (edge.active ?? false),
        details: edge.details ?? [{ label: "Protocol", value: edge.protocol, patched: edge.patchedProtocol }],
      },
    };
  });
}

export interface SimulatorApi {
  /** Use instead of setTimeout; cancelled on reset, deploy or the next action. */
  schedule: (task: () => void, delayMs: number) => void;
  appendLog: (frame: PacketFrame) => void;
  setEdgeTraffic: (edgeId: string, active: boolean) => void;
  capture: (key: string, value: string) => void;
}

export interface RunContext {
  patched: boolean;
  captures: Record<string, string>;
}

export function actionLines(action: LabActionSpec, { patched, captures }: RunContext): Line[] {
  if (action.needs && !(action.needs.key in captures)) {
    return [["SYS", action.needs.message, "warn"]];
  }
  return (patched ? action.patchedLines : action.lines).map(([direction, text, severity]) => [
    direction,
    text.replace(/\{(\w+)\}/g, (whole, key: string) => captures[key] ?? whole),
    severity,
  ]);
}

export function runAction(lab: LabSpec, action: LabActionSpec, context: RunContext, api: SimulatorApi): void {
  const blocked = action.needs !== undefined && !(action.needs.key in context.captures);
  const lines = actionLines(action, context);
  // Serial labs print text as sent; other buses are decoded, so a dump of the text would mislead.
  const serialText = lab.tags.includes("UART");
  lines.forEach(([direction, ascii, severity], index) => {
    api.schedule(() => api.appendLog(createFrame(direction, ascii, severity, serialText)), index * LINE_DELAY_MS);
  });
  if (blocked) return;

  if (action.capture) {
    api.capture(action.capture.key, context.patched ? action.capture.patchedValue : action.capture.value);
  }
  for (const id of action.traffic ?? []) {
    // A hardened wire stays quiet.
    if (context.patched && lab.hardening.edgeIds.includes(id)) continue;
    api.setEdgeTraffic(id, true);
    api.schedule(
      () => api.setEdgeTraffic(id, lab.edges.find((e) => e.id === id)?.active ?? false),
      lines.length * LINE_DELAY_MS,
    );
  }
}
