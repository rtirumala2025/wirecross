"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Cpu, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { beginSignIn, completeSignIn, getCognitoConfig } from "@/lib/auth/cognito";
import { useAuth } from "@/lib/auth/useAuth";

const config = getCognitoConfig();

// Strict Mode runs effects twice in development, and an authorization code redeems only once.
const redeemedCodes = new Set<string>();

const FAILED = "Sign-in did not complete. Please try again, or continue as a guest.";
const CANCELLED = "Sign-in was cancelled. You can try again whenever you like.";

export function LoginPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code");
  const state = params.get("state");
  const { state: auth } = useAuth();

  const [exchanging, setExchanging] = useState(() => config !== null && code !== null && state !== null);
  const [problem, setProblem] = useState<string | null>(() => {
    if (params.get("error") === "cancelled") return CANCELLED;
    return params.has("error") || (code !== null && state === null) ? FAILED : null;
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!config || !code || !state || redeemedCodes.has(code)) return;
    redeemedCodes.add(code);
    completeSignIn(config, code, state).then(
      () => router.replace("/learn"),
      () => {
        setExchanging(false);
        setProblem(FAILED);
      },
    );
  }, [code, state, router]);

  // Coming back with the Back button restores the page with its buttons still busy.
  useEffect(() => {
    const restore = () => setBusy(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function start(identityProvider?: "Google") {
    if (!config) return;
    setBusy(true);
    setProblem(null);
    try {
      await beginSignIn(config, identityProvider);
    } catch {
      setBusy(false);
      setProblem(FAILED);
    }
  }

  const locked = busy || exchanging;
  const signedIn = auth.status === "signed-in" ? auth.session : null;
  const title = !config ? "No account needed" : signedIn ? "You are signed in" : "Sign in";
  const intro = !config
    ? "Accounts are not available yet. Your progress is saved in this browser."
    : signedIn
      ? `Signed in as ${signedIn.handle}.`
      : auth.status === "signed-out" && auth.expired
        ? "Your sign-in expired. Nothing was lost. Sign in again to keep syncing."
        : "Sign in or create an account to sync progress, XP and streaks. Guests keep their progress in this browser.";

  return (
    <section aria-labelledby="login-title" className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
      <div className="flex items-center gap-2">
        <Cpu className="size-5 shrink-0 text-copper" aria-hidden />
        <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
      </div>

      <h1 id="login-title" className="mt-6 text-[22px] font-semibold tracking-tight">
        {title}
      </h1>
      <p className="mt-2 text-[15px] leading-[22px] text-muted">{intro}</p>

      {exchanging && !signedIn && (
        <p role="status" className="mt-4 text-[13px] text-muted">
          Finishing sign-in…
        </p>
      )}
      {problem && !signedIn && (
        <p role="alert" className="mt-4 text-[13px] text-warning">
          {problem}
        </p>
      )}

      {config && signedIn && (
        <Link
          href="/account"
          className="mt-6 flex h-10 items-center justify-center rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
        >
          Manage your account
        </Link>
      )}
      {config && !signedIn && (
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => start("Google")}
            disabled={locked}
            className="flex h-10 items-center justify-center rounded-lg border border-line-hover text-[13px] font-medium text-fg hover:border-muted disabled:opacity-50"
          >
            Continue with Google
          </button>
          <button
            type="button"
            onClick={() => start()}
            disabled={locked}
            className="flex h-10 items-center justify-center gap-2 rounded-lg bg-copper text-[13px] font-medium text-canvas hover:opacity-90 disabled:opacity-50"
          >
            <Mail className="size-4" aria-hidden />
            Sign in or sign up with email
          </button>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-1 border-t border-line pt-4">
        <Link
          href="/learn"
          className="flex h-10 items-center justify-center rounded-lg text-[13px] font-medium text-muted hover:text-fg"
        >
          {signedIn ? "Open the skill map" : "Continue as Guest"}
        </Link>
        <Link href="/privacy" className="flex h-10 items-center justify-center text-xs text-muted underline hover:text-fg">
          Privacy
        </Link>
      </div>
    </section>
  );
}
