/**
 * The glossary of a course as a set of cards. A word practiced once is scheduled like any question,
 * so it comes back in the daily review as "which word fits".
 */
import { findCourse, loadChapter } from "@/lib/courses/catalog";
import type { Question } from "./types";

export interface Word {
  id: string;
  term: string;
  meaning: string;
}

const PREFIX = "word:";

export const wordsStepId = (set: string) => `words-${set}`;

/** The course of a word card, from the part of its id before the last dot. */
export const setOf = (group: string) => (group.startsWith(PREFIX) ? group.slice(PREFIX.length) : null);

export const wordId = (set: string, term: string) => `${PREFIX}${set}.${term.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export async function loadWords(set: string): Promise<Word[]> {
  const course = findCourse(set);
  if (!course) return [];
  const chapters = await Promise.all(course.chapters.map(({ slug }) => loadChapter(set, slug)));
  const words = new Map<string, Word>();
  for (const block of chapters.flatMap((chapter) => chapter?.blocks ?? [])) {
    if (block.k !== "terms") continue;
    for (const { term, meaning } of block.terms) {
      const id = wordId(set, term);
      if (!words.has(id)) words.set(id, { id, term, meaning });
    }
  }
  return [...words.values()];
}

/** Words that mean nearly the same, or contain each other. They never stand side by side as choices. */
const ALIKE = [
  ["Message authentication code", "Keyed MAC", "HMAC", "Authentication tag", "Tag", "Digital signature", "Signature", "Token"],
  ["Challenge-response", "Seed", "Four-way handshake"],
  ["Test point", "Test pad", "Serial header"],
  ["JTAG", "Debug module", "Flash readback"],
  ["Baud rate", "Bit period"],
  ["ROM", "Runtime", "Autoboot"],
  ["Debug output", "Telemetry", "Service console", "UART"],
  ["Public key", "Private key", "Credential", "Encryption key", "Certificate", "Client certificate"],
  ["Session cookie", "Session token", "Authentication", "Authorization", "Token", "Zero trust"],
  ["Topic", "Topic tree", "Wildcard", "Broker"],
  ["Shell", "SSH", "Daemon"],
  ["Allowlist", "Access control list", "Range check", "Bounds check"],
  ["Packet", "Header", "Packet capture"],
  ["RAM", "Stack", "SRAM"],
  ["XOR", "Keystream", "Ciphertext"],
  ["Counter window", "Resync"],
  ["Early exit", "Constant-time", "Side channel", "Jitter"],
  ["Watchdog timer", "Timeout", "Lockout"],
  ["Hash", "Signature"],
  ["Root of trust", "Bootloader"],
  ["Deauthentication frame", "Protected management frames"],
  ["GATT", "Characteristic"],
  ["Digital pin", "Analog input", "Floating pin", "RX", "TX"],
  ["Flash", "EEPROM", "SRAM"],
  ["Encoding", "ASCII", "Hexadecimal"],
  ["Threat model", "Attack surface"],
];

export const alike = (a: string, b: string) => a === b || ALIKE.some((group) => group.includes(a) && group.includes(b));

/** Takes words in order, skipping any that could be mistaken for one already taken. */
export function pickDistinct(words: Word[], size: number, taken: Word[] = []): Word[] {
  const picked: Word[] = [];
  for (const word of words) {
    if (picked.length === size) break;
    if (![...taken, ...picked].some(({ term }) => alike(term, word.term))) picked.push(word);
  }
  return picked;
}

/** The card as a question. Its wrong options are the words that follow it, so it is the same every time. */
export function wordQuestion(word: Word, set: Word[]): Question {
  const at = set.findIndex(({ id }) => id === word.id);
  const others = pickDistinct([...set.slice(at + 1), ...set.slice(0, at)], 3, [word]);
  return {
    id: word.id,
    kind: "choice",
    q: `Which word is this? ${word.meaning}`,
    options: [word, ...others].map(({ term }) => term),
    answer: 0,
    why: `${word.term}: ${word.meaning}`,
  };
}
