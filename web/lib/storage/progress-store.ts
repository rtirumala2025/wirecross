"use client";

/**
 * Learner progress. localStorage is the source of truth for guests; signed-in users also
 * sync with the AWS API. Every read and write happens in an effect or event handler.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { expireSession, readSession, removeSession, type AuthSession } from "@/lib/auth/session";
import { useAuth } from "@/lib/auth/useAuth";
import { CATALOG, findLab } from "@/lib/curriculum/catalog";
import { DRAFT_KEY, forgetDraft } from "@/lib/challenges/draft";
import type { CoachTier, LabProgress, Profile, UserProgress } from "@/lib/engine/types";
import { emptyPath, gradeCard } from "@/lib/path/session";
import type { PathProgress } from "@/lib/path/types";
import type { ProjectProgress } from "@/lib/projects/types";
import { forgetWorkshop, WORKSHOP_KEY } from "@/lib/workshop/store";

const KEY = "wirecross.progress.v2";

export const emptyProgress = (): UserProgress => ({
  version: 2,
  ownerSub: null,
  profile: null,
  labs: {},
  streakDays: 0,
  lastActiveOn: null,
  path: emptyPath(),
});

const emptyLab = (): LabProgress => ({
  status: "in_progress",
  attempts: 0,
  coachTier: 0,
  xpEarned: 0,
  bestPatchCode: null,
  draft: null,
  deployedCode: null,
  flagCaptured: false,
  completedAt: null,
  updatedAt: new Date().toISOString(),
});

/* ---------- Dates ---------- */

