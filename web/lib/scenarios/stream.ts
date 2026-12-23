import { createFrame } from "@/lib/frames";
import type { FrameDirection, FrameSeverity, ScenarioApi } from "@/lib/types";

export type Line = [FrameDirection, string, FrameSeverity?];

const LINE_DELAY_MS = 350;

/** Writes lines to the log one at a time, like a live capture. */
export function stream(api: ScenarioApi, lines: Line[]) {
  lines.forEach(([direction, ascii, severity], index) => {
    api.schedule(
      () => api.appendLog(createFrame(direction, ascii, severity)),
      index * LINE_DELAY_MS,
    );
  });
}
