"use client";

import Link from "next/link";
import { ConnectionNotice } from "@/components/ConnectionNotice";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { UNITS } from "@/lib/curriculum/units";
import { PATH, stepStates } from "@/lib/path/steps";
import { useProgress, useProgressSync } from "@/lib/storage/progress-store";
import { TodayCard } from "./TodayCard";
import { UnitSteps } from "./UnitSteps";

const accountsAvailable = getCognitoConfig() !== null;

export function DailyPath() {
  const { hydrated, progress, streak, today } = useProgress();
  const { authState } = useProgressSync();

  if (!hydrated || (accountsAvailable && authState === "loading")) {
    return <p className="py-16 text-center text-[13px] text-muted">Loading your path…</p>;
  }

  const guest = accountsAvailable && authState === "signed-out";
  const states = stepStates(progress, guest);
  const next = PATH.find((step) => states.get(step.id)!.state === "next");
  const instead = next?.kind === "project" ? PATH.find((step) => step.kind === "drill" && states.get(step.id)!.state === "open") : undefined;
  const currentUnit = next?.unitId ?? UNITS[0].id;

  return (
    <div>
      <ConnectionNotice className="mb-6 rounded-lg border" />
      <TodayCard progress={progress} streak={streak} today={today} next={next} instead={instead} askToSignIn={guest && !next} />
      <div className="mt-6 border-b border-line-hover">
        {UNITS.map((unit) => (
          <UnitSteps key={unit.id} unit={unit} states={states} progress={progress} startOpen={unit.id === currentUnit} />
        ))}
      </div>
      <p className="mt-4 text-center text-[13px] text-muted">
        Your path is saved in this browser only.{" "}
        <Link href="/account#backup" className="inline-flex min-h-10 items-center underline hover:text-fg">
          Back it up
        </Link>
      </p>
    </div>
  );
}
