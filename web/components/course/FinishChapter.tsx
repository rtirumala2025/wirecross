"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { chapterStepId } from "@/lib/courses/steps";
import { finishLesson, useProgress } from "@/lib/storage/progress-store";

const PRIMARY = "flex h-11 items-center justify-center gap-2 rounded-lg bg-copper px-4 text-[15px] font-semibold text-canvas hover:bg-copper-hover";
const SECOND = "flex min-h-11 items-center justify-center rounded-lg border border-line-hover px-4 text-[13px] font-medium hover:border-muted";

/** Marks the chapter read, then offers practice and the next chapter. */
export function FinishChapter({ chapter, course, next, lab }: { chapter: string; course: string; next?: { slug: string; title: string }; lab?: string }) {
  const { hydrated, progress } = useProgress();
  const id = chapterStepId(chapter);
  const read = hydrated && progress.path.steps[id] !== undefined;

  return (
    <div className="mt-10 flex flex-col gap-2 border-t border-line pt-6">
      {!read ? (
        <button type="button" onClick={() => finishLesson(id, 100)} className={PRIMARY}>
          <Check className="size-4" aria-hidden />
          Got it, mark as read
        </button>
      ) : (
        <>
          <p role="status" className="flex items-center gap-2 text-[15px] font-medium text-hardened">
            <Check className="size-4" aria-hidden />
            Read. It counts for today’s streak
          </p>
          {lab && (
            <Link href={`/lesson/drill-${lab}`} className={PRIMARY}>
              Practice it with a short drill
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          {lab && (
            <Link href={`/lab/${lab}`} className={SECOND}>
              Go to the lab
            </Link>
          )}
          <Link href={next ? `/courses/${course}/${next.slug}` : `/courses/${course}`} className={lab ? SECOND : PRIMARY}>
            {next ? `Next chapter: ${next.title}` : "Back to the course"}
          </Link>
        </>
      )}
    </div>
  );
}
