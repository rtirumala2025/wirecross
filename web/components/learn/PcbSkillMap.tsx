"use client";

import Link from "next/link";
import { useState } from "react";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { padStates } from "@/lib/curriculum/progression";
import { UNITS } from "@/lib/curriculum/units";
import type { FocusTrack } from "@/lib/engine/types";
import { useProgress, useProgressSync } from "@/lib/storage/progress-store";
import { ProgressHeader } from "./ProgressHeader";
import { UnitRail } from "./UnitRail";

/** Without a configured user pool nobody can sign in, so nothing is gated on it. */
const accountsAvailable = getCognitoConfig() !== null;

export function PcbSkillMap() {
  const { hydrated, progress, streak, totalXp } = useProgress();
  const { authState } = useProgressSync();
  const [filter, setFilter] = useState<FocusTrack>("all");

  if (!hydrated || (accountsAvailable && authState === "loading")) {
    return <p className="py-16 text-center text-[13px] text-muted">Loading your progress…</p>;
  }

  const guest = authState === "signed-out";
  const pads = padStates(progress, accountsAvailable && guest);
  const units = UNITS.filter((unit) => filter === "all" || unit.track === filter);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <ProgressHeader totalXp={totalXp} streak={streak} filter={filter} onFilter={setFilter} />
        {!progress.profile && (
          <Link href="/onboarding" className="rounded-lg border border-copper p-3 text-[13px] hover:bg-panel">
            <span className="font-semibold text-copper">Set your starting point.</span>{" "}
            <span className="text-muted">Three quick questions.</span>
          </Link>
        )}
        {accountsAvailable && guest && (
          <p className="rounded-lg border border-line bg-panel p-3 text-[13px] text-muted">
            Unit 1 is open to guests.{" "}
            <Link href="/login" className="text-fg underline">
              Sign in
            </Link>{" "}
            to unlock the full map and sync XP and streaks.
          </p>
        )}
      </div>

      {units.map((unit) => (
        <UnitRail key={unit.id} unit={unit} pads={pads} progress={progress} />
      ))}
    </div>
  );
}
