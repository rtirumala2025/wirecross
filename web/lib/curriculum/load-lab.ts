/** Loads one lab's spec by fetching only its unit's module. */
import type { LabSpec } from "@/lib/engine/types";
import { findLab } from "./catalog";

const UNIT_MODULES: Record<string, () => Promise<{ labs: LabSpec[] }>> = {
  u1: () => import("./units/unit-01"),
  u2: () => import("./units/unit-02"),
  u3: () => import("./units/unit-03"),
  u4: () => import("./units/unit-04"),
  u5: () => import("./units/unit-05"),
  u6: () => import("./units/unit-06"),
  u7: () => import("./units/unit-07"),
  u8: () => import("./units/unit-08"),
};

export async function loadLab(slug: string): Promise<LabSpec | undefined> {
  const entry = findLab(slug);
  if (!entry) return undefined;
  const { labs } = await UNIT_MODULES[entry.unitId]();
  return labs.find((lab) => lab.slug === slug);
}
