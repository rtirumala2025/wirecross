import { SCENARIO_IDS, type ScenarioId, type StoredCode } from "@/lib/types";

const COMPLETED_KEY = "wirecross.completedScenarios";
const codeKey = (id: ScenarioId) => `wirecross:code:${id}`;

const isStoredCode = (value: unknown): value is StoredCode => {
  if (typeof value !== "object" || value === null) return false;
  const { draft, deployed } = value as Record<string, unknown>;
  return (draft === null || typeof draft === "string") && (deployed === null || typeof deployed === "string");
};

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

/** Call from effects or event handlers only, never during render. */
export function readStoredCode(): Partial<Record<ScenarioId, StoredCode>> {
  if (typeof window === "undefined") return {};
  const result: Partial<Record<ScenarioId, StoredCode>> = {};
  for (const id of SCENARIO_IDS) {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(codeKey(id)) ?? "null");
      if (isStoredCode(parsed)) result[id] = parsed;
    } catch {
      // Storage blocked or value corrupt: this scenario starts from its starter code.
    }
  }
  return result;
}

/** Removes the entry when there is nothing to keep, so reset leaves no trace. */
export function writeStoredCode(id: ScenarioId, code: StoredCode): void {
  if (typeof window === "undefined") return;
  try {
    if (code.draft === null && code.deployed === null) {
      window.localStorage.removeItem(codeKey(id));
    } else {
      window.localStorage.setItem(codeKey(id), JSON.stringify(code));
    }
  } catch {
    // Storage full or blocked: code lasts for this session only.
  }
}
