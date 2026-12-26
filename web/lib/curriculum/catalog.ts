/** What the app knows about every lab without loading any lab: enough to list, link and score. */
import { CATALOG } from "./catalog.generated";
import type { LabSummary } from "@/lib/engine/types";

export { CATALOG };

export const LAB_SLUGS = CATALOG.map((lab) => lab.slug);

const BY_SLUG = new Map(CATALOG.map((lab) => [lab.slug, lab]));

export const findLab = (slug: string): LabSummary | undefined => BY_SLUG.get(slug);

export const labsInUnit = (unitId: string): LabSummary[] => CATALOG.filter((lab) => lab.unitId === unitId);
