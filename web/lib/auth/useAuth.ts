"use client";

import { useCallback, useEffect, useState } from "react";
import { getCognitoConfig, signOutUrl } from "@/lib/auth/cognito";
import { AUTH_CHANGE_EVENT, readSession, removeSession, type AuthSession } from "@/lib/auth/session";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; session: AuthSession };

/**
 * Reads the stored session after mount, so server and first client render agree.
 * Guests get "signed-out" and every guest feature keeps working.
 */
export function useAuth(): { state: AuthState; signOut: () => void } {
  const [session, setSession] = useState<AuthSession | null | undefined>(undefined);

  useEffect(() => {
    const sync = () => setSession(readSession());
    sync();
    window.addEventListener(AUTH_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const signOut = useCallback(() => {
    removeSession();
    const config = getCognitoConfig();
    window.location.assign(config ? signOutUrl(config) : "/");
  }, []);

  const state: AuthState =
    session === undefined
      ? { status: "loading" }
      : session
        ? { status: "signed-in", session }
        : { status: "signed-out" };

  return { state, signOut };
}
