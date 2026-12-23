import { SCENARIO_IDS, type ScenarioId } from "@/lib/types";

const COMPLETED_KEY = "pinbreach.completedScenarios";

const isScenarioId = (value: unknown): value is ScenarioId =>
  (SCENARIO_IDS as readonly unknown[]).includes(value);

/** Call from effects or event handlers only, never during render. */
export function readCompletedScenarios(): ScenarioId[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(COMPLETED_KEY) ?? "[]");
    return Array.isArray(parsed) ? [...new Set(parsed.filter(isScenarioId))] : [];
  } catch {
    // Storage blocked or value corrupt: start with no progress.
    return [];
  }
}

export function writeCompletedScenarios(ids: ScenarioId[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMPLETED_KEY, JSON.stringify(ids));
  } catch {
    // Storage full or blocked: progress lasts for this session only.
  }
}
