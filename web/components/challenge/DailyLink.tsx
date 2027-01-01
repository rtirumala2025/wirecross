"use client";

import Link from "next/link";
import { Check, LockKeyhole } from "lucide-react";
import { dailySlug } from "@/lib/challenges/daily";
import { challengeStepId } from "@/lib/challenges/solved";
import { useProgress } from "@/lib/storage/progress-store";

/** The way into today's lock, and whether it is open yet. */
export function DailyLink({ className = "" }: { className?: string }) {
  const { progress, today } = useProgress();
  const done = today !== "" && challengeStepId(dailySlug(today)) in progress.path.steps;
  return (
    <Link href="/challenges/daily" className={`flex min-h-11 items-center gap-3 px-4 py-2.5 hover:bg-elevated ${className}`}>
      {done ? <Check className="size-4 text-hardened" aria-hidden /> : <LockKeyhole className="size-4 text-copper" aria-hidden />}
      <span className="flex-1 text-[13px] font-medium">{done ? "Today’s lock is open" : "Open today’s lock"}</span>
      <span className="text-xs text-muted">{done ? "New one tomorrow" : "3 min"}</span>
    </Link>
  );
}
