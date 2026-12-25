"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Cpu, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { beginSignIn, completeSignIn, getCognitoConfig } from "@/lib/auth/cognito";
import { useProgress } from "@/lib/storage/progress-store";

const config = getCognitoConfig();

// Strict Mode runs effects twice in development, and an authorization code redeems only once.
const redeemedCodes = new Set<string>();

export function LoginPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code");
  const state = params.get("state");

  const [exchanging, setExchanging] = useState(() => config !== null && code !== null && state !== null);
  const [failed, setFailed] = useState(() => params.has("error") || (code !== null && state === null));
  const [busy, setBusy] = useState(false);
  const { progress } = useProgress();

  useEffect(() => {
    if (!config || !code || !state || redeemedCodes.has(code)) return;
    redeemedCodes.add(code);
    completeSignIn(config, code, state).then(
      () => router.replace("/learn"),
      () => {
        setExchanging(false);
        setFailed(true);
      },
    );
  }, [code, state, router]);

  async function start(identityProvider?: "Google") {
    if (!config) return;
    setBusy(true);
    setFailed(false);
    try {
      await beginSignIn(config, identityProvider);
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  const locked = busy || exchanging;

  return (
    <section
      aria-labelledby="login-title"
      className="w-full max-w-sm rounded-lg border border-line bg-panel p-6"
    >
      <div className="flex items-center gap-2">
        <Cpu className="size-5 shrink-0 text-copper" aria-hidden />
        <span className="text-[15px] font-semibold tracking-tight">WireCross</span>
      </div>

      <h1 id="login-title" className="mt-6 text-[22px] font-semibold tracking-tight">
        {config ? "Sign in" : "No account needed"}
      </h1>
      <p className="mt-2 text-[15px] leading-[22px] text-muted">
        {config
          ? "Sign in to sync progress, XP and streaks. Guests keep their progress in this browser."
          : "Accounts are not available yet. Your progress is saved in this browser."}
      </p>

      {exchanging && (
        <p role="status" className="mt-4 text-[13px] text-muted">
          Finishing sign-in…
        </p>
      )}
      {failed && !exchanging && (
        <p role="alert" className="mt-4 text-[13px] text-warning">
          Sign-in did not complete. Try again, or continue as a guest.
        </p>
      )}
      {config && (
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
            Sign in with email
          </button>
        </div>
      )}

      <div className="mt-6 border-t border-line pt-4">
        <Link
          href={progress.profile ? "/learn" : "/onboarding"}
          className="flex h-10 items-center justify-center rounded-lg text-[13px] font-medium text-muted hover:text-fg"
        >
          Continue as Guest
        </Link>
      </div>
    </section>
  );
}
