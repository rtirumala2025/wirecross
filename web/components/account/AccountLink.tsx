"use client";

import Link from "next/link";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { useAuth } from "@/lib/auth/useAuth";

const accountsAvailable = getCognitoConfig() !== null;

/** The home page's text link: "Sign in", or "Account" once signed in. */
export function AccountLink({ className }: { className: string }) {
  const { state } = useAuth();
  if (!accountsAvailable) return null;
  const signedIn = state.status === "signed-in";

  return (
    <Link href={signedIn ? "/account" : "/login"} className={className}>
      {signedIn ? "Account" : "Sign in"}
    </Link>
  );
}
