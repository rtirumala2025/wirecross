import Link from "next/link";
import { ArrowRight, Check, Flame, RotateCcw } from "lucide-react";
import type { UserProgress } from "@/lib/engine/types";
import { minutesOn, SESSION_MINUTES } from "@/lib/path/record";
import { localDay } from "@/lib/storage/progress-store";
import { addDays, dueCards, nextDue } from "@/lib/path/session";
import type { PathStep } from "@/lib/path/steps";
import { DailyLink } from "@/components/challenge/DailyLink";
import { KIND } from "./kinds";

/** Two weeks, so every-other-day learning is visible as a pattern. */
const DAYS = 14;

/** Streak lengths worth a word on the day they are reached. */
const MILESTONES: Record<number, string> = {
  3: "Three learning days. The habit is starting.",
  7: "Seven learning days. That is a real habit.",
  14: "Fourteen learning days. Nicely done.",
  30: "Thirty learning days. Very few get this far.",
  50: "Fifty learning days.",
  100: "One hundred learning days.",
  200: "Two hundred learning days.",
  365: "A year of learning days.",
};

function Streak({ progress, streak, today }: { progress: UserProgress; streak: number; today: string }) {
  const active = new Set(progress.path.activeDays);
  if (progress.lastActiveOn) active.add(progress.lastActiveOn);
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, index - DAYS + 1));
  const doneToday = active.has(today);
  const lastDay = progress.lastActiveOn === addDays(today, -2);
  const minutes = minutesOn(progress, today, (iso) => localDay(0, new Date(iso)));
  const note = doneToday
    ? MILESTONES[streak] ??
      (minutes >= SESSION_MINUTES
      ? "A full session today. See you tomorrow."
      : minutes > 0
        ? `Today counts. About ${minutes} of ${SESSION_MINUTES} minutes so far.`
        : "Today counts. See you tomorrow.")
    : streak === 0
      ? progress.streakDays > 1
        ? `Your ${progress.streakDays}-day streak ended. One lesson starts a new one.`
        : "One lesson starts a streak."
      : lastDay
        ? "Learn today to keep it."
        : "One lesson today makes it longer.";

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div>
        <p className="flex items-center gap-1.5 text-[15px] font-semibold tabular-nums">
          <Flame className={`size-4 ${streak > 0 ? "text-copper" : "text-subtle"}`} aria-hidden />
          {streak} day streak
          <Link href="/account#record" className="ml-2 text-xs font-normal text-muted underline underline-offset-2 hover:text-fg">
            Your record
          </Link>
        </p>
        <p className="text-xs text-muted">{note}</p>
      </div>
      <div
        role="img"
        aria-label={`Active on ${days.filter((day) => active.has(day)).length} of the last ${DAYS} days`}
        className="flex items-center gap-1"
      >
        {days.map((day) => (
          <span
            key={day}
            className={`size-3 rounded-sm border ${
              active.has(day) ? "border-copper bg-copper" : day === today ? "border-copper" : "border-line-hover"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/** What to do now: one clear lesson, and the questions that are due. */
export function TodayCard({
  progress,
  streak,
  today,
  next,
  instead,
  askToSignIn,
}: {
  progress: UserProgress;
  streak: number;
  today: string;
  next: PathStep | undefined;
  /** A short lesson, when `next` is a long project. */
  instead: PathStep | undefined;
  /** A guest who has finished everything open to guests. */
  askToSignIn: boolean;
}) {
  const due = dueCards(progress.path, today).length;
  const seen = Object.keys(progress.path.cards).length;
  const coming = due > 0 ? null : nextDue(progress.path, today);
  const when = coming && (coming.inDays === 1 ? "tomorrow" : `in ${coming.inDays} days`);
  const doneToday = progress.lastActiveOn === today;

  return (
    <section aria-label="Today" className="divide-y divide-line overflow-hidden rounded-lg border border-line-hover bg-panel">
      <Streak progress={progress} streak={streak} today={today} />
      {next && (
        <div className="px-4 py-4">
          <p className="text-xs font-medium text-copper">
            {KIND[next.kind].label} · {next.minutes} min
          </p>
          <p className="mt-0.5 text-[18px] leading-6 font-semibold">{next.title}</p>
          <p className="mt-1 text-[13px] leading-5 text-muted">{KIND[next.kind].about}</p>
          <Link
            href={next.href}
            className="mt-3 flex h-11 items-center justify-center gap-2 rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover"
          >
            {doneToday ? "Keep going" : "Start today’s lesson"}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          {instead && (
            <Link href={instead.href} className="mt-2 flex min-h-11 items-center justify-center rounded-lg border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
              Short on time? {instead.title}, {instead.minutes} min
            </Link>
          )}
        </div>
      )}
      {!next && !askToSignIn && (
        <div className="px-4 py-4">
          <p className="text-[18px] leading-6 font-semibold">You finished the path</p>
          <p className="mt-1 text-[13px] leading-5 text-muted">Review keeps it fresh. For something new, open today’s lock, try a challenge or build your own board.</p>
          <Link href="/challenges" className="mt-3 flex h-11 items-center justify-center rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Find a challenge
          </Link>
        </div>
      )}
      {askToSignIn && (
        <div className="px-4 py-4">
          <p className="text-[18px] leading-6 font-semibold">Unit 1 is yours</p>
          <p className="mt-1 text-[13px] leading-5 text-muted">A free account opens the other units and keeps your progress safe.</p>
          <Link href="/login" className="mt-3 flex h-11 items-center justify-center rounded-lg bg-copper text-[15px] font-semibold text-canvas hover:bg-copper-hover">
            Sign in to continue
          </Link>
          <Link href="/challenges" className="mt-2 flex min-h-11 items-center justify-center rounded-lg border border-line-hover px-3 text-[13px] font-medium hover:border-muted">
            Keep going without one: challenges
          </Link>
        </div>
      )}
      {seen > 0 && (
        <Link href="/lesson/practice" className="flex min-h-11 items-center gap-3 px-4 py-2.5 hover:bg-elevated">
          {due > 0 ? <RotateCcw className="size-4 text-copper" aria-hidden /> : <Check className="size-4 text-muted" aria-hidden />}
          <span className="flex-1 text-[13px] font-medium">
            {due > 0 ? `${due} ${due === 1 ? "question is" : "questions are"} due for review` : coming ? `Nothing due. ${coming.count} ${coming.count === 1 ? "question comes" : "questions come"} back ${when}` : "Nothing due. Practice anyway"}
          </span>
          <span className="text-xs text-muted">{due > 0 ? "3 min" : "Keeps your streak"}</span>
        </Link>
      )}
      <DailyLink />
    </section>
  );
}
