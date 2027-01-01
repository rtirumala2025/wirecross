/** A guided build: one sketch that grows through stages, each proven by running it. */
import type { Line } from "@/lib/engine/types";

export interface CheckResult {
  label: string;
  passed: boolean;
  /** What happened instead. Empty when it passed. */
  detail: string;
}

export interface AttackResult {
  lines: Line[];
  /** The attacker got in. */
  broken: boolean;
}

export interface StageAttack {
  label: string;
  /** Runs against the learner's own sketch. */
  run: (source: string) => AttackResult;
}

export interface Stage {
  id: string;
  title: string;
  /** Plain paragraphs: what to do and why. */
  brief: string[];
  /** What the finished stage must do. */
  goals: string[];
  /** Revealed one at a time. They teach the idea and the tools, not the finished code. */
  hints: string[];
  attack?: StageAttack;
  check: (source: string) => CheckResult[];
  /** Shown once it passes. */
  done: string;
}

export interface ProjectSummary {
  slug: string;
  title: string;
  /** The unit it follows on the path. */
  afterUnit: string;
  minutes: number;
  summary: string;
  skills: string[];
}

export interface Project extends ProjectSummary {
  file: string;
  starter: string;
  /** Named parts on the board, by pin. */
  parts: { pin: number; label: string; on: string; off: string }[];
  /** Lines worth trying in the serial monitor. */
  tryLines: string[];
  stages: Stage[];
  /** Parts list for anyone who wants to build it. Never required. */
  hardware: string[];
}

export interface ProjectProgress {
  code: string | null;
  /** How many stages have passed. */
  stage: number;
}
