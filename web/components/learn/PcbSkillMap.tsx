"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConnectionNotice } from "@/components/ConnectionNotice";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { CATALOG } from "@/lib/curriculum/catalog";
import { EMPTY_QUERY, filterLabs, isSearching, type LabQuery } from "@/lib/curriculum/discover";
import { padStates, rankFor } from "@/lib/curriculum/progression";
import { UNITS } from "@/lib/curriculum/units";
import type { FocusTrack } from "@/lib/engine/types";
import { useSetting, writeSetting } from "@/lib/storage/local-setting";
import { useProgress, useProgressSync } from "@/lib/storage/progress-store";
import { LabFinder, LabResults } from "./LabFinder";
import { ProgressHeader } from "./ProgressHeader";
import { TodayPanel } from "./TodayPanel";
import { UnitRail } from "./UnitRail";

/** Without a configured user pool nobody can sign in, so nothing is gated on it. */
const accountsAvailable = getCognitoConfig() !== null;

/** Which unit sections the learner left open or closed, by unit id. */
const SECTIONS_KEY = "wirecross.units";

function parseSections(saved: string): Record<string, boolean> {
  try {
    const value: unknown = JSON.parse(saved || "{}");
    return typeof value === "object" && value !== null ? (value as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function PcbSkillMap() {
  const { hydrated, progress, streak, totalXp } = useProgress();
  const { authState } = useProgressSync();
  const router = useRouter();
  const [filter, setFilter] = useState<FocusTrack>("all");
  const [query, setQuery] = useState<LabQuery>(EMPTY_QUERY);
  const sections = parseSections(useSetting(SECTIONS_KEY));

  if (!hydrated || (accountsAvailable && authState === "loading")) {
    return <p className="py-16 text-center text-[13px] text-muted">Loading your progress…</p>;
  }

  const guest = authState === "signed-out";
  const pads = padStates(progress, accountsAvailable && guest);
  const units = UNITS.filter((unit) => filter === "all" || unit.track === filter);
  // Search covers every track, whichever one is selected above.
  const found = isSearching(query) ? filterLabs(CATALOG, UNITS, query, progress) : null;
  const nextUnit = CATALOG.find((lab) => pads.get(lab.slug)!.state === "next")?.unitId ?? UNITS[0].id;
  const footer = `${rankFor(totalXp).current.name} · ${totalXp} XP`;

  function toggle(id: string, open: boolean) {
    writeSetting(SECTIONS_KEY, JSON.stringify({ ...sections, [id]: !open }));
  }

  function openFirst() {
    const first = found?.find((lab) => pads.get(lab.slug)!.state !== "locked");
    if (first) router.push(`/lab/${first.slug}`);
  }

  return (
    <div className="flex flex-col gap-5">
      <ConnectionNotice className="rounded-lg border" />
      {!progress.profile && (
        <Link href="/onboarding" className="rounded-lg border border-copper p-3 text-[13px] hover:bg-panel">
          <span className="font-semibold text-copper">Set your starting point.</span>{" "}
          <span className="text-muted">Three quick questions.</span>
        </Link>
      )}
      <ProgressHeader totalXp={totalXp} streak={streak} filter={filter} onFilter={setFilter} />
      <LabFinder query={query} onChange={setQuery} onOpenFirst={openFirst} />
      {accountsAvailable && guest && (
        <p className="border-l-2 border-line-hover pl-3 text-[13px] text-muted">
          Unit 1 is open to guests.{" "}
          <Link href="/login" className="text-fg underline">
            Sign in
          </Link>{" "}
          to unlock the full map and sync XP and streaks.
        </p>
      )}

      {found ? (
        <LabResults labs={found} pads={pads} onClear={() => setQuery(EMPTY_QUERY)} />
      ) : (
        <>
          <TodayPanel progress={progress} pads={pads} />
          <div className="border-b border-line-hover">
            {units.map((unit) => {
              const open = sections[unit.id] ?? unit.id === nextUnit;
              return (
                <UnitRail
                  key={unit.id}
                  unit={unit}
                  pads={pads}
                  progress={progress}
                  open={open}
                  onToggle={() => toggle(unit.id, open)}
                  footer={footer}
                />
              );
            })}
          </div>
          {progress.profile && (
            <Link href="/onboarding" className="self-center py-2 text-[13px] text-muted underline hover:text-fg">
              Redo onboarding
            </Link>
          )}
        </>
      )}
    </div>
  );
}
