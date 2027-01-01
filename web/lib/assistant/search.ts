/** Finds answers by matching words. Runs in the browser and costs nothing per question. */
import { CARDS } from "./reference";

export interface Answer {
  id: string;
  title: string;
  body: string;
  code?: string;
  href?: string;
}

interface Entry {
  answer: Answer;
  /** Stemmed word to how much it says about this entry. */
  words: Map<string, number>;
}

const SKIP = new Set("a an and are as at be but by can do does for from get got has have how i if in is it its me my not of on or so that the their them then there this to too up use was what when where which who why will with work working works would you your please help need want make".split(" "));

const stem = (word: string) => (word.length > 4 ? word.replace(/(ings?|ed|es|s)$/, "") : word);

export const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[a-z0-9_]+/g) ?? []).filter((word) => word.length > 1 && !SKIP.has(word)).map(stem);

function entry(answer: Answer, fields: [text: string, weight: number][]): Entry {
  const words = new Map<string, number>();
  for (const [text, weight] of fields) for (const word of wordsOf(text)) words.set(word, Math.max(words.get(word) ?? 0, weight));
  return { answer, words };
}

const CARD_ENTRIES = CARDS.map(({ id, title, ask, body, code }) => entry({ id, title, body, code }, [[title, 5], [ask, 4], [body, 1]]));

let everything: Promise<Entry[]> | undefined;

/** Course chapters and their terms, loaded with the first question. */
const loadAll = () =>
  (everything ??= import("./chapters").then(({ chapterAnswers }) => chapterAnswers()).then((chapters) => [
    ...CARD_ENTRIES,
    ...chapters.map(({ about, ...answer }) => entry(answer, [[answer.title, 4], [about, 2], [answer.body, 1]])),
  ]));

const MAX_ANSWERS = 4;

function rank(entries: Entry[], question: string): Answer[] {
  const asked = [...new Set(wordsOf(question))];
  if (asked.length === 0) return [];
  // A word found everywhere says little about any one entry.
  const rarity = new Map(asked.map((word) => [word, Math.log(1 + entries.length / (1 + entries.filter(({ words }) => words.has(word)).length))]));
  const scored = entries
    .map(({ answer, words }) => ({ answer, score: asked.reduce((sum, word) => sum + (words.get(word) ?? 0) * rarity.get(word)!, 0) }))
    .filter(({ score }) => score > 4)
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  return scored.filter(({ score }) => score >= best * 0.45).slice(0, MAX_ANSWERS).map(({ answer }) => answer);
}

export async function ask(question: string): Promise<Answer[]> {
  return rank(await loadAll(), question);
}
