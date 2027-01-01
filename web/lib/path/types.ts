/** Short lessons around the labs: a primer, a few questions, and when to ask them again. */
import type { ProjectProgress } from "@/lib/projects/types";

interface QuestionBase {
  /** Never reuse or renumber: saved review dates are kept by this id. */
  id: string;
  q: string;
  /** Shown after answering, right or wrong. */
  why: string;
}

export interface ChoiceQuestion extends QuestionBase {
  kind: "choice";
  code?: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
}

/** Pick the one line that is the problem. */
export interface LineQuestion extends QuestionBase {
  kind: "line";
  code: string;
  /** Zero-based line of `code`. */
  answer: number;
}

export type Question = ChoiceQuestion | LineQuestion;

export interface Primer {
  /** What it is and why it is weak. */
  idea: string;
  /** An everyday comparison. */
  picture: string;
  /** The one rule to keep. */
  remember: string;
}

export interface Drill {
  primer: Primer;
  questions: Question[];
}

/** Drills of one unit, by lab slug. */
export type UnitDrills = Record<string, Drill>;

/* ---------- Saved progress ---------- */

export interface CardProgress {
  /** Leitner box: how many times in a row it was remembered when due. */
  box: number;
  /** Local day, YYYY-MM-DD, from which it is asked again. */
  due: string;
  missed: number;
}

export interface StepProgress {
  doneAt: string;
  /** Best share of first-try answers, 0 to 100. */
  best: number;
}

export interface PathProgress {
  steps: Record<string, StepProgress>;
  cards: Record<string, CardProgress>;
  /** Recent local days with any learning, oldest first. */
  activeDays: string[];
  /** Guided builds, by slug. */
  projects: Record<string, ProjectProgress>;
}
