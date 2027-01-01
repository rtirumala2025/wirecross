"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** What follows # in the address. Null on the server, before it is known. */
export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => null);

export function goToHash(hash: string) {
  window.location.hash = hash;
}
