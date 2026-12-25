import { createFrame } from "@/lib/frames";
import type { FrameDirection, FrameSeverity, ScenarioApi } from "@/lib/types";

export type Line = [FrameDirection, string, FrameSeverity?];

const LINE_DELAY_MS = 350;

/**
 * Writes lines to the log one at a time, like a live capture. Returns the delay in ms
 * until the stream has finished, so a caller can schedule follow-up work after it.
 */
export function stream(api: ScenarioApi, lines: Line[]): number {
  lines.forEach(([direction, ascii, severity], index) => {
    api.schedule(
      () => api.appendLog(createFrame(direction, ascii, severity)),
      index * LINE_DELAY_MS,
    );
  });
  return lines.length * LINE_DELAY_MS;
}
