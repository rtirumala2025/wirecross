import type { Part } from "@/lib/sim/parts";

/** One piece of a chapter. Text may use `backticks` for code. */
export type Block =
  | { k: "p"; text: string }
  | { k: "h"; text: string }
  | { k: "list"; items: string[] }
  | { k: "code"; caption: string; code: string; file?: string }
  | { k: "table"; head: string[]; rows: string[][] }
  | { k: "remember"; text: string }
  | { k: "myth"; claim: string; truth: string }
  | { k: "terms"; terms: { term: string; meaning: string }[] }
  /** A sketch the reader can change and run on the page. */
  | { k: "sketch"; task: string; code: string; parts?: Part[]; tryLines?: string[] }
  | { k: "ask"; q: string; options: string[]; answer: number; why: string };

export interface Chapter {
  slug: string;
  title: string;
  minutes: number;
  blocks: Block[];
  /** The lab this chapter prepares for. */
  lab?: string;
}

/** What a lab's chapter adds to its drill primer. */
export interface LabChapter {
  how: string[];
  attack: string[];
  sample: { caption: string; code: string };
  fix: string[];
  myth: { claim: string; truth: string };
  terms: { term: string; meaning: string }[];
}

export interface CourseSummary {
  slug: string;
  title: string;
  description: string;
  chapters: { slug: string; title: string; minutes: number }[];
}
