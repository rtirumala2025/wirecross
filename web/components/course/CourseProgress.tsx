"use client";

import { Check } from "lucide-react";
import { chapterStepId } from "@/lib/courses/steps";
import { useProgress } from "@/lib/storage/progress-store";

/** "3 of 7 read", once anything has been read. */
export function CourseProgress({ chapters }: { chapters: string[] }) {
  const { progress } = useProgress();
  const read = chapters.filter((chapter) => progress.path.steps[chapterStepId(chapter)]).length;
  return (
    <span className={`shrink-0 text-xs tabular-nums ${read === chapters.length ? "text-hardened" : "text-muted"}`}>
      {read === 0 ? `${chapters.length} chapters` : `${read} of ${chapters.length} read`}
    </span>
  );
}

export function ReadMark({ chapter, order }: { chapter: string; order: number }) {
  const { progress } = useProgress();
  return progress.path.steps[chapterStepId(chapter)] ? (
    <Check className="size-4 text-hardened" aria-label="Read" />
  ) : (
    <span className="font-mono text-xs text-muted tabular-nums">{String(order).padStart(2, "0")}</span>
  );
}
