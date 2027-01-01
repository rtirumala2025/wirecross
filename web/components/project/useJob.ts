"use client";

import { useState } from "react";
import type { JobResult, StageJob } from "@/lib/projects/jobs";
import { runJobInWorker } from "@/lib/projects/run-job";

export type Outcome = (JobResult | { kind: "failed"; message: string }) & { stage: number; source: string };

/** Runs checks and attacks one at a time and remembers the last result. */
export function useJob() {
  const [busy, setBusy] = useState<StageJob["kind"] | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function start(job: StageJob): Promise<JobResult | null> {
    if (busy) return null;
    setBusy(job.kind);
    setOutcome(null);
    const { stage, source } = job;
    try {
      const result = await runJobInWorker(job);
      setOutcome({ ...result, stage, source });
      return result;
    } catch (error) {
      setOutcome({ kind: "failed", message: error instanceof Error ? error.message : String(error), stage, source });
      return null;
    } finally {
      setBusy(null);
    }
  }

  return { busy, outcome, start, clear: () => setOutcome(null) };
}
