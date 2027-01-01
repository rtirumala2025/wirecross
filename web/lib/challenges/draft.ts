"use client";

/** The challenge being written. One at a time, kept in this browser. */
import { useEffect, useSyncExternalStore } from "react";
import { cleanChallenge } from "./clean";
import type { Challenge, ChallengeKind } from "./types";

export const DRAFT_KEY = "wirecross.challenge-draft.v1";

interface Snapshot {
  hydrated: boolean;
  draft: Challenge | null;
}

const SERVER: Snapshot = { hydrated: false, draft: null };
let snapshot = SERVER;
const listeners = new Set<() => void>();

function publish(draft: Challenge | null) {
  snapshot = { hydrated: true, draft };
  listeners.forEach((listener) => listener());
}

function hydrate() {
  if (snapshot.hydrated) return;
  try {
    publish(cleanChallenge(JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null")));
  } catch {
    publish(null);
  }
}

/** False when the browser would not store it. */
export function saveDraft(draft: Challenge | null): boolean {
  publish(draft);
  try {
    if (draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The draft right now. Call from an event handler. */
export function currentDraft(): Challenge | null {
  hydrate();
  return snapshot.draft;
}

/** After the saved copy is erased elsewhere. */
export const forgetDraft = () => publish(null);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useDraft(): Snapshot {
  const value = useSyncExternalStore(subscribe, () => snapshot, () => SERVER);
  useEffect(hydrate, []);
  return value;
}

const START_CODE = `void setup() {
  Serial.begin(9600);
  pinMode(8, OUTPUT);
}

void loop() {

}
`;

export function newChallenge(kind: ChallengeKind): Challenge {
  const common = { title: "", about: "", level: 1 as const, author: "", hints: [], explanation: "" };
  const board = { ...common, code: START_CODE, parts: [{ kind: "led" as const, pin: 8, label: "Door" }] };
  if (kind === "hardware") return { ...common, kind, needs: [], steps: [], question: "", answer: "" };
  if (kind === "break") return { ...board, kind, hidden: false, win: { on: 8 }, solution: "" };
  return { ...board, kind, tests: "# The right PIN opens the door\nsend 1234\non 8\n\n# A wrong PIN does not\nsend 0000\noff 8\n", solution: START_CODE };
}
