/** Chooses what a lesson asks. */
import { dueCards, mix, practiceCards, shuffleOptions } from "./session";
import { loadDrill, loadQuestions, slugOf } from "./load-drills";
import { findStep } from "./steps";
import type { PathProgress, Primer, Question } from "./types";

export interface Lesson {
  primer: Primer | null;
  questions: Question[];
}

const PRACTICE_SIZE = 10;
/** Older questions added to the end of a drill. */
const RECALL = 2;
const SIZE = { review: 7, check: 10 };

export async function buildLesson(id: string, path: PathProgress, today: string, random: () => number): Promise<Lesson> {
  const ready = (questions: Question[]) => questions.map((question) => shuffleOptions(question, random));
  const step = findStep(id);
  if (!step || step.kind === "lab" || step.kind === "project") {
    return { primer: null, questions: ready(await loadQuestions(practiceCards(path, today, PRACTICE_SIZE))) };
  }
  const drills = (await Promise.all(step.slugs.map(loadDrill))).flatMap((drill) => drill ?? []);
  if (step.kind === "drill") {
    const due = dueCards(path, today).filter((card) => slugOf(card) !== step.slugs[0]);
    const recalled = await loadQuestions(due.slice(0, RECALL));
    return { primer: drills[0]?.primer ?? null, questions: ready([...(drills[0]?.questions ?? []), ...recalled]) };
  }
  return { primer: null, questions: ready(mix(drills.map((drill) => drill.questions), SIZE[step.kind], random)) };
}
