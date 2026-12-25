"use client";

import { useCallback, useEffect, useState } from "react";
import { getCognitoConfig, signOutUrl } from "@/lib/auth/cognito";
import {
  AUTH_CHANGE_EVENT,
  readSession,
  removeSession,
  sessionExpired,
  type AuthSession,
} from "@/lib/auth/session";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out"; expired: boolean }
  | { status: "signed-in"; session: AuthSession };

/**
 * Reads the stored session after mount, so server and first client render agree.
 * Guests get "signed-out" and every guest feature keeps working.
 */
export function useAuth(): { state: AuthState; signOut: () => void } {
  const [session, setSession] = useState<AuthSession | null | undefined>(undefined);

  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      const next = readSession();
      setSession(next);
      setExpired(sessionExpired());
      // Tokens last about an hour, so an open page has to notice when one runs out.
      clearTimeout(timer);
      if (next) timer = setTimeout(sync, Math.max(0, next.expiresAt - Date.now()) + 1000);
    };
    sync();
    window.addEventListener(AUTH_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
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
        : { status: "signed-out", expired };

  return { state, signOut };
}
