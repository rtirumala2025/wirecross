/** Builds a lesson's questions and decides when each comes back. Pure: callers pass the day and the dice. */
import type { CardProgress, PathProgress, Question } from "./types";

/** Days until a card returns, by box. */
const GAPS = [1, 3, 7, 16, 35, 90];

export const emptyPath = (): PathProgress => ({ steps: {}, cards: {}, activeDays: [], projects: {} });

/** A YYYY-MM-DD day shifted by whole days. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** After a first try. Remembering a card before it is due does not push it further away. */
export function gradeCard(card: CardProgress | undefined, correct: boolean, today: string): CardProgress {
  const missed = card?.missed ?? 0;
  if (!correct) return { box: 0, due: addDays(today, GAPS[0]), missed: missed + 1 };
  if (card && card.due > today) return card;
  const box = Math.min(GAPS.length - 1, (card?.box ?? 0) + 1);
  return { box, due: addDays(today, GAPS[box]), missed };
}

/** Cards to ask again today, longest overdue first. */
export function dueCards(path: PathProgress, today: string): string[] {
  return Object.entries(path.cards)
    .filter(([, card]) => card.due <= today)
    .sort(([a, x], [b, y]) => x.due.localeCompare(y.due) || x.box - y.box || a.localeCompare(b))
    .map(([id]) => id);
}

/** When the next cards come due after today, and how many. */
export function nextDue(path: PathProgress, today: string): { inDays: number; count: number } | null {
  const later = Object.values(path.cards).filter((card) => card.due > today);
  if (later.length === 0) return null;
  const day = later.reduce((soonest, card) => (card.due < soonest ? card.due : soonest), later[0].due);
  const inDays = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  return { inDays, count: later.filter((card) => card.due === day).length };
}

/** Cards for a practice session: everything due, then the shakiest of the rest. */
export function practiceCards(path: PathProgress, today: string, size: number): string[] {
  const due = dueCards(path, today);
  const rest = Object.entries(path.cards)
    .filter(([, card]) => card.due > today)
    .sort(([a, x], [b, y]) => x.box - y.box || y.missed - x.missed || x.due.localeCompare(y.due) || a.localeCompare(b))
    .map(([id]) => id);
  return [...due, ...rest].slice(0, size);
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** The same question with its options in a new order, so a position is never what gets remembered. */
export function shuffleOptions(question: Question, random: () => number): Question {
  if (question.kind === "line") return question;
  const order = shuffle(question.options.map((_, index) => index), random);
  return { ...question, options: order.map((index) => question.options[index]), answer: order.indexOf(question.answer) };
}

/** Takes `size` questions, spread evenly over the groups. */
export function mix(groups: Question[][], size: number, random: () => number): Question[] {
  const piles = groups.map((group) => shuffle(group, random));
  const picked: Question[] = [];
  for (let row = 0; picked.length < size && piles.some((pile) => pile.length > row); row++) {
    picked.push(...shuffle(piles.flatMap((pile) => pile[row] ?? []), random));
  }
  return shuffle(picked.slice(0, size), random);
}
