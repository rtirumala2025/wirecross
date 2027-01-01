"use client";

/** Boards the learner made. Kept in this browser; sharing happens through links. */
import { useEffect, useSyncExternalStore } from "react";
import { cleanCreations } from "./board-data";
import { MAX_CREATIONS, type Creation, type SharedBoard } from "./types";

export const WORKSHOP_KEY = "wirecross.workshop.v1";

interface Snapshot {
  hydrated: boolean;
  /** Newest first. */
  creations: Creation[];
}

const SERVER: Snapshot = { hydrated: false, creations: [] };
let snapshot = SERVER;
const listeners = new Set<() => void>();

function publish(creations: Creation[]) {
  snapshot = { hydrated: true, creations };
  listeners.forEach((listener) => listener());
}

function read(): Creation[] {
  try {
    return cleanCreations(JSON.parse(window.localStorage.getItem(WORKSHOP_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

const hydrate = () => {
  if (!snapshot.hydrated) publish(read());
  return snapshot.creations;
};

/** False when the browser would not store it. */
function save(creations: Creation[]): boolean {
  publish(creations);
  try {
    window.localStorage.setItem(WORKSHOP_KEY, JSON.stringify(creations));
    return true;
  } catch {
    return false;
  }
}

export const workshopFull = () => hydrate().length >= MAX_CREATIONS;

/** Saves a new board and returns its id. Call from an event handler. */
export function addCreation(board: SharedBoard, from: string | null): string {
  const id = crypto.randomUUID();
  save([{ ...board, id, from, updatedAt: new Date().toISOString() }, ...hydrate()].slice(0, MAX_CREATIONS));
  return id;
}

export function updateCreation(id: string, change: Partial<SharedBoard>): boolean {
  return save(hydrate().map((item) => (item.id === id ? { ...item, ...change, updatedAt: new Date().toISOString() } : item)));
}

export const removeCreation = (id: string) => save(hydrate().filter((item) => item.id !== id));

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === WORKSHOP_KEY || event.key === null) publish(read());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWorkshop(): Snapshot {
  const value = useSyncExternalStore(subscribe, () => snapshot, () => SERVER);
  useEffect(() => void hydrate(), []);
  return value;
}

export const savedCreations = () => hydrate();

/** Adds boards from a backup. A board that is already here stays as it is. `left` counts those with no room. */
export function restoreCreations(boards: Creation[]): { stored: boolean; left: number } {
  const mine = hydrate();
  const ids = new Set(mine.map(({ id }) => id));
  const all = [...mine, ...boards.filter(({ id }) => !ids.has(id))];
  return { stored: save(all.slice(0, MAX_CREATIONS)), left: Math.max(0, all.length - MAX_CREATIONS) };
}

/** After the saved copy is erased elsewhere. */
export const forgetWorkshop = () => publish([]);
