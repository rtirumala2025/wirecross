"use client";

import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";
import { useEffect, useRef } from "react";
import { KIND } from "@/components/path/kinds";
import { getCognitoConfig } from "@/lib/auth/cognito";
import { UNITS } from "@/lib/curriculum/units";
import type { Lesson } from "@/lib/path/build-lesson";
import { slugOf } from "@/lib/path/load-drills";
import { CHECK_PASS, findStep, nextStep } from "@/lib/path/steps";
import { useProgress, useProgressSync } from "@/lib/storage/progress-store";

const accountsAvailable = getCognitoConfig() !== null;

export function LessonResult({
  id,
  lesson,
  results,
  onRepeat,
}: {
  id: string;
  lesson: Lesson;
  results: Record<string, boolean>;
  onRepeat: () => void;
}) {
  const { progress, streak } = useProgress();
  const { authState } = useProgressSync();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const missed = lesson.questions.filter((question) => !results[question.id]);
  const right = lesson.questions.length - missed.length;
  const score = Math.round((right / lesson.questions.length) * 100);
  const step = findStep(id);
  const retry = step?.kind === "check" && score < CHECK_PASS;
  const next = nextStep(progress, accountsAvailable && authState !== "signed-in");
  const finished = step?.kind === "check" && !retry ? UNITS.find((unit) => unit.id === step.unitId) : undefined;
  // A failed check points back to the drills behind the missed questions.
  const again = retry ? [...new Set(missed.map((question) => slugOf(question.id)))].flatMap((slug) => findStep(`drill-${slug}`) ?? []) : [];

  return (
    <div className="panel-enter flex flex-1 flex-col">
      <h2 ref={heading} tabIndex={-1} className="mt-3 text-[28px] leading-9 font-semibold tracking-tight outline-none">
        {retry ? "Close. Go again" : finished ? `Unit ${finished.order} complete` : missed.length === 0 ? "All right, first try" : "Lesson done"}
      </h2>
      <p className="mt-1 text-[15px] text-muted tabular-nums">
        {right} of {lesson.questions.length} right on the first try
        {retry && `. ${CHECK_PASS}% passes`}
      </p>

      {finished && (
        <p className="mt-4 text-[15px] leading-[22px]">
          You finished {finished.title}, unit {finished.order} of {UNITS.length}. For something with no walkthrough,{" "}
          <Link href="/challenges" className="underline underline-offset-2">
            try a challenge
          </Link>
          .
        </p>
      )}

      <p className="mt-5 flex items-center gap-2 rounded-lg border border-line-hover bg-panel px-4 py-3 text-[15px] font-semibold tabular-nums">
        <Flame className="size-5 text-copper" aria-hidden />
        {streak} day streak
        <span className="ml-auto text-xs font-normal text-muted">Today counts</span>
      </p>

      {missed.length > 0 && (
        <section aria-labelledby="missed-title" className="mt-6">
          <h3 id="missed-title" className="text-[13px] font-semibold text-muted">
            Coming back tomorrow
          </h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {missed.map((question) => (
              <li key={question.id} className="py-2.5 text-[13px] leading-5">
                {question.q}
              </li>
            ))}
          </ul>
        </section>
      )}

      {again.length > 0 && (
        <section aria-labelledby="again-title" className="mt-6">
          <h3 id="again-title" className="text-[13px] font-semibold text-muted">
            Go over these first
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {again.map((step) => (
              <li key={step.id}>
                <Link href={step.href} className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-line-hover px-4 py-2 text-[13px] font-medium hover:border-muted">
                  {step.title}
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {streak === 1 && (
        <p className="mt-6 text-[13px] leading-5 text-muted">
          Want a nudge tomorrow?{" "}
          <Link href="/account#reminder" className="underline underline-offset-2 hover:text-fg">
            Add a daily reminder
          </Link>
        </p>
      )}

      {authState !== "signed-in" && (streak === 2 || (streak > 0 && streak % 7 === 0)) && (
        <p className="mt-6 text-[13px] leading-5 text-muted">
          Your streak lives in this browser only.{" "}
          <Link href="/account#backup" className="underline underline-offset-2 hover:text-fg">
            Save a backup
          </Link>
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-8 sm:mt-0">
        {retry ? (
          <button type="button" onClick={onRepeat} className="h-11 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Try the check again
          </button>
        ) : (
          next && (
            <Link href={next.href} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-copper px-3 text-[15px] font-semibold text-canvas hover:bg-copper-hover">
              <span className="truncate">
                {KIND[next.kind].label}: {next.title}
              </span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
          )
        )}
        <Link href="/path" className="flex h-11 items-center justify-center rounded-lg border border-line-hover text-[13px] font-medium hover:border-muted">
          Back to your path
        </Link>
      </div>
    </div>
  );
}
