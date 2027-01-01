/** A puzzle made by anyone. Plain data, so it fits in a link and can be reviewed by reading it. */
import type { Part } from "@/lib/sim/parts";

export type ChallengeKind = "break" | "fix" | "hardware";

/** How a "break" board is beaten. */
export type Win = { on: number } | { says: string };

interface Common {
  title: string;
  /** The story and the goal. Blank lines separate paragraphs. */
  about: string;
  level: 1 | 2 | 3;
  /** A nickname, or empty. */
  author: string;
  /** Revealed one at a time. */
  hints: string[];
  /** Shown once it is solved. */
  explanation: string;
}

interface OnBoard extends Common {
  code: string;
  parts: Part[];
}

/** Get past a running board. */
export interface BreakChallenge extends OnBoard {
  kind: "break";
  /** The learner cannot read the sketch. */
  hidden: boolean;
  win: Win;
  /** Test script that wins, to prove it can be done. */
  solution: string;
}

/** Repair a sketch until its tests pass. */
export interface FixChallenge extends OnBoard {
  kind: "fix";
  /** Test script. See script.ts. */
  tests: string;
  /** A sketch that passes, to prove it can be done. */
  solution: string;
}

/** Done on a real bench; the answer shows it worked. */
export interface HardwareChallenge extends Common {
  kind: "hardware";
  needs: string[];
  steps: string[];
  question: string;
  answer: string;
}

export type Challenge = BreakChallenge | FixChallenge | HardwareChallenge;

export const KINDS: Record<ChallengeKind, { label: string; about: string }> = {
  break: { label: "Break in", about: "A running board to get past" },
  fix: { label: "Fix it", about: "A faulty sketch to repair" },
  hardware: { label: "Real hardware", about: "A task for a real bench" },
};

export const LEVELS = { 1: "Easy", 2: "Medium", 3: "Hard" } as const;

export const LIMITS = { title: 60, author: 24, about: 1200, hint: 300, hints: 3, explanation: 1200, script: 4000, line: 160, lines: 12, says: 80 } as const;
