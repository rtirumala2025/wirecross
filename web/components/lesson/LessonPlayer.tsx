"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildLesson, type Lesson } from "@/lib/path/build-lesson";
import { findStep } from "@/lib/path/steps";
import { findLab } from "@/lib/curriculum/catalog";
import { UNITS } from "@/lib/curriculum/units";
import type { Question } from "@/lib/path/types";
import { finishLesson, hydrateProgress, localDay, recordAnswer } from "@/lib/storage/progress-store";
import { LessonResult } from "./LessonResult";
import { PrimerCard } from "./PrimerCard";
import { QuestionCard } from "./QuestionCard";

interface Run {
  lesson: Lesson;
  /** Questions still to answer; a missed one rejoins at the end. */
  queue: Question[];
  /** First-try results by question id. */
  results: Record<string, boolean>;
  stage: "primer" | "questions" | "done";
  /** Questions shown so far, so a repeat starts unanswered. */
  turn: number;
}

const begin = (lesson: Lesson): Run => ({
  lesson,
  queue: lesson.questions,
  results: {},
  stage: lesson.primer ? "primer" : "questions",
  turn: 0,
});

/** One lesson from first question to result. Missed questions return until each is answered right. */
export function LessonPlayer({ id }: { id: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    buildLesson(id, hydrateProgress().path, localDay(), Math.random).then(
      (lesson) => live && setRun(begin(lesson)),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [id, round]);

  const title = findStep(id)?.title ?? "Practice";
  const lab = id.startsWith("drill-") ? findLab(id.slice(6)) : undefined;
  const unit = UNITS.find((item) => item.id === lab?.unitId);

  function answer(question: Question, correct: boolean) {
    if (!run || question.id in run.results) return;
    recordAnswer(question.id, correct);
    setRun({ ...run, results: { ...run.results, [question.id]: correct } });
  }

  function advance(question: Question, correct: boolean) {
    if (!run) return;
    const queue = correct ? run.queue.slice(1) : [...run.queue.slice(1), question];
    if (queue.length === 0) {
      const tries = Object.values(run.results);
      finishLesson(id, Math.round((tries.filter(Boolean).length / tries.length) * 100));
    }
    setRun({ ...run, queue, turn: run.turn + 1, stage: queue.length === 0 ? "done" : "questions" });
    top.current?.scrollTo({ top: 0 });
  }

  const total = run?.lesson.questions.length ?? 0;
  const solved = total - (run?.queue.length ?? 0);

  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-line bg-panel">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <Link href="/path" aria-label="Leave the lesson" className="grid size-9 place-items-center rounded-md text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </Link>
          <div
            role="progressbar"
            aria-label="Lesson progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={solved}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevated"
          >
            <div className="h-full bg-copper transition-[width] duration-200 motion-reduce:transition-none" style={{ width: total ? `${(solved / total) * 100}%` : 0 }} />
          </div>
          <span className="text-xs text-muted tabular-nums">
            {solved}/{total}
          </span>
        </div>
      </header>

      <div ref={top} className="min-h-0 flex-1 overflow-y-auto">
        <main className="mx-auto flex min-h-full max-w-xl flex-col px-4 py-6">
          <h1 className="text-xs font-medium text-muted">{title}</h1>
          {failed ? (
            <p role="alert" className="mt-4 text-[15px]">
              This lesson could not load. Check your connection, then{" "}
              <button type="button" onClick={() => window.location.reload()} className="underline">
                try again
              </button>
              .
            </p>
          ) : !run ? (
            <p className="py-16 text-center text-[13px] text-muted">Getting your questions…</p>
          ) : total === 0 ? (
            <div className="mt-4 text-[15px] leading-[22px]">
              <p>There is nothing to practice yet. Questions you answer on the path come back here.</p>
              <Link href="/path" className="mt-4 flex h-11 items-center justify-center rounded-lg bg-copper font-semibold text-canvas hover:bg-copper-hover">
                Open your path
              </Link>
            </div>
          ) : run.stage === "primer" && run.lesson.primer ? (
            <PrimerCard primer={run.lesson.primer} more={lab && unit ? `/courses/${unit.slug}/${lab.slug}` : undefined} onStart={() => setRun({ ...run, stage: "questions" })} />
          ) : run.stage === "questions" ? (
            <QuestionCard
              key={run.turn}
              question={run.queue[0]}
              again={run.queue[0].id in run.results}
              onAnswer={answer}
              onContinue={advance}
              onGuess={(question) => recordAnswer(question.id, false)}
            />
          ) : (
            <LessonResult
              id={id}
              lesson={run.lesson}
              results={run.results}
              onRepeat={() => {
                setRun(null);
                setRound(round + 1);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
