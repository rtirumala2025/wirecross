/** Loads drills by fetching only the units they belong to. */
import { findLab } from "@/lib/curriculum/catalog";
import type { Drill, Question, UnitDrills } from "./types";
import { loadWords, setOf, wordQuestion } from "./words";

const UNIT_MODULES: Record<string, () => Promise<{ drills: UnitDrills }>> = {
  u1: () => import("./drills/unit-01"),
  u2: () => import("./drills/unit-02"),
  u3: () => import("./drills/unit-03"),
  u4: () => import("./drills/unit-04"),
  u5: () => import("./drills/unit-05"),
  u6: () => import("./drills/unit-06"),
  u7: () => import("./drills/unit-07"),
  u8: () => import("./drills/unit-08"),
};

export async function loadDrill(slug: string): Promise<Drill | undefined> {
  const lab = findLab(slug);
  return lab && (await UNIT_MODULES[lab.unitId]()).drills[slug];
}

/** A question id is its lab's slug, a dot and a number. Words have their own ids: see words.ts. */
export const slugOf = (questionId: string) => questionId.slice(0, questionId.lastIndexOf("."));

/** Finds saved cards again, in the order given. Ids that no longer exist are dropped. */
export async function loadQuestions(ids: string[]): Promise<Question[]> {
  const found = new Map<string, Question>();
  await Promise.all(
    [...new Set(ids.map(slugOf))].map(async (slug) => {
      const set = setOf(slug);
      const words = set ? await loadWords(set) : [];
      const questions = set ? words.map((word) => wordQuestion(word, words)) : ((await loadDrill(slug))?.questions ?? []);
      for (const question of questions) found.set(question.id, question);
    }),
  );
  return ids.flatMap((id) => found.get(id) ?? []);
}
