"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth/useAuth";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Says when work is staying in this browser only: no network, or a sign-in that ran out. */
export function ConnectionNotice({ className = "" }: { className?: string }) {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const { state } = useAuth();
  const expired = state.status === "signed-out" && state.expired;

  return (
    <div role="status">
      {(!online || expired) && (
        <p className={`border-line bg-elevated px-3 py-2 text-[13px] ${className}`}>
          {!online ? (
            `You're offline. Code and progress are saved in this browser${state.status === "signed-in" ? " and sync when you reconnect" : ""}.`
          ) : (
            <>
              Your sign-in expired. Your code and progress are saved in this browser.{" "}
              <Link href="/login" className="underline">
                Sign in again
              </Link>{" "}
              to sync them.
            </>
          )}
        </p>
      )}
    </div>
  );
}
