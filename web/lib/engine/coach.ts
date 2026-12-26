/** The three-tier Socratic coach and feedback on flag attempts. */
import { answerHash } from "./answer-hash";
import type { CoachTier, LabSpec, LabSummary } from "./types";

export const COACH_TIERS = [
  { tier: 1, title: "Mental model", summary: "The idea behind the bug", penalty: 0 },
  { tier: 2, title: "Observation nudge", summary: "Where to look", penalty: 0.1 },
  { tier: 3, title: "Structural pattern", summary: "The shape of a defense", penalty: 0.25 },
] as const;

/** Only the deepest tier used counts; tiers do not stack. */
export function xpFor(reward: number, tier: CoachTier): number {
  const penalty = tier === 0 ? 0 : COACH_TIERS[tier - 1].penalty;
  return Math.round(reward * (1 - penalty));
}

export type AnswerStatus = "empty" | "malformed" | "other-lab" | "incorrect" | "correct";

export interface AnswerResult {
  status: AnswerStatus;
  message: string;
}

const FORMATS = {
  flag: { pattern: /^FLAG\{[^{}\s]+\}$/, shape: "FLAG{...}", placeholder: "FLAG{...}" },
  pin: { pattern: /^\d{4}$/, shape: "exactly four digits", placeholder: "4 digits" },
};

export const answerPlaceholder = (lab: LabSpec) => FORMATS[lab.challenge.format].placeholder;

export function checkAnswer(lab: LabSpec, input: string, catalog: LabSummary[]): AnswerResult {
  const value = input.trim();
  const { format, answer, success } = lab.challenge;
  if (value === "") return { status: "empty", message: "Nothing entered yet. Capture it from the log first." };
  if (value === answer) return { status: "correct", message: success };

  const hash = answerHash(value);
  const owner = catalog.find((other) => other.slug !== lab.slug && other.answerHash === hash);
  if (owner) {
    return { status: "other-lab", message: `That one belongs to a different lab (${owner.title}).` };
  }
  if (!FORMATS[format].pattern.test(value)) {
    return { status: "malformed", message: `Wrong shape. This lab expects ${FORMATS[format].shape}.` };
  }
  return { status: "incorrect", message: "Right shape, wrong value. Copy it exactly from what the device leaks." };
}
