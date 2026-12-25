/**
 * Writes the curriculum the backend serves and prices XP from. Run after changing labs:
 * `npm run export:curriculum`. `npm run test:labs` fails while the file is stale.
 */
import { writeFileSync } from "node:fs";
import "../tests/loader.mjs";

export async function curriculumJson() {
  const { LABS } = await import("@/lib/curriculum/seed-labs");
  const { UNITS } = await import("@/lib/curriculum/units");
  const units = UNITS.map(({ id, order, slug, title, description, track }) => ({
    unitId: id,
    orderIndex: order,
    slug,
    title,
    description,
    track,
  }));
  const labs = LABS.map((spec) => ({
    labId: spec.slug,
    unitId: spec.unitId,
    orderIndex: spec.order,
    slug: spec.slug,
    title: spec.title,
    difficulty: spec.difficulty,
    xpReward: spec.xp,
    spec,
  }));
  return `${JSON.stringify({ units, labs }, null, 2)}\n`;
}

export const OUTPUT = new URL("../../backend/src/curriculum.json", import.meta.url);

if (process.argv[1] === new URL(import.meta.url).pathname) {
  writeFileSync(OUTPUT, await curriculumJson());
  console.log(`Wrote ${OUTPUT.pathname}`);
}
