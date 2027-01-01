/** A learner's progress as a file, for guests and for moving between browsers. Pure: callers read and write the stores. */
import { cleanChallenge } from "@/lib/challenges/clean";
import type { Challenge } from "@/lib/challenges/types";
import type { LabProgress, UserProgress } from "@/lib/engine/types";
import { cleanCreations } from "@/lib/workshop/board-data";
import type { Creation } from "@/lib/workshop/types";
import { isRecord, MAX_ACTIVE_DAYS, parseProgress } from "./clean";

export interface Backup {
  progress: UserProgress;
  boards: Creation[];
  challengeDraft: Challenge | null;
}

const APP = "wirecross-backup";
export const MAX_BACKUP_BYTES = 10_000_000;

/** The account it was synced with is left out, so the file holds no identity. */
export const writeBackup = ({ progress, boards, challengeDraft }: Backup): string =>
  JSON.stringify({ app: APP, version: 1, progress: { ...progress, ownerSub: null }, boards, challengeDraft });

/** Null when the text is not a backup of ours. Everything inside is checked like any other saved data. */
export function readBackup(text: string): Backup | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(file) || file.app !== APP) return null;
  const progress = parseProgress(file.progress);
  return progress && { progress: { ...progress, ownerSub: null }, boards: cleanCreations(file.boards), challengeDraft: cleanChallenge(file.challengeDraft) };
}

function mergeLab(mine: LabProgress, theirs: LabProgress): LabProgress {
  const ahead = theirs.status === "completed" && mine.status !== "completed" ? theirs : mine;
  return {
    ...ahead,
    attempts: Math.max(mine.attempts, theirs.attempts),
    coachTier: Math.max(mine.coachTier, theirs.coachTier) as LabProgress["coachTier"],
    xpEarned: Math.max(mine.xpEarned, theirs.xpEarned),
    flagCaptured: mine.flagCaptured || theirs.flagCaptured,
    bestPatchCode: ahead.bestPatchCode ?? mine.bestPatchCode ?? theirs.bestPatchCode,
    draft: mine.draft ?? theirs.draft,
    deployedCode: ahead.deployedCode ?? mine.deployedCode ?? theirs.deployedCode,
  };
}

/** Combines both entries where both have one. */
function mergeRecords<T>(mine: Record<string, T>, theirs: Record<string, T>, both: (mine: T, theirs: T) => T): Record<string, T> {
  const merged = { ...theirs, ...mine };
  for (const key of Object.keys(mine)) if (Object.hasOwn(theirs, key)) merged[key] = both(mine[key], theirs[key]);
  return merged;
}

/** Adds a backup to what is here. Nothing finished on either side is lost. */
export function mergeProgress(mine: UserProgress, theirs: UserProgress): UserProgress {
  const [a, b] = [mine.lastActiveOn ?? "", theirs.lastActiveOn ?? ""];
  const theirsNewer = b > a;
  const streakDays = a === b ? Math.max(mine.streakDays, theirs.streakDays) : theirsNewer ? theirs.streakDays : mine.streakDays;
  return {
    ...mine,
    profile: mine.profile ?? theirs.profile,
    labs: mergeRecords(mine.labs, theirs.labs, mergeLab),
    streakDays,
    lastActiveOn: theirsNewer ? theirs.lastActiveOn : mine.lastActiveOn,
    path: {
      steps: mergeRecords(mine.path.steps, theirs.path.steps, (x, y) => ({ doneAt: x.doneAt < y.doneAt ? x.doneAt : y.doneAt, best: Math.max(x.best, y.best) })),
      // The side used last knows best what has been forgotten.
      cards: mergeRecords(mine.path.cards, theirs.path.cards, (x, y) => ({ ...(theirsNewer ? y : x), missed: Math.max(x.missed, y.missed) })),
      activeDays: [...new Set([...mine.path.activeDays, ...theirs.path.activeDays])].sort().slice(-MAX_ACTIVE_DAYS),
      projects: mergeRecords(mine.path.projects, theirs.path.projects, (x, y) => {
        const [further, other] = y.stage > x.stage ? [y, x] : [x, y];
        return { ...further, code: further.code ?? other.code };
      }),
    },
  };
}
