/** The order of everything on the path, and what is open. Pure functions over saved progress. */
import { CATALOG, labsInUnit } from "@/lib/curriculum/catalog";
import { padStates } from "@/lib/curriculum/progression";
import { UNITS } from "@/lib/curriculum/units";
import { PROJECTS } from "@/lib/projects/catalog";
import type { LabSummary, UserProgress } from "@/lib/engine/types";

export type StepKind = "drill" | "lab" | "review" | "check" | "project";
export type StepState = "done" | "next" | "open" | "locked";

export interface PathStep {
  /** Also the lesson's address, `/lesson/<id>`, for every kind except labs and projects. */
  id: string;
  kind: StepKind;
  unitId: string;
  title: string;
  minutes: number;
  /** Labs whose questions it asks, or the lab itself. */
  slugs: string[];
  href: string;
}

/** Share of first-try answers a unit check needs. */
export const CHECK_PASS = 80;

const MINUTES: Record<LabSummary["difficulty"], number> = { intro: 10, core: 15, boss: 20 };

export const projectStepId = (slug: string) => `project-${slug}`;

function unitSteps(unitId: string, order: number): PathStep[] {
  const labs = labsInUnit(unitId);
  const lesson = (id: string, kind: StepKind, title: string, minutes: number, slugs: string[]): PathStep => ({
    id,
    kind,
    unitId,
    title,
    minutes,
    slugs,
    href: `/lesson/${id}`,
  });
  return [
    ...labs.flatMap((lab, index) => {
      const pair = labs.slice(index - 1, index + 1);
      return [
        lesson(`drill-${lab.slug}`, "drill", lab.title, 4, [lab.slug]),
        {
          id: `lab-${lab.slug}`,
          kind: "lab" as const,
          unitId,
          title: lab.title,
          minutes: MINUTES[lab.difficulty],
          slugs: [lab.slug],
          href: `/lab/${lab.slug}`,
        },
        // The last pair is covered by the unit check that follows it.
        ...(index % 2 === 1 && index < labs.length - 1
          ? [lesson(`review-${unitId}-${(index + 1) / 2}`, "review", pair.map((l) => l.shortTitle).join(" + "), 5, pair.map((l) => l.slug))]
          : []),
      ];
    }),
    lesson(`check-${unitId}`, "check", `Unit ${order} check`, 6, labs.map((lab) => lab.slug)),
    ...PROJECTS.filter((project) => project.afterUnit === unitId).map((project) => ({
      id: projectStepId(project.slug),
      kind: "project" as const,
      unitId,
      title: project.title,
      minutes: project.minutes,
      slugs: labs.map((lab) => lab.slug),
      href: `/project/${project.slug}`,
    })),
  ];
}

export const PATH: PathStep[] = UNITS.flatMap((unit) => unitSteps(unit.id, unit.order));

export const findStep = (id: string) => PATH.find((step) => step.id === id);

export const labDone = (progress: UserProgress, slug: string) => progress.labs[slug]?.status === "completed";

export function stepDone(progress: UserProgress, step: PathStep): boolean {
  if (step.kind === "lab") return labDone(progress, step.slugs[0]);
  const saved = progress.path.steps[step.id];
  return saved !== undefined && (step.kind !== "check" || saved.best >= CHECK_PASS);
}

export interface StepInfo {
  state: StepState;
  /** Why it is locked, or "". */
  reason: string;
  needsSignIn: boolean;
}

/**
 * A drill opens with its lab. A review, check or project opens once each of its labs has been drilled or
 * solved. "next" is the first open step, passing over warm-ups for labs already solved.
 */
export function stepStates(progress: UserProgress, signInRequired: boolean): Map<string, StepInfo> {
  const pads = padStates(progress, signInRequired);
  const result = new Map<string, StepInfo>();
  let nextTaken = false;

  for (const step of PATH) {
    if (stepDone(progress, step)) {
      result.set(step.id, { state: "done", reason: "", needsSignIn: false });
      continue;
    }
    const blocked = step.slugs.map((slug) => pads.get(slug)!).find((pad) => pad.state === "locked");
    if (blocked) {
      result.set(step.id, { state: "locked", reason: blocked.reason, needsSignIn: blocked.needsSignIn });
      continue;
    }
    const unmet =
      step.kind === "review" || step.kind === "check" || step.kind === "project"
        ? step.slugs.find((slug) => !labDone(progress, slug) && !progress.path.steps[`drill-${slug}`])
        : undefined;
    if (unmet) {
      const title = CATALOG.find((lab) => lab.slug === unmet)?.shortTitle;
      result.set(step.id, { state: "locked", reason: `Do the ${title} drill first`, needsSignIn: false });
      continue;
    }
    const skippable = step.kind === "drill" && labDone(progress, step.slugs[0]);
    result.set(step.id, { state: nextTaken || skippable ? "open" : "next", reason: "", needsSignIn: false });
    if (!skippable) nextTaken = true;
  }
  return result;
}

export function nextStep(progress: UserProgress, signInRequired: boolean): PathStep | undefined {
  const states = stepStates(progress, signInRequired);
  return PATH.find((step) => states.get(step.id)!.state === "next");
}
