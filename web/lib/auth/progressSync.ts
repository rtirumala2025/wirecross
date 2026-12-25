"use client";

import { useCallback } from "react";
import { useAuth } from "@/lib/auth/useAuth";
import { SCENARIO_IDS, type ScenarioId } from "@/lib/types";

export type ScenarioStatus = "not_started" | "in_progress" | "completed";

export interface ScenarioProgressPatch {
  status: ScenarioStatus;
  /** ISO-8601 with a timezone, or null to clear. */
  flagCapturedAt?: string | null;
  patchCode?: string | null;
}

export interface RemoteScenarioProgress {
  scenarioId: ScenarioId;
  status: ScenarioStatus;
  flagCapturedAt: string | null;
  patchCode: string | null;
  updatedAt: string;
}

const STATUSES: readonly string[] = ["not_started", "in_progress", "completed"];

/** Null until NEXT_PUBLIC_AWS_API_URL is set. */
function apiBase(): string | null {
  const value = process.env.NEXT_PUBLIC_AWS_API_URL?.trim();
  return value ? value.replace(/\/+$/, "") : null;
}

const authHeaders = (idToken: string) => ({ authorization: `Bearer ${idToken}` });

function readProgressRow(value: unknown): RemoteScenarioProgress | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.scenarioId !== "string" || !(SCENARIO_IDS as readonly string[]).includes(row.scenarioId)) {
    return null;
  }
  if (typeof row.status !== "string" || !STATUSES.includes(row.status)) return null;
  if (typeof row.updatedAt !== "string") return null;
  return {
    scenarioId: row.scenarioId as ScenarioId,
    status: row.status as ScenarioStatus,
    flagCapturedAt: typeof row.flagCapturedAt === "string" ? row.flagCapturedAt : null,
    patchCode: typeof row.patchCode === "string" ? row.patchCode : null,
    updatedAt: row.updatedAt,
  };
}

export async function fetchRemoteProgress(idToken: string): Promise<RemoteScenarioProgress[]> {
  const base = apiBase();
  if (!base) throw new Error("Progress sync is not configured.");
  const response = await fetch(`${base}/progress`, { headers: authHeaders(idToken) });
  if (!response.ok) throw new Error(`Progress request failed (${response.status}).`);
  const body: unknown = await response.json();
  const list = typeof body === "object" && body !== null ? (body as Record<string, unknown>).progress : null;
  if (!Array.isArray(list)) throw new Error("Unexpected progress response.");
  return list.flatMap((item) => {
    const row = readProgressRow(item);
    return row ? [row] : [];
  });
}

export async function saveScenarioProgress(
  idToken: string,
  scenarioId: ScenarioId,
  patch: ScenarioProgressPatch,
): Promise<void> {
  const base = apiBase();
  if (!base) throw new Error("Progress sync is not configured.");
  const response = await fetch(`${base}/progress/${encodeURIComponent(scenarioId)}`, {
    method: "PUT",
    headers: { ...authHeaders(idToken), "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error(`Progress save failed (${response.status}).`);
}

/**
 * Sync hook for signed-in users. Not wired into LabContext yet: guest progress stays
 * in localStorage, and every call here is a no-op while signed out or unconfigured.
 */
export function useProgressSync() {
  const { state } = useAuth();
  const idToken = state.status === "signed-in" ? state.session.idToken : null;
  const enabled = idToken !== null && apiBase() !== null;

  const pull = useCallback(
    () => (idToken && enabled ? fetchRemoteProgress(idToken) : Promise.resolve<RemoteScenarioProgress[]>([])),
    [idToken, enabled],
  );

  const push = useCallback(
    (scenarioId: ScenarioId, patch: ScenarioProgressPatch) =>
      idToken && enabled ? saveScenarioProgress(idToken, scenarioId, patch) : Promise.resolve(),
    [idToken, enabled],
  );

  return { enabled, pull, push };
}
