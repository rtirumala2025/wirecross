"use client";

import Link from "next/link";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { useAuth } from "@/lib/auth/useAuth";

const accountsAvailable = getCognitoConfig() !== null;

/** Guests see a quiet "Sign in" link. Signed-in users see their handle and Sign out. */
export function AccountControl() {
  const { state, signOut } = useAuth();

  if (!accountsAvailable || state.status === "loading") return null;

  if (state.status === "signed-out") {
    return (
      <Link
        href="/login"
        className="flex h-9 items-center rounded-md px-2.5 text-[13px] whitespace-nowrap text-muted hover:text-fg"
      >
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="hidden max-w-[9rem] truncate text-[13px] text-muted sm:block" title={state.session.handle}>
        {state.session.handle}
      </span>
      <button
        type="button"
        onClick={signOut}
        className="h-9 rounded-md border border-line-hover px-2.5 text-[13px] whitespace-nowrap text-muted hover:border-muted hover:text-fg"
      >
        Sign out
      </button>
    </div>
  );
}
