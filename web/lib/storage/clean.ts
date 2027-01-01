/** Saved progress as plain data: what an empty one looks like, and checks on anything read back. */
import { findLab } from "@/lib/curriculum/catalog";
import type { LabProgress, UserProgress } from "@/lib/engine/types";
import { emptyPath } from "@/lib/path/session";
import type { PathProgress } from "@/lib/path/types";

/** Days of activity that are kept. */
export const MAX_ACTIVE_DAYS = 3660;

export const emptyProgress = (): UserProgress => ({
  version: 2,
  ownerSub: null,
  profile: null,
  labs: {},
  streakDays: 0,
  lastActiveOn: null,
  path: emptyPath(),
});

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const text = (value: unknown) => (typeof value === "string" ? value : null);
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Far more than the course can produce. A file beyond this was not written by us. */
const MAX_ENTRIES = 5000;
const MAX_PROJECT_CHARS = 50_000;

/** `__proto__` as a key would set the object's prototype rather than add an entry. */
const entries = (value: unknown): [string, unknown][] =>
  Object.entries(isRecord(value) ? value : {}).filter(([key]) => key !== "__proto__").slice(0, MAX_ENTRIES);

function sanitizePath(saved: unknown): PathProgress {
  const path = emptyPath();
  if (!isRecord(saved)) return path;
  for (const [id, step] of entries(saved.steps)) {
    if (isRecord(step) && typeof step.doneAt === "string") path.steps[id] = { doneAt: step.doneAt, best: Math.min(100, count(step.best)) };
  }
  for (const [id, card] of entries(saved.cards)) {
    if (isRecord(card) && isDay(card.due)) path.cards[id] = { box: Math.min(5, Math.floor(count(card.box))), due: card.due, missed: count(card.missed) };
  }
  if (Array.isArray(saved.activeDays)) path.activeDays = saved.activeDays.filter(isDay).slice(-MAX_ACTIVE_DAYS);
  for (const [slug, project] of entries(saved.projects)) {
    if (isRecord(project)) path.projects[slug] = { code: text(project.code)?.slice(0, MAX_PROJECT_CHARS) ?? null, stage: Math.floor(count(project.stage)) };
  }
  return path;
}

/** Saved data can be hand-edited or out of date, so every field is checked before use. */
export function parseProgress(saved: unknown): UserProgress | null {
  if (!isRecord(saved) || saved.version !== 2 || !isRecord(saved.labs)) return null;
  const progress = emptyProgress();
  for (const [slug, entry] of Object.entries(saved.labs)) {
    if (!findLab(slug) || !isRecord(entry)) continue;
    progress.labs[slug] = {
      status: entry.status === "completed" ? "completed" : "in_progress",
      attempts: count(entry.attempts),
      coachTier: Math.min(3, Math.floor(count(entry.coachTier))) as LabProgress["coachTier"],
      xpEarned: count(entry.xpEarned),
      bestPatchCode: text(entry.bestPatchCode),
      draft: text(entry.draft),
      deployedCode: text(entry.deployedCode),
      flagCaptured: entry.flagCaptured === true,
      completedAt: text(entry.completedAt),
      updatedAt: text(entry.updatedAt) ?? new Date(0).toISOString(),
    };
  }
  const { profile } = saved;
  if (
    isRecord(profile) &&
    ["beginner", "basics", "vet"].includes(profile.skillLevel as string) &&
    ["embedded", "iot", "firmware-rf", "all"].includes(profile.focusTrack as string) &&
    ["browser", "arduino", "raspberry-pi", "mac-mini"].includes(profile.hardwareSetup as string)
  ) {
    progress.profile = profile as unknown as UserProgress["profile"];
  }
  return {
    ...progress,
    ownerSub: text(saved.ownerSub),
    streakDays: count(saved.streakDays),
    lastActiveOn: isDay(saved.lastActiveOn) ? saved.lastActiveOn : null,
    path: sanitizePath(saved.path),
  };
}
