/** Work that runs a sketch for minutes of simulated time. Kept off the page's own thread. */
import { runTests } from "@/lib/challenges/script";
import type { Challenge } from "@/lib/challenges/types";
import { vet } from "@/lib/challenges/vet";
import { problemWith } from "./bench";
import { loadProject } from "./catalog";
import type { AttackResult, CheckResult } from "./types";

/** One stage of a guided build. */
export type StageJob = { kind: "check" | "attack"; slug: string; stage: number; source: string };
export type Job = StageJob | { kind: "tests"; source: string; script: string } | { kind: "vet"; challenge: Challenge };

export type JobResult =
  | { kind: "problem"; problem: { message: string; line: number } }
  | { kind: "check"; checks: CheckResult[] }
  | { kind: "attack"; attack: AttackResult };

export async function runJob(job: Job): Promise<JobResult> {
  if (job.kind === "vet") return { kind: "check", checks: vet(job.challenge) };
  const problem = problemWith(job.source);
  if (problem) return { kind: "problem", problem };
  if (job.kind === "tests") return { kind: "check", checks: runTests(job.source, job.script) };
  const stage = (await loadProject(job.slug)).stages[job.stage];
  if (job.kind === "check") return { kind: "check", checks: stage.check(job.source) };
  return { kind: "attack", attack: stage.attack!.run(job.source) };
}
