"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { STEPS } from "@/components/onboarding/OnboardingWizard";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { useAuth } from "@/lib/auth/useAuth";
import { rankFor } from "@/lib/curriculum/progression";
import { useProgress, useProgressSync } from "@/lib/storage/progress-store";
import { DeleteAccount } from "./DeleteAccount";

const accountsAvailable = getCognitoConfig() !== null;

const PRIMARY =
  "flex h-10 items-center justify-center rounded-lg bg-copper px-4 text-[13px] font-semibold text-canvas hover:bg-copper-hover";

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-line bg-panel p-4">{children}</div>;
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13px]">
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted">{term}</dt>
          <dd className="min-w-0 break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AccountPanel() {
  const { state, signOut } = useAuth();
  const { hydrated, progress, streak, totalXp } = useProgress();
  useProgressSync();

  if (!accountsAvailable) {
    return (
      <Card>
        <p className="text-[15px] leading-[22px] text-muted">
          Accounts are not available yet. Your progress is saved in this browser.
        </p>
        <Link href="/learn" className={`mt-4 ${PRIMARY}`}>
          Open the skill map
        </Link>
      </Card>
    );
  }

  if (state.status === "loading" || !hydrated) {
    return <p className="py-8 text-center text-[13px] text-muted">Loading…</p>;
  }

  if (state.status === "signed-out") {
    return (
      <Card>
        <p className="text-[15px] leading-[22px] text-muted">
          {state.expired
            ? "Your sign-in expired. Nothing was lost. Sign in again to see your account."
            : "You are not signed in. Sign in to see your account."}
        </p>
        <Link href="/login" className={`mt-4 ${PRIMARY}`}>
          Sign in
        </Link>
      </Card>
    );
  }

  const { session } = state;
  const preferences = STEPS.map(({ key, label, options }): [string, string] => [
    label,
    options.find((option) => option.value === progress.profile?.[key])?.label ?? "Not set",
  ]);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Facts
          items={[
            ["Handle", session.handle],
            ["Email", session.email ?? "Not provided"],
            ["Rank", rankFor(totalXp).current.name],
            ["Total XP", String(totalXp)],
            ["Streak", `${streak} ${streak === 1 ? "day" : "days"}`],
          ]}
        />
      </Card>

      <Card>
        <h2 className="mb-3 text-[15px] font-semibold">Onboarding preferences</h2>
        <Facts items={preferences} />
        <Link href="/onboarding" className="mt-3 inline-flex h-10 items-center text-[13px] text-muted underline hover:text-fg">
          Redo onboarding
        </Link>
      </Card>

      <button
        type="button"
        onClick={signOut}
        className="h-10 rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted"
      >
        Sign Out
      </button>

      <DeleteAccount session={session} />
    </div>
  );
}
