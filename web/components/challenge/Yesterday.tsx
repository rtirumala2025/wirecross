"use client";

import { dailyBoard } from "@/lib/challenges/daily";
import { addDays } from "@/lib/path/session";
import { useProgress } from "@/lib/storage/progress-store";

/** The first day there was a lock. */
const FIRST = "2027-01-02";

/** How yesterday's lock worked, for anyone who missed it or got stuck. */
export function Yesterday() {
  const { today } = useProgress();
  if (today === "" || today < FIRST) return null;
  const board = dailyBoard(addDays(today, -1));
  return (
    <details className="mt-3 rounded-lg border border-line">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-[13px] font-medium">How yesterday’s lock worked: {board.title}</summary>
      <p className="border-t border-line px-4 py-3 text-[13px] leading-5 break-words">{board.explanation}</p>
    </details>
  );
}
