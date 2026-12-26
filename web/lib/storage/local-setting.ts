"use client";

/** A small preference kept in `localStorage`, safe to read while rendering. */
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Holds values written this visit, so the setting still works with storage blocked. */
const memory = new Map<string, string>();

function read(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string | null): void {
  memory.set(key, value ?? "");
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The raw stored string, or "" when unset and while server rendering. */
export function useSetting(key: string): string {
  return useSyncExternalStore(
    subscribe,
    () => read(key) ?? "",
    () => "",
  );
}
