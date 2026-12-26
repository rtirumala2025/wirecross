/** Finding labs and summing up progress. Pure functions over the catalog and saved progress. */
import { answerHash } from "@/lib/engine/answer-hash";
import type { Difficulty, LabSummary, UnitDef, UserProgress } from "@/lib/engine/types";
import { rankFor } from "./progression";

export type LabStatusFilter = "all" | "todo" | "completed";

export interface LabQuery {
  text: string;
  tag: string;
  difficulty: "all" | Difficulty;
  status: LabStatusFilter;
}

export const EMPTY_QUERY: LabQuery = { text: "", tag: "all", difficulty: "all", status: "all" };

export const isSearching = (query: LabQuery) =>
  query.text.trim() !== "" || query.tag !== "all" || query.difficulty !== "all" || query.status !== "all";

/** Every word typed must appear in the title, short title, unit title or a tag. */
export function filterLabs(catalog: LabSummary[], units: UnitDef[], query: LabQuery, progress: UserProgress): LabSummary[] {
  const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
  return catalog.filter((lab) => {
    const done = progress.labs[lab.slug]?.status === "completed";
    if (query.status !== "all" && done !== (query.status === "completed")) return false;
    if (query.tag !== "all" && !lab.tags.includes(query.tag)) return false;
    if (query.difficulty !== "all" && lab.difficulty !== query.difficulty) return false;
    const unit = units.find((u) => u.id === lab.unitId)?.title ?? "";
    const haystack = `${lab.title} ${lab.shortTitle} ${unit} ${lab.tags.join(" ")}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * The same pick for everyone on a given day, among the labs they can open: each lab draws a
 * number from the date and its own id, and the lowest open one wins.
 */
export function labOfTheDay(catalog: LabSummary[], day: string, isOpen: (slug: string) => boolean): LabSummary | undefined {
  let best: LabSummary | undefined;
  let lowest = "";
  for (const lab of catalog) {
    if (!isOpen(lab.slug)) continue;
    const draw = answerHash(`${day}:${lab.slug}`);
    if (!best || draw < lowest) {
      best = lab;
      lowest = draw;
    }
  }
  return best;
}

const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Labs finished on each of the last `days` local days, oldest first. */
export function activity(progress: UserProgress, days: number, now: Date): { day: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const lab of Object.values(progress.labs)) {
    const finished = lab.completedAt ? new Date(lab.completedAt) : null;
    if (!finished || Number.isNaN(finished.getTime())) continue;
    const day = localDay(finished);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, index) => {
    const day = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - index)));
    return { day, count: counts.get(day) ?? 0 };
  });
}

export interface Milestone {
  title: string;
  detail: string;
}

/** What finishing this lab achieved, if it beat a unit's boss or earned a new rank. */
export function milestoneFor(catalog: LabSummary[], units: UnitDef[], progress: UserProgress, slug: string): Milestone | null {
  const lab = catalog.find((item) => item.slug === slug);
  const record = progress.labs[slug];
  if (!lab || record?.status !== "completed") return null;

  // XP in the order it was earned, so a later visit still credits the lab that crossed the line.
  const earlier = Object.entries(progress.labs).reduce(
    (total, [other, saved]) =>
      other !== slug && saved.status === "completed" && (saved.completedAt ?? "") < (record.completedAt ?? "")
        ? total + saved.xpEarned
        : total,
    0,
  );
  const rank = rankFor(earlier + record.xpEarned).current;
  const newRank = rank.name !== rankFor(earlier).current.name;

  if (lab.difficulty === "boss") {
    const unit = units.find((u) => u.id === lab.unitId);
    if (!unit) return null;
    const labs = catalog.filter((item) => item.unitId === unit.id);
    const done = labs.filter((item) => progress.labs[item.slug]?.status === "completed").length;
    return {
      title: `Unit ${unit.order} boss beaten`,
      detail: `${unit.title} · ${done} of ${labs.length} labs${newRank ? ` · new rank: ${rank.name}` : ""}`,
    };
  }
  return newRank ? { title: `New rank: ${rank.name}`, detail: `Earned on ${lab.title}` } : null;
}
