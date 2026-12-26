/** Unlock rules and ranks. Pure functions over saved progress. */
import type { LabSummary, UserProgress } from "@/lib/engine/types";
import { CATALOG, labsInUnit } from "./catalog";
import { UNITS } from "./units";

export type PadState = "locked" | "next" | "open" | "completed";

export interface PadInfo {
  state: PadState;
  /** Why it is locked, or "". */
  reason: string;
  needsSignIn: boolean;
}

/**
 * Labs unlock in order, and a unit opens when the previous unit's boss falls. A hardware
 * veteran can test out of Units 1 and 2. With cloud accounts configured, guests stay in Unit 1.
 */
export function padStates(progress: UserProgress, signInRequired: boolean): Map<string, PadInfo> {
  const done = (lab: LabSummary) => progress.labs[lab.slug]?.status === "completed";
  const vet = progress.profile?.skillLevel === "vet";
  const result = new Map<string, PadInfo>();
  let nextTaken = false;

  for (const unit of UNITS) {
    const labs = labsInUnit(unit.id);
    const previousUnit = UNITS.find((u) => u.order === unit.order - 1);
    const previousBoss = previousUnit && labsInUnit(previousUnit.id).at(-1);

    labs.forEach((lab, index) => {
      if (done(lab)) {
        result.set(lab.slug, { state: "completed", reason: "", needsSignIn: false });
        return;
      }
      if (signInRequired && unit.order > 1) {
        result.set(lab.slug, { state: "locked", reason: "Sign in to unlock", needsSignIn: true });
        return;
      }
      const before = index > 0 ? labs[index - 1] : previousBoss;
      const unlocked = !before || done(before) || (vet && unit.order <= 2);
      if (!unlocked) {
        result.set(lab.slug, { state: "locked", reason: `Complete ${before.title} first`, needsSignIn: false });
        return;
      }
      result.set(lab.slug, { state: nextTaken ? "open" : "next", reason: "", needsSignIn: false });
      nextTaken = true;
    });
  }
  return result;
}

export const RANKS = [
  { name: "Breadboard Rookie", xp: 0 },
  { name: "Signal Analyst", xp: 500 },
  { name: "Bus Whisperer", xp: 1200 },
  { name: "Firmware Architect", xp: 2100 },
  { name: "Silicon Investigator", xp: 3500 },
  { name: "Fleet Defender", xp: 5000 },
] as const;

/** The first open, unfinished lab after `slug`, wrapping round to earlier ones. */
export function nextOpenLab(progress: UserProgress, slug: string) {
  const pads = padStates(progress, false);
  const at = CATALOG.findIndex((lab) => lab.slug === slug);
  return [...CATALOG.slice(at + 1), ...CATALOG.slice(0, at)].find((lab) => {
    const state = pads.get(lab.slug)?.state;
    return state !== "completed" && state !== "locked";
  });
}

export function rankFor(xp: number) {
  const index = RANKS.findLastIndex((rank) => xp >= rank.xp);
  return { current: RANKS[index], next: RANKS[index + 1] ?? null };
}

export const MAX_XP = CATALOG.reduce((total, lab) => total + lab.xp, 0);
