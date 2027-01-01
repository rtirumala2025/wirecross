/** Work that runs a sketch for minutes of simulated time. Kept off the page's own thread. */
import { problemWith } from "./bench";
import { loadProject } from "./catalog";
import type { AttackResult, CheckResult } from "./types";

export type Job = { kind: "check" | "attack"; slug: string; stage: number; source: string };

export type JobResult =
  | { kind: "problem"; problem: { message: string; line: number } }
  | { kind: "check"; checks: CheckResult[] }
  | { kind: "attack"; attack: AttackResult };

export async function runJob(job: Job): Promise<JobResult> {
  const problem = problemWith(job.source);
  if (problem) return { kind: "problem", problem };
  const stage = (await loadProject(job.slug)).stages[job.stage];
  if (job.kind === "check") return { kind: "check", checks: stage.check(job.source) };
  return { kind: "attack", attack: stage.attack!.run(job.source) };
}
