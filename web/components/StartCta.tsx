"use client";

import { useProgress } from "@/lib/storage/progress-store";

/** The hero button's words: someone with saved progress is continuing, not starting. */
export function StartCta() {
  const { streak, progress } = useProgress();
  if (progress.lastActiveOn === null) return "Start learning";
  return streak > 1 ? `Continue your ${streak}-day streak` : "Continue your path";
}