/** Local calendar day as YYYY-MM-DD, shifted by whole days. */
export function localDay(offset = 0, from = new Date()): string {
  const date = new Date(from);
  date.setDate(date.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/* ---------- Store ---------- */

export interface ProgressSnapshot {
  /** False on the server and until localStorage has been read. */
  hydrated: boolean;
  progress: UserProgress;
  /** The streak as of now: zero once two days in a row have been missed. */
  streak: number;
  /** Local day when this snapshot was taken, or "" on the server. */
  today: string;
  totalXp: number;
}

const SERVER_SNAPSHOT: ProgressSnapshot = { hydrated: false, progress: emptyProgress(), streak: 0, today: "", totalXp: 0 };

let snapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

/** One missed day is forgiven, so learning every other day keeps a streak going. */
const streakAlive = (lastActiveOn: string | null) => lastActiveOn !== null && lastActiveOn >= localDay(-2);

function publish(progress: UserProgress) {
  snapshot = {
    hydrated: true,
    progress,
    streak: streakAlive(progress.lastActiveOn) ? progress.streakDays : 0,
    today: localDay(),
    totalXp: Object.values(progress.labs).reduce((sum, lab) => sum + lab.xpEarned, 0),
  };
  listeners.forEach((listener) => listener());
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Progress from the three-scenario release, carried into the new lab slugs. */
function migrateLegacy(): UserProgress {
  const progress = emptyProgress();
  const slugs: Record<string, string> = {
    "uart-snooping": "uart-snooping",
    "ssh-credentials": "ssh-default-creds",
    "lock-replay": "signal-replay",
  };
  try {
    const completed: unknown = JSON.parse(window.localStorage.getItem("wirecross.completedScenarios") ?? "[]");
    for (const [oldId, slug] of Object.entries(slugs)) {
      const stored: unknown = JSON.parse(window.localStorage.getItem(`wirecross:code:${oldId}`) ?? "null");
      const done = Array.isArray(completed) && completed.includes(oldId);
      if (!done && !isRecord(stored)) continue;
      const draft = isRecord(stored) && typeof stored.draft === "string" ? stored.draft : null;
      const deployed = isRecord(stored) && typeof stored.deployed === "string" ? stored.deployed : null;
      progress.labs[slug] = {
        ...emptyLab(),
        status: done ? "completed" : "in_progress",
        xpEarned: done ? (findLab(slug)?.xp ?? 0) : 0,
        completedAt: done ? new Date().toISOString() : null,
        draft,
        deployedCode: deployed,
        bestPatchCode: deployed,
      };
    }
  } catch {
    // Corrupt or blocked legacy data: start fresh.
  }
  return progress;
}

const text = (value: unknown) => (typeof value === "string" ? value : null);
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

function sanitizePath(saved: unknown): PathProgress {
  const path = emptyPath();
  if (!isRecord(saved)) return path;
  for (const [id, step] of Object.entries(isRecord(saved.steps) ? saved.steps : {})) {
    if (isRecord(step) && typeof step.doneAt === "string") path.steps[id] = { doneAt: step.doneAt, best: Math.min(100, count(step.best)) };
  }
  for (const [id, card] of Object.entries(isRecord(saved.cards) ? saved.cards : {})) {
    if (isRecord(card) && isDay(card.due)) path.cards[id] = { box: Math.min(5, Math.floor(count(card.box))), due: card.due, missed: count(card.missed) };
  }
  if (Array.isArray(saved.activeDays)) path.activeDays = saved.activeDays.filter(isDay).slice(-120);
  for (const [slug, project] of Object.entries(isRecord(saved.projects) ? saved.projects : {})) {
    if (isRecord(project)) path.projects[slug] = { code: text(project.code), stage: Math.floor(count(project.stage)) };
  }
  return path;
}

/** Saved data can be hand-edited or out of date, so every field is checked before use. */
function sanitize(saved: Record<string, unknown>): UserProgress {
  const progress = emptyProgress();
  for (const [slug, entry] of Object.entries(saved.labs as Record<string, unknown>)) {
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

function read(): UserProgress {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === null) return migrateLegacy();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 2 || !isRecord(parsed.labs)) return emptyProgress();
    return sanitize(parsed);
  } catch {
    return emptyProgress();
  }
}

/** Forgets everything saved in this browser. The way out of a broken save. */
export function resetProgress(): void {
  try {
    const legacy = ["uart-snooping", "ssh-credentials", "lock-replay"].map((id) => `wirecross:code:${id}`);
    for (const key of [KEY, WORKSHOP_KEY, DRAFT_KEY, "wirecross.completedScenarios", ...legacy]) window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: there is nothing saved to remove.
  }
  publish(emptyProgress());
  forgetWorkshop();
  forgetDraft();
}

/** Loads saved progress once. Call from an effect or event handler. */
export function hydrateProgress(): UserProgress {
  if (!snapshot.hydrated) publish(read());
  return snapshot.progress;
}

export function updateProgress(change: (current: UserProgress) => UserProgress): void {
  const next = change(hydrateProgress());
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: progress lasts for this session only.
  }
  publish(next);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the data.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) publish(read());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useProgress(): ProgressSnapshot {
  const value = useSyncExternalStore(subscribe, () => snapshot, () => SERVER_SNAPSHOT);
  useEffect(() => {
    hydrateProgress();
  }, []);
  return value;
}

/* ---------- Changes ---------- */

export function updateLab(slug: string, change: (current: LabProgress) => Partial<LabProgress>): void {
  updateProgress((progress) => {
    const current = progress.labs[slug] ?? emptyLab();
    const next = { ...current, ...change(current), updatedAt: new Date().toISOString() };
    return { ...progress, labs: { ...progress.labs, [slug]: next } };
  });
}

const MAX_ACTIVE_DAYS = 120;

/** Counts today towards the streak. */
export function recordActivity(): void {
  updateProgress((progress) => {
    const today = localDay();
    if (progress.lastActiveOn === today) return progress;
    const streakDays = streakAlive(progress.lastActiveOn) ? progress.streakDays + 1 : 1;
    const activeDays = [...progress.path.activeDays, today].slice(-MAX_ACTIVE_DAYS);
    return { ...progress, streakDays, lastActiveOn: today, path: { ...progress.path, activeDays } };
  });
}

/** Saves a first try at a question, and with it when the question comes back. */
export function recordAnswer(questionId: string, correct: boolean): void {
  updateProgress((progress) => {
    const { cards } = progress.path;
    const card = gradeCard(cards[questionId], correct, localDay());
    return { ...progress, path: { ...progress.path, cards: { ...cards, [questionId]: card } } };
  });
}

/** Finishes a lesson with its share of first-try answers, and counts the day. */
export function finishLesson(stepId: string, score: number): void {
  updateProgress((progress) => {
    const { steps } = progress.path;
    const step = { doneAt: new Date().toISOString(), best: Math.max(score, steps[stepId]?.best ?? 0) };
    return { ...progress, path: { ...progress.path, steps: { ...steps, [stepId]: step } } };
  });
  recordActivity();
}

export function updateProject(slug: string, change: Partial<ProjectProgress>): void {
  updateProgress((progress) => {
    const current = progress.path.projects[slug] ?? { code: null, stage: 0 };
    return { ...progress, path: { ...progress.path, projects: { ...progress.path.projects, [slug]: { ...current, ...change } } } };
  });
}

export const saveProfile = (profile: Profile) => updateProgress((progress) => ({ ...progress, profile }));

/* ---------- Cloud sync ---------- */

/** The request cannot be made with this sign-in any more. Signing in again fixes it. */
export class SessionEnded extends Error {}

/** Null until NEXT_PUBLIC_AWS_API_URL is set. */
function apiBase(): string | null {
  const value = process.env.NEXT_PUBLIC_AWS_API_URL?.trim();
  return value ? value.replace(/\/+$/, "") : null;
}

/** The server turned down one lab's row. The rest can still be saved. */
class Refused extends Error {}

async function api(
  token: string,
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "PUT",
): Promise<Record<string, unknown>> {
  // Signed out, or the token ran out, since this request was queued.
  if (readSession()?.idToken !== token) throw new SessionEnded();
  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // 410: the account was deleted from another device.
  if (response.status === 401 || response.status === 410) {
    if (response.status === 401) expireSession();
    else removeSession();
    throw new SessionEnded();
  }
  // 404: the server does not know the lab yet. 422: it will not take this completion.
  if ((response.status === 404 || response.status === 422) && path.startsWith("/progress/")) throw new Refused();
  if (!response.ok) throw new Error(`Sync request failed (${response.status}).`);
  const data: unknown = await response.json();
  if (!isRecord(data)) throw new Error("Unexpected sync response.");
  return data;
}

interface RemoteLab {
  labId: string;
  status: LabProgress["status"];
  bestPatchCode: string | null;
  attempts: number;
  coachTierUsed: CoachTier;
  xpEarned: number;
  completedAt: string | null;
}

function toRemoteLab(value: unknown): RemoteLab | null {
  if (!isRecord(value) || typeof value.labId !== "string" || !findLab(value.labId)) return null;
  const count = (v: unknown) => (typeof v === "number" && v >= 0 ? v : 0);
  return {
    labId: value.labId,
    status: value.status === "completed" ? "completed" : "in_progress",
    bestPatchCode: typeof value.bestPatchCode === "string" ? value.bestPatchCode : null,
    attempts: count(value.attempts),
    coachTierUsed: Math.min(3, count(value.coachTierUsed)) as CoachTier,
    xpEarned: count(value.xpEarned),
    completedAt: typeof value.completedAt === "string" ? value.completedAt : null,
  };
}

async function pushLab(token: string, slug: string): Promise<void> {
  const lab = snapshot.progress.labs[slug];
  if (!lab) return;
  const saved = toRemoteLab(
    await api(token, `/progress/${encodeURIComponent(slug)}`, {
      status: lab.status,
      bestPatchCode: lab.bestPatchCode,
      attempts: lab.attempts,
      coachTierUsed: lab.coachTier,
    }),
  );
  // The server computes XP; take its number.
  if (saved && saved.status === "completed") updateLab(slug, () => ({ xpEarned: saved.xpEarned }));
}

async function pushProfile(token: string, handle: string): Promise<void> {
  const { profile } = snapshot.progress;
  await api(token, "/profile", { handle: handle.slice(0, 64), ...profile });
}

/** Merges server rows into local progress, then uploads whatever the server is missing. */
async function syncAll(token: string, sub: string, handle: string): Promise<void> {
  // Another account's data must never be uploaded into this one.
  updateProgress((p) => ({ ...(p.ownerSub && p.ownerSub !== sub ? emptyProgress() : p), ownerSub: sub }));

  const [progressBody, profileBody] = await Promise.all([api(token, "/progress"), api(token, "/profile")]);
  const rows = (Array.isArray(progressBody.progress) ? progressBody.progress : []).flatMap((row) => toRemoteLab(row) ?? []);
  const remoteProfile = isRecord(profileBody.profile) ? profileBody.profile : null;

  updateProgress((local) => {
    const labs = { ...local.labs };
    for (const row of rows) {
      const mine = labs[row.labId] ?? emptyLab();
      const completed = row.status === "completed";
      labs[row.labId] = {
        ...mine,
        status: completed || mine.status === "completed" ? "completed" : "in_progress",
        attempts: Math.max(mine.attempts, row.attempts),
        coachTier: Math.max(mine.coachTier, row.coachTierUsed) as CoachTier,
        xpEarned: completed ? row.xpEarned : mine.xpEarned,
        bestPatchCode: mine.bestPatchCode ?? row.bestPatchCode,
        completedAt: row.completedAt ?? mine.completedAt,
      };
    }
    const { skillLevel, focusTrack, hardwareSetup, streakDays } = remoteProfile ?? {};
    const profile =
      local.profile ??
      (skillLevel && focusTrack && hardwareSetup ? ({ skillLevel, focusTrack, hardwareSetup } as Profile) : null);
    // A longer streak earned on another device counts, along with the day it was last extended.
    const { lastActiveAt } = remoteProfile ?? {};
    const longer = typeof streakDays === "number" && streakDays > local.streakDays && typeof lastActiveAt === "string";
    return {
      ...local,
      labs,
      profile,
      streakDays: longer ? streakDays : local.streakDays,
      lastActiveOn: longer ? localDay(0, new Date(lastActiveAt)) : local.lastActiveOn,
    };
  });

  const stale = CATALOG.filter(({ slug }) => {
    const mine = snapshot.progress.labs[slug];
    if (!mine) return false;
    const theirs = rows.find((row) => row.labId === slug);
    return (
      !theirs ||
      theirs.status !== mine.status ||
      mine.attempts > theirs.attempts ||
      mine.coachTier > theirs.coachTierUsed
    );
  });
  for (const { slug } of stale) {
    // One refused lab must not stop the rest, or the profile, from saving.
    await pushLab(token, slug).catch((error: unknown) => {
      if (!(error instanceof Refused)) throw error;
    });
  }
  if (snapshot.progress.profile) await pushProfile(token, handle);
}

/** Whether this build can save progress to, and delete it from, an account. */
export const cloudSyncAvailable = () => apiBase() !== null;

/**
 * Deletes the account and everything stored for it, then this browser's copy and sign-in.
 * Throws without touching local data if the server did not confirm.
 */
export async function deleteAccount(session: AuthSession): Promise<void> {
  const result = await api(session.idToken, "/profile", undefined, "DELETE");
  if (result.deleted !== true) throw new Error("The account was not deleted.");
  resetProgress();
  removeSession();
}

/** One sync per account per page load, shared by every component. */
let syncing: { sub: string; done: Promise<void> } | null = null;

function ensureSynced(token: string, sub: string, handle: string): Promise<void> {
  if (syncing?.sub !== sub) {
    const done = syncAll(token, sub, handle);
    syncing = { sub, done };
    done.catch(() => {
      // Retry on the next call; local progress is untouched.
      syncing = null;
    });
  }
  return syncing.done;
}

/**
 * Cloud sync for signed-in users. Every call is a no-op for guests or while the API is
 * unconfigured, and network failures never block the lab.
 */
export function useProgressSync() {
  const { state } = useAuth();
  const session = state.status === "signed-in" ? state.session : null;
  const enabled = session !== null && apiBase() !== null;

  useEffect(() => {
    if (!session || !apiBase()) return;
    const sync = () => void ensureSynced(session.idToken, session.sub, session.handle).catch(() => {});
    // Anything saved while offline is sent once the connection returns.
    const resync = () => {
      syncing = null;
      sync();
    };
    sync();
    window.addEventListener("online", resync);
    return () => window.removeEventListener("online", resync);
  }, [session]);

  const syncLab = useCallback(
    (slug: string) => {
      if (!session || !apiBase()) return;
      ensureSynced(session.idToken, session.sub, session.handle)
        .then(() => pushLab(session.idToken, slug))
        .catch(() => {});
    },
    [session],
  );

  const syncProfile = useCallback(() => {
    if (!session || !apiBase()) return;
    ensureSynced(session.idToken, session.sub, session.handle)
      .then(() => pushProfile(session.idToken, session.handle))
      .catch(() => {});
  }, [session]);

  return { enabled, authState: state.status, syncLab, syncProfile };
}
