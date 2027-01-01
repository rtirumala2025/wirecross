/** What someone has done so far, worked out from their saved progress. */
import type { UserProgress } from "@/lib/engine/types";
import { PATH, stepDone } from "@/lib/path/steps";
import { addDays } from "@/lib/path/session";

/** The longest run of days, forgiving one missed day the same way the streak does. */
export function longestRun(days: string[]): number {
  let best = 0;
  let run = 0;
  let last = "";
  for (const day of [...new Set(days)].sort()) {
    run = last && day <= addDays(last, 2) ? run + 1 : 1;
    last = day;
    best = Math.max(best, run);
  }
  return best;
}

/** What a good sitting looks like. */
export const SESSION_MINUTES = 20;

/** Rough minutes of path steps finished on `day`, going by each step's estimate. `dayOf` turns a saved time into a local day. */
export function minutesOn(progress: UserProgress, day: string, dayOf: (iso: string) => string): number {
  return PATH.reduce((total, step) => {
    const at = step.kind === "lab" ? progress.labs[step.slugs[0]]?.completedAt : progress.path.steps[step.id]?.doneAt;
    return at && dayOf(at) === day ? total + step.minutes : total;
  }, 0);
}

export function record(progress: UserProgress) {
  const done = PATH.filter((step) => stepDone(progress, step));
  const count = (kind: string) => done.filter((step) => step.kind === kind).length;
  const cards = Object.keys(progress.path.cards);
  return [
    { label: "Days learned", value: progress.path.activeDays.length },
    { label: "Longest streak", value: Math.max(longestRun(progress.path.activeDays), progress.streakDays) },
    { label: "Labs solved", value: count("lab") },
    { label: "Units finished", value: count("check") },
    { label: "Projects built", value: count("project") },
    { label: "Questions seen", value: cards.length },
  ];
}
