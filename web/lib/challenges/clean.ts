/** Checks a challenge that came from a link or storage. Nothing in it is trusted. */
import { MAX_CODE_CHARS } from "@/lib/engine/verifier";
import { cleanParts } from "@/lib/workshop/board-data";
import { KINDS, LIMITS, type Challenge, type ChallengeKind, type Win } from "./types";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const list = (value: unknown, items: number, max: number) =>
  (Array.isArray(value) ? value : []).slice(0, items).flatMap((item) => (typeof item === "string" ? [item.slice(0, max)] : []));

function cleanWin(value: unknown): Win {
  if (isRecord(value)) {
    if (typeof value.says === "string") return { says: value.says.slice(0, LIMITS.says) };
    if (Number.isInteger(value.on) && Number(value.on) >= 2 && Number(value.on) <= 13) return { on: Number(value.on) };
  }
  return { on: 13 };
}

/** A well-formed challenge, or null. It may still be unfinished or unsolvable: see vet.ts. */
export function cleanChallenge(value: unknown): Challenge | null {
  if (!isRecord(value) || !Object.hasOwn(KINDS, String(value.kind))) return null;
  const kind = value.kind as ChallengeKind;
  const common = {
    title: text(value.title, LIMITS.title),
    about: text(value.about, LIMITS.about),
    level: (value.level === 2 || value.level === 3 ? value.level : 1) as Challenge["level"],
    author: text(value.author, LIMITS.author),
    hints: list(value.hints, LIMITS.hints, LIMITS.hint),
    explanation: text(value.explanation, LIMITS.explanation),
  };
  if (kind === "hardware") {
    return {
      ...common,
      kind,
      needs: list(value.needs, LIMITS.lines, LIMITS.line),
      steps: list(value.steps, LIMITS.lines, LIMITS.hint),
      question: text(value.question, LIMITS.hint),
      answer: text(value.answer, LIMITS.says),
    };
  }
  const board = { ...common, code: text(value.code, MAX_CODE_CHARS), parts: cleanParts(value.parts) };
  return kind === "break"
    ? { ...board, kind, hidden: value.hidden === true, win: cleanWin(value.win), solution: text(value.solution, LIMITS.script) }
    : { ...board, kind, tests: text(value.tests, LIMITS.script), solution: text(value.solution, MAX_CODE_CHARS) };
}

/** Forgiving comparison for typed answers. */
export const sameAnswer = (a: string, b: string) => {
  const plain = (value: string) => value.toLowerCase().replace(/[\s.,!]+/g, " ").trim();
  return plain(a) !== "" && plain(a) === plain(b);
};
